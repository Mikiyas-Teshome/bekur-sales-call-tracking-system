"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ClinicType, FollowUpPriority, FollowUpType, LeadSource, LossReason, PipelineStage, VisitOutcome, VisitType } from "@/entities";
import { requirePermission } from "@/lib/require-user";
import { resolveClientId, searchLeadsQuick } from "@/services/clients.service";
import { resolveProjectId } from "@/services/projects.service";
import { editVisit, logVisit, logWalkInLeadAndVisit, softDeleteVisit } from "@/services/visits.service";

const timestampSchema = z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)).optional();

const baseVisitFields = {
  visitType: z.enum(VisitType),
  outcome: z.enum(VisitOutcome),
  outcomeNote: z.string().trim().min(1, "Add a note about what happened during the visit."),
  pipelineStageAfter: z.enum(PipelineStage),
  dealValue: z.string().optional(),
  contactPersonMet: z.string().trim().max(160).optional(),
  decisionMakerMet: z.boolean().optional(),
  competitorObserved: z.string().trim().max(160).optional(),
  materialsLeft: z.string().trim().max(160).optional(),
  locationAddress: z.string().trim().max(300).optional(),
  checkInLat: z.string().optional(),
  checkInLng: z.string().optional(),
  checkInAccuracyMeters: z.number().int().min(0).optional(),
  durationMinutes: z.number().int().min(0).optional(),
  nextFollowUpDate: z.string().optional(),
  nextFollowUpTime: z.string().optional(),
  nextFollowUpType: z.enum(FollowUpType).optional(),
  nextFollowUpPriority: z.enum(FollowUpPriority).optional(),
  nextFollowUpNote: z.string().max(1000).optional(),
  completeFollowUpId: z.number().int().positive().optional(),
  lossReason: z.enum(LossReason).optional(),
  visitedAt: timestampSchema,
};

const logVisitSchema = z.object({
  clientCode: z.string().min(1),
  ...baseVisitFields,
});

const logWalkInSchema = z.object({
  displayName: z.string().trim().min(1, "Enter contact name."),
  phone: z.string().trim().min(7, "Enter a valid phone number."),
  businessName: z.string().trim().optional(),
  leadSource: z.enum(LeadSource).optional(),
  projectCode: z.string().optional(),
  clinicType: z.enum(ClinicType).optional(),
  city: z.string().trim().max(100).optional(),
  subCity: z.string().trim().max(100).optional(),
  address: z.string().trim().max(300).optional(),
  landmark: z.string().trim().max(160).optional(),
  ...baseVisitFields,
});

const editVisitSchema = z.object({
  visitId: z.number().int().positive(),
  visitType: z.enum(VisitType),
  outcome: z.enum(VisitOutcome),
  outcomeNote: z.string().trim().min(1, "Add a note about the visit."),
  pipelineStageAfter: z.enum(PipelineStage),
  dealValue: z.string().optional(),
  contactPersonMet: z.string().trim().max(160).optional(),
  decisionMakerMet: z.boolean().optional(),
  competitorObserved: z.string().trim().max(160).optional(),
  materialsLeft: z.string().trim().max(160).optional(),
  durationMinutes: z.number().int().min(0).optional(),
  clientCode: z.string().optional(),
});

function revalidateVisitPaths(clientCode?: string) {
  revalidatePath("/");
  revalidatePath("/leads");
  if (clientCode) revalidatePath(`/leads/${clientCode}`);
  revalidatePath("/visits");
  revalidatePath("/follow-ups");
  revalidatePath("/pipeline");
  revalidatePath("/reports");
  revalidatePath("/performance");
}

export async function logVisitAction(input: z.infer<typeof logVisitSchema>) {
  const parsed = logVisitSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid visit." };

  const user = await requirePermission("visits:log");
  const clientId = await resolveClientId(parsed.data.clientCode);
  if (!clientId) return { ok: false as const, error: "Lead not found." };

  try {
    await logVisit({
      clientId,
      visitedByUserId: user.id,
      visitType: parsed.data.visitType,
      outcome: parsed.data.outcome,
      outcomeNote: parsed.data.outcomeNote,
      pipelineStageAfter: parsed.data.pipelineStageAfter,
      dealValue: parsed.data.dealValue || null,
      contactPersonMet: parsed.data.contactPersonMet || null,
      decisionMakerMet: parsed.data.decisionMakerMet,
      competitorObserved: parsed.data.competitorObserved || null,
      materialsLeft: parsed.data.materialsLeft || null,
      locationAddress: parsed.data.locationAddress || null,
      checkInLat: parsed.data.checkInLat || null,
      checkInLng: parsed.data.checkInLng || null,
      checkInAccuracyMeters: parsed.data.checkInAccuracyMeters ?? null,
      durationMinutes: parsed.data.durationMinutes ?? null,
      nextFollowUpDate: parsed.data.nextFollowUpDate || null,
      nextFollowUpTime: parsed.data.nextFollowUpTime || null,
      nextFollowUpType: parsed.data.nextFollowUpType ?? null,
      nextFollowUpPriority: parsed.data.nextFollowUpPriority ?? null,
      nextFollowUpNote: parsed.data.nextFollowUpNote || null,
      completeFollowUpId: parsed.data.completeFollowUpId ?? null,
      lossReason: parsed.data.lossReason ?? null,
      visitedAt: parsed.data.visitedAt ?? undefined,
    });
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Could not log visit." };
  }

  revalidateVisitPaths(parsed.data.clientCode);
  return { ok: true as const };
}

