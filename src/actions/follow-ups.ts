"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { FollowUpPriority, FollowUpType } from "@/entities";
import { hasPermission } from "@/lib/permissions";
import { requirePermission } from "@/lib/require-user";
import { resolveClientId } from "@/services/clients.service";
import {
  bulkReassignFollowUps,
  bulkRescheduleFollowUps,
  cancelFollowUp,
  completeFollowUp,
  createFollowUp,
  snoozeFollowUp,
  updateFollowUp,
} from "@/services/follow-ups.service";
import { notify } from "@/services/notifications.service";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date.");
const timeSchema = z
  .string()
  .regex(/^(\d{2}:\d{2}(:\d{2})?)?$/, "Pick a valid time.")
  .optional()
  .nullable();

const createFollowUpSchema = z.object({
  clientCode: z.string().min(1, "Select a lead."),
  type: z.enum(FollowUpType).default(FollowUpType.CALL),
  priority: z.enum(FollowUpPriority).default(FollowUpPriority.NORMAL),
  dueDate: dateSchema,
  dueTime: timeSchema,
  note: z.string().max(1000).optional().nullable(),
  assignedToUserId: z.number().int().positive().optional(),
});

const updateFollowUpSchema = z.object({
  followUpId: z.number().int().positive(),
  type: z.enum(FollowUpType).optional(),
  priority: z.enum(FollowUpPriority).optional(),
  dueDate: dateSchema.optional(),
  dueTime: timeSchema,
  note: z.string().max(1000).optional().nullable(),
  assignedToUserId: z.number().int().positive().optional(),
});

const snoozeFollowUpSchema = z.object({
  followUpId: z.number().int().positive(),
  dueDate: dateSchema,
  dueTime: timeSchema,
  reason: z.string().max(300).optional().nullable(),
});

const completeFollowUpSchema = z.object({
  followUpId: z.number().int().positive(),
  completionNote: z.string().max(1000).optional().nullable(),
});

const cancelFollowUpSchema = z.object({
  followUpId: z.number().int().positive(),
});

const bulkReassignSchema = z.object({
  followUpIds: z.array(z.number().int().positive()).min(1),
  toUserId: z.number().int().positive(),
});

const bulkRescheduleSchema = z.object({
  followUpIds: z.array(z.number().int().positive()).min(1),
  dueDate: dateSchema,
  dueTime: timeSchema,
});

function revalidateFollowUpPaths(clientCode?: string) {
  revalidatePath("/");
  revalidatePath("/follow-ups");
  revalidatePath("/leads");
  revalidatePath("/reports");
  if (clientCode) revalidatePath(`/leads/${clientCode}`);
}

export async function createFollowUpAction(input: z.infer<typeof createFollowUpSchema>) {
  const parsed = createFollowUpSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid follow-up." };

  const user = await requirePermission("followups:manage");
  const clientId = await resolveClientId(parsed.data.clientCode);
  if (!clientId) return { ok: false as const, error: "Lead not found." };

  const canReassign = hasPermission(user.permissions, "followups:reassign");
  const assigneeId = canReassign && parsed.data.assignedToUserId ? parsed.data.assignedToUserId : user.id;

  const created = await createFollowUp({
    clientId,
    assignedToUserId: assigneeId,
    createdByUserId: user.id,
    type: parsed.data.type,
    priority: parsed.data.priority,
    dueDate: parsed.data.dueDate,
    dueTime: parsed.data.dueTime,
    note: parsed.data.note,
  });

  if (assigneeId !== user.id) {
    try {
      await notify([assigneeId], "assignment", {
        title: "New follow-up assigned",
        body: `${user.name} scheduled a ${parsed.data.type} follow-up for ${parsed.data.dueDate}.`,
        url: "/follow-ups",
      });
    } catch (error) {
      console.error("Follow-up assignment notification failed", error);
    }
  }

  revalidateFollowUpPaths(parsed.data.clientCode);
  return { ok: true as const, id: created.id };
}

export async function updateFollowUpAction(input: z.infer<typeof updateFollowUpSchema>) {
  const parsed = updateFollowUpSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid follow-up update." };

  const user = await requirePermission("followups:manage");
  const canReassign = hasPermission(user.permissions, "followups:reassign");

  try {
    await updateFollowUp({
      ...parsed.data,
      actorUserId: user.id,
      canReassign,
    });
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Could not update follow-up." };
  }

  revalidateFollowUpPaths();
  return { ok: true as const };
}

export async function snoozeFollowUpAction(input: z.infer<typeof snoozeFollowUpSchema>) {
  const parsed = snoozeFollowUpSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid snooze date." };

  const user = await requirePermission("followups:manage");
  const canReassign = hasPermission(user.permissions, "followups:reassign");

  try {
    await snoozeFollowUp({
      ...parsed.data,
      actorUserId: user.id,
      canReassign,
    });
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Could not snooze follow-up." };
  }

  revalidateFollowUpPaths();
  return { ok: true as const };
}

export async function completeFollowUpAction(input: z.infer<typeof completeFollowUpSchema>) {
  const parsed = completeFollowUpSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid completion." };

  const user = await requirePermission("followups:manage");
  const canReassign = hasPermission(user.permissions, "followups:reassign");

  try {
    await completeFollowUp({
      ...parsed.data,
      actorUserId: user.id,
      canReassign,
    });
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Could not complete follow-up." };
  }

  revalidateFollowUpPaths();
  return { ok: true as const };
}

export async function cancelFollowUpAction(input: z.infer<typeof cancelFollowUpSchema>) {
  const parsed = cancelFollowUpSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid follow-up." };

  const user = await requirePermission("followups:manage");
  const canReassign = hasPermission(user.permissions, "followups:reassign");

  try {
    await cancelFollowUp({
      followUpId: parsed.data.followUpId,
      actorUserId: user.id,
      canReassign,
    });
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Could not cancel follow-up." };
  }

  revalidateFollowUpPaths();
  return { ok: true as const };
}

export async function bulkReassignFollowUpsAction(input: z.infer<typeof bulkReassignSchema>) {
  const parsed = bulkReassignSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Select follow-ups and a valid teammate." };

  const user = await requirePermission("followups:reassign");
  try {
    const count = await bulkReassignFollowUps({
      followUpIds: parsed.data.followUpIds,
      toUserId: parsed.data.toUserId,
      actorUserId: user.id,
    });

    if (parsed.data.toUserId !== user.id) {
      await notify([parsed.data.toUserId], "assignment", {
        title: "Follow-ups reassigned to you",
        body: `${user.name} reassigned ${count} follow-up${count === 1 ? "" : "s"} to you.`,
        url: "/follow-ups",
      }).catch(() => {});
    }

    revalidateFollowUpPaths();
    return { ok: true as const, count };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Bulk reassignment failed." };
  }
}

export async function bulkRescheduleFollowUpsAction(input: z.infer<typeof bulkRescheduleSchema>) {
  const parsed = bulkRescheduleSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Select follow-ups and a valid date." };

  const user = await requirePermission("followups:reassign");
  try {
    const count = await bulkRescheduleFollowUps({
      followUpIds: parsed.data.followUpIds,
      dueDate: parsed.data.dueDate,
      dueTime: parsed.data.dueTime,
      actorUserId: user.id,
    });
    revalidateFollowUpPaths();
    return { ok: true as const, count };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Bulk reschedule failed." };
  }
}

