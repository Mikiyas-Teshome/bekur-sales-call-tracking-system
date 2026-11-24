"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { TargetCadence } from "@/entities";
import { requirePermission, requireUser } from "@/lib/require-user";
import { resolveClientId } from "@/services/clients.service";
import {
  acknowledgeCoachingNote,
  applyCadenceToClient,
  applyTargetTemplateToUsers,
  clonePreviousPeriodTargets,
  createCoachingNote,
  saveCommissionPlan,
  saveExtendedKpiTarget,
} from "@/services/performance.service";
import { notify } from "@/services/notifications.service";

const extendedTargetSchema = z.object({
  userId: z.number().int().positive(),
  period: z.string().regex(/^\d{4}-\d{2}$/),
  cadence: z.enum(TargetCadence).optional(),
  calls: z.number().min(0),
  contacts: z.number().min(0),
  demos: z.number().min(0),
  proposals: z.number().min(0),
  dealsWon: z.number().min(0),
  revenue: z.number().min(0),
  followUpCompliance: z.number().min(0).max(100),
  speedToLeadMins: z.number().min(1).max(1440),
});

export async function saveExtendedTargetAction(input: z.infer<typeof extendedTargetSchema>) {
  const parsed = extendedTargetSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid target." };

  const actor = await requirePermission("kpi:manage_targets");
  await saveExtendedKpiTarget({
    userId: parsed.data.userId,
    period: parsed.data.period,
    cadence: parsed.data.cadence,
    setByUserId: actor.id,
    values: {
      calls: parsed.data.calls,
      contacts: parsed.data.contacts,
      demos: parsed.data.demos,
      proposals: parsed.data.proposals,
      dealsWon: parsed.data.dealsWon,
      revenue: parsed.data.revenue,
      followUpCompliance: parsed.data.followUpCompliance,
      speedToLeadMins: parsed.data.speedToLeadMins,
    },
  });

  revalidatePath("/performance");
  revalidatePath("/reports");
  return { ok: true as const };
}

const commissionPlanSchema = z.object({
  name: z.string().trim().min(2),
  perDemoBonus: z.number().min(0),
  tiers: z.array(z.object({ minAttainmentPct: z.number().min(0), ratePct: z.number().min(0).max(100) })).min(1),
});

export async function saveCommissionPlanAction(input: z.infer<typeof commissionPlanSchema>) {
  const parsed = commissionPlanSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid commission plan." };
  const actor = await requirePermission("commissions:manage");
  await saveCommissionPlan({ ...parsed.data, actorUserId: actor.id });
  revalidatePath("/performance");
  return { ok: true as const };
}

export async function applyTargetTemplateAction(input: { templateId: number; userIds: number[]; period: string }) {
  const actor = await requirePermission("kpi:manage_targets");
  const count = await applyTargetTemplateToUsers({ ...input, actorUserId: actor.id });
  revalidatePath("/performance");
  revalidatePath("/reports");
  return { ok: true as const, count };
}

export async function cloneTargetsAction(input: { targetPeriod: string; growthMultiplierPct?: number }) {
  const actor = await requirePermission("kpi:manage_targets");
  const count = await clonePreviousPeriodTargets({ ...input, actorUserId: actor.id });
  revalidatePath("/performance");
  revalidatePath("/reports");
  return { ok: true as const, count };
}

const coachingNoteSchema = z.object({
  repUserId: z.number().int().positive(),
  period: z.string().regex(/^\d{4}-\d{2}$/),
  title: z.string().trim().min(2, "Add a title."),
  body: z.string().trim().min(2, "Add coaching feedback."),
  actionItem: z.string().trim().optional().nullable(),
});

export async function createCoachingNoteAction(input: z.infer<typeof coachingNoteSchema>) {
  const parsed = coachingNoteSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid coaching note." };

  const actor = await requirePermission("coaching:manage");
  await createCoachingNote({ ...parsed.data, authorUserId: actor.id });
  await notify([parsed.data.repUserId], "team-activity", {
    title: "New 1:1 coaching note",
    body: `${actor.name} added coaching feedback: ${parsed.data.title}`,
    url: "/performance",
  }).catch(() => {});

  revalidatePath("/performance");
  return { ok: true as const };
}

export async function acknowledgeCoachingNoteAction(noteId: number) {
  const user = await requireUser();
  try {
    await acknowledgeCoachingNote(noteId, user.id);
    revalidatePath("/performance");
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Could not acknowledge note." };
  }
}

export async function applyCadenceAction(input: { cadenceId: number; clientCode: string }) {
  const user = await requirePermission("followups:manage");
  const clientId = await resolveClientId(input.clientCode);
  if (!clientId) return { ok: false as const, error: "Lead not found." };
  const count = await applyCadenceToClient({
    cadenceId: input.cadenceId,
    clientId,
    assignedToUserId: user.id,
    createdByUserId: user.id,
  });
  revalidatePath("/follow-ups");
  revalidatePath(`/leads/${input.clientCode}`);
  return { ok: true as const, count };
}

