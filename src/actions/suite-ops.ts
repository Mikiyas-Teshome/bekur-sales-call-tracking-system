"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActivityType, CallDirection, CallOutcome, ClinicType, LeadPriority, LossReason, OutreachChannel, PipelineStage, RoutingStrategy, TemplateLanguage } from "@/entities";
import { requirePermission } from "@/lib/require-user";
import { resolveClientId } from "@/services/clients.service";
import {
  addLeadActivity,
  attachTagToClient,
  deleteCallPlaybook,
  deleteMessageTemplate,
  deleteRoutingRule,
  detachTagFromClient,
  editCall,
  mergeDuplicateLeads,
  saveCallPlaybook,
  saveMessageTemplate,
  saveRoutingRule,
  sendDirectLeadEmail,
  softDeleteCall,
  togglePinActivity,
  updateLeadEnrichment,
} from "@/services/suite-ops.service";

const editCallSchema = z.object({
  callId: z.number().int().positive(),
  clientCode: z.string().min(1),
  outcome: z.enum(CallOutcome),
  outcomeNote: z.string().trim().min(1),
  pipelineStageAfter: z.enum(PipelineStage),
  dealValue: z.string().optional().nullable(),
  durationSeconds: z.number().int().min(0).optional().nullable(),
  direction: z.enum(CallDirection).optional(),
});

export async function editCallAction(input: z.infer<typeof editCallSchema>) {
  const parsed = editCallSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid call edit." };

  const user = await requirePermission("calls:edit");
  await editCall({
    callId: parsed.data.callId,
    actorUserId: user.id,
    outcome: parsed.data.outcome,
    outcomeNote: parsed.data.outcomeNote,
    pipelineStageAfter: parsed.data.pipelineStageAfter,
    dealValue: parsed.data.dealValue || null,
    durationSeconds: parsed.data.durationSeconds ?? undefined,
    direction: parsed.data.direction,
  });

  revalidatePath("/calls");
  revalidatePath("/leads");
  revalidatePath(`/leads/${parsed.data.clientCode}`);
  revalidatePath("/");
  return { ok: true as const };
}

export async function softDeleteCallAction(input: { callId: number; clientCode: string }) {
  const user = await requirePermission("calls:delete");
  await softDeleteCall(input.callId, user.id);
  revalidatePath("/calls");
  revalidatePath("/leads");
  revalidatePath(`/leads/${input.clientCode}`);
  revalidatePath("/");
  return { ok: true as const };
}

const enrichmentSchema = z.object({
  clientCode: z.string().min(1),
  clinicType: z.enum(ClinicType).optional().nullable(),
  branchCount: z.number().int().min(1).max(500).optional().nullable(),
  city: z.string().max(120).optional().nullable(),
  subCity: z.string().max(120).optional().nullable(),
  currentSoftware: z.string().max(120).optional().nullable(),
  priority: z.enum(LeadPriority).optional(),
  expectedDealValue: z.string().optional().nullable(),
  mrrValue: z.string().optional().nullable(),
  setupFee: z.string().optional().nullable(),
  expectedCloseDate: z.string().optional().nullable(),
  lossReason: z.enum(LossReason).optional().nullable(),
  lossNote: z.string().max(500).optional().nullable(),
  pipelineStage: z.enum(PipelineStage).optional(),
});

export async function updateLeadEnrichmentAction(input: z.infer<typeof enrichmentSchema>) {
  const parsed = enrichmentSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid lead update." };

  const user = await requirePermission("leads:edit");
  const clientId = await resolveClientId(parsed.data.clientCode);
  if (!clientId) return { ok: false as const, error: "Lead not found." };

  await updateLeadEnrichment({ ...parsed.data, clientId, actorUserId: user.id });
  revalidatePath("/leads");
  revalidatePath(`/leads/${parsed.data.clientCode}`);
  revalidatePath("/reports");
  return { ok: true as const };
}

