"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/require-user";
import { restoreDeletedRecord, saveWorkspaceSettings } from "@/services/governance.service";

const workspaceSettingsSchema = z.object({
  currency: z.enum(["ETB", "USD"]),
  timezone: z.string().min(2),
  workingDays: z.array(z.number().int().min(0).max(6)).min(1),
  workStartTime: z.string().regex(/^\d{2}:\d{2}$/),
  workEndTime: z.string().regex(/^\d{2}:\d{2}$/),
  speedToLeadSlaMins: z.number().int().min(5).max(1440),
  staleLeadDays: z.number().int().min(1).max(180),
  overdueEscalationDays: z.number().int().min(1).max(30),
  snoozeEscalationThreshold: z.number().int().min(1).max(20),
});

export async function saveWorkspaceSettingsAction(input: z.infer<typeof workspaceSettingsSchema>) {
  const parsed = workspaceSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid settings." };

  const user = await requirePermission("settings:manage_workspace");
  await saveWorkspaceSettings({ ...parsed.data, actorUserId: user.id });

  revalidatePath("/settings");
  revalidatePath("/performance");
  revalidatePath("/pipeline");
  return { ok: true as const };
}

export async function restoreRecordAction(input: { kind: "client" | "call" | "followup"; id: number }) {
  const user = await requirePermission("audit:restore");
  await restoreDeletedRecord({ ...input, actorUserId: user.id });
  revalidatePath("/team/audit");
  revalidatePath("/leads");
  revalidatePath("/calls");
  revalidatePath("/follow-ups");
  return { ok: true as const };
}