export async function logWalkInVisitAction(input: z.infer<typeof logWalkInSchema>) {
  const parsed = logWalkInSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid walk-in visit." };

  const user = await requirePermission("visits:log");
  const projectId = parsed.data.projectCode ? await resolveProjectId(parsed.data.projectCode) : null;

  try {
    const result = await logWalkInLeadAndVisit({
      displayName: parsed.data.displayName,
      phone: parsed.data.phone,
      businessName: parsed.data.businessName || null,
      leadSource: parsed.data.leadSource ?? LeadSource.FIELD_WALK_IN,
      projectId,
      clinicType: parsed.data.clinicType ?? null,
      city: parsed.data.city || null,
      subCity: parsed.data.subCity || null,
      address: parsed.data.address || null,
      landmark: parsed.data.landmark || null,
      visitedByUserId: user.id,
      visitType: parsed.data.visitType,
      outcome: parsed.data.outcome,
      outcomeNote: parsed.data.outcomeNote,
      pipelineStageAfter: parsed.data.pipelineStageAfter,
      dealValue: parsed.data.dealValue || null,
      contactPersonMet: parsed.data.contactPersonMet || null,
      decisionMakerMet: parsed.data.decisionMakerMet,
      competitorObserved: parsed.data.competitorObserved || null,
      materialsLeft: parsed.data.materialsLeft || null,
      locationAddress: parsed.data.locationAddress || parsed.data.address || null,
      checkInLat: parsed.data.checkInLat || null,
      checkInLng: parsed.data.checkInLng || null,
      checkInAccuracyMeters: parsed.data.checkInAccuracyMeters ?? null,
      durationMinutes: parsed.data.durationMinutes ?? null,
      nextFollowUpDate: parsed.data.nextFollowUpDate || null,
      nextFollowUpTime: parsed.data.nextFollowUpTime || null,
      nextFollowUpType: parsed.data.nextFollowUpType ?? null,
      nextFollowUpPriority: parsed.data.nextFollowUpPriority ?? null,
      nextFollowUpNote: parsed.data.nextFollowUpNote || null,
      lossReason: parsed.data.lossReason ?? null,
      visitedAt: parsed.data.visitedAt ?? undefined,
    });

    revalidateVisitPaths(result.client.code);
    return { ok: true as const, clientCode: result.client.code };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Could not log walk-in visit." };
  }
}

export async function editVisitAction(input: z.infer<typeof editVisitSchema>) {
  const parsed = editVisitSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid visit update." };

  const user = await requirePermission("visits:edit");
  try {
    await editVisit({
      visitId: parsed.data.visitId,
      actorUserId: user.id,
      visitType: parsed.data.visitType,
      outcome: parsed.data.outcome,
      outcomeNote: parsed.data.outcomeNote,
      pipelineStageAfter: parsed.data.pipelineStageAfter,
      dealValue: parsed.data.dealValue || null,
      contactPersonMet: parsed.data.contactPersonMet,
      decisionMakerMet: parsed.data.decisionMakerMet,
      competitorObserved: parsed.data.competitorObserved,
      materialsLeft: parsed.data.materialsLeft,
      durationMinutes: parsed.data.durationMinutes,
    });
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Could not update visit." };
  }

  revalidateVisitPaths(parsed.data.clientCode);
  return { ok: true as const };
}

export async function deleteVisitAction(visitId: number, clientCode?: string) {
  const user = await requirePermission("visits:delete");
  try {
    await softDeleteVisit(visitId, user.id);
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Could not delete visit." };
  }
  revalidateVisitPaths(clientCode);
  return { ok: true as const };
}

export async function searchLeadsForVisitAction(query: string) {
  await requirePermission("leads:view");
  return searchLeadsQuick(query);
}