export async function mergeLeadsAction(input: { primaryCode: string; duplicateCode: string }) {
  const user = await requirePermission("leads:merge");
  const [primaryId, duplicateId] = await Promise.all([resolveClientId(input.primaryCode), resolveClientId(input.duplicateCode)]);
  if (!primaryId || !duplicateId) return { ok: false as const, error: "Lead not found." };

  try {
    await mergeDuplicateLeads({ primaryClientId: primaryId, duplicateClientId: duplicateId, actorUserId: user.id });
    revalidatePath("/leads");
    revalidatePath(`/leads/${input.primaryCode}`);
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Merge failed." };
  }
}

export async function addLeadNoteAction(input: { clientCode: string; body: string; type?: ActivityType }) {
  const user = await requirePermission("leads:edit");
  const clientId = await resolveClientId(input.clientCode);
  if (!clientId) return { ok: false as const, error: "Lead not found." };
  if (!input.body.trim()) return { ok: false as const, error: "Enter a note." };

  await addLeadActivity({ clientId, authorUserId: user.id, type: input.type ?? ActivityType.NOTE, body: input.body });
  revalidatePath(`/leads/${input.clientCode}`);
  return { ok: true as const };
}

export async function togglePinActivityAction(input: { activityId: number; clientCode: string }) {
  await requirePermission("leads:edit");
  await togglePinActivity(input.activityId);
  revalidatePath(`/leads/${input.clientCode}`);
  return { ok: true as const };
}

export async function sendLeadEmailAction(input: { clientCode: string; toEmail: string; subject: string; body: string }) {
  const user = await requirePermission("leads:edit");
  const clientId = await resolveClientId(input.clientCode);
  if (!clientId) return { ok: false as const, error: "Lead not found." };
  if (!input.toEmail.includes("@")) return { ok: false as const, error: "Enter a valid recipient email." };

  try {
    await sendDirectLeadEmail({ clientId, authorUserId: user.id, toEmail: input.toEmail, subject: input.subject, body: input.body });
    revalidatePath(`/leads/${input.clientCode}`);
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Email send failed." };
  }
}

export async function saveMessageTemplateAction(input: { name: string; channel: OutreachChannel; language: TemplateLanguage; subject?: string | null; body: string }) {
  await requirePermission("templates:manage");
  await saveMessageTemplate(input);
  revalidatePath("/settings");
  return { ok: true as const };
}

export async function deleteMessageTemplateAction(id: number) {
  await requirePermission("templates:manage");
  await deleteMessageTemplate(id);
  revalidatePath("/settings");
  return { ok: true as const };
}

export async function saveCallPlaybookAction(input: { title: string; category: string; script: string }) {
  await requirePermission("playbooks:manage");
  await saveCallPlaybook(input);
  revalidatePath("/settings");
  return { ok: true as const };
}

export async function deleteCallPlaybookAction(id: number) {
  await requirePermission("playbooks:manage");
  await deleteCallPlaybook(id);
  revalidatePath("/settings");
  return { ok: true as const };
}

export async function attachClientTagAction(input: { clientCode: string; tagName: string }) {
  await requirePermission("leads:edit");
  const clientId = await resolveClientId(input.clientCode);
  if (!clientId) return { ok: false as const, error: "Lead not found." };
  await attachTagToClient(clientId, input.tagName);
  revalidatePath(`/leads/${input.clientCode}`);
  return { ok: true as const };
}

export async function detachClientTagAction(input: { clientCode: string; tagId: number }) {
  await requirePermission("leads:edit");
  const clientId = await resolveClientId(input.clientCode);
  if (!clientId) return { ok: false as const, error: "Lead not found." };
  await detachTagFromClient(clientId, input.tagId);
  revalidatePath(`/leads/${input.clientCode}`);
  return { ok: true as const };
}

export async function saveRoutingRuleAction(input: { name: string; strategy: RoutingStrategy; assigneeUserIds: number[]; autoCreateFirstFollowUp: boolean }) {
  await requirePermission("routing:manage");
  if (!input.name.trim() || !input.assigneeUserIds.length) return { ok: false as const, error: "Name and at least one rep are required." };
  await saveRoutingRule(input);
  revalidatePath("/settings");
  return { ok: true as const };
}

export async function deleteRoutingRuleAction(id: number) {
  await requirePermission("routing:manage");
  await deleteRoutingRule(id);
  revalidatePath("/settings");
  return { ok: true as const };
}

