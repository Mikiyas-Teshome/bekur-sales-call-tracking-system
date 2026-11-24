import "server-only";
import { In } from "typeorm";
import { getDataSource } from "@/db/data-source";
import { AuditLog, Call, Client, FollowUp, FollowUpPriority, FollowUpStatus, FollowUpType, openFollowUpStatuses, User } from "@/entities";
import { addDaysToYmd, computeDueAt, formatDueBadge, formatDueTimeLabel, normalizeDueTime, todayInWorkspace } from "@/lib/follow-up-time";
import { paginate, type Paginated } from "@/lib/pagination";

export type FollowUpBucket = "overdue" | "today" | "tomorrow" | "week" | "upcoming" | "completed" | "all";

export type FollowUpItem = {
  id: number;
  clientId: number;
  clientCode: string;
  clientName: string;
  clientInitials: string;
  clientBusiness: string;
  clientPhone: string;
  clientStage: string;
  campaignName: string;
  projectName: string;
  assignedToUserId: number;
  assignedToName: string;
  assignedToCode: string;
  type: FollowUpType;
  priority: FollowUpPriority;
  status: FollowUpStatus;
  dueDate: string;
  dueTime: string | null;
  dueTimeLabel: string | null;
  dueAt: string;
  dueBadge: string;
  dueTone: "destructive" | "warning" | "primary" | "muted";
  isOverdue: boolean;
  isToday: boolean;
  originalDueDate: string;
  snoozeCount: number;
  note: string | null;
  completionNote: string | null;
  completedAt: string | null;
  completedOnTime: boolean | null;
  lastCallOutcome: string | null;
  lastCallNote: string | null;
};

export type FollowUpSummary = {
  overdue: number;
  dueToday: number;
  upcomingWeek: number;
  completedThisWeek: number;
  complianceRate: number;
  totalOpen: number;
};

export type ListFollowUpsParams = {
  page: number;
  pageSize: number;
  bucket?: FollowUpBucket;
  type?: string;
  priority?: string;
  assigneeCode?: string;
  search?: string;
  scopedToUserId?: number | null;
};

function initialsOf(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function mapFollowUp(followUp: FollowUp, today: string, latestCallByClient?: Map<number, Call>): FollowUpItem {
  const badge = formatDueBadge(followUp.dueDate, followUp.dueTime, today);
  const lastCall = latestCallByClient?.get(followUp.clientId) ?? null;
  const completedOnTime =
    followUp.status === FollowUpStatus.COMPLETED && followUp.completedAt
      ? followUp.completedAt.getTime() <= followUp.dueAt.getTime()
      : null;

  return {
    id: followUp.id,
    clientId: followUp.clientId,
    clientCode: followUp.client.code,
    clientName: followUp.client.displayName,
    clientInitials: initialsOf(followUp.client.displayName),
    clientBusiness: followUp.client.businessName ?? "—",
    clientPhone: followUp.client.phone,
    clientStage: followUp.client.pipelineStage,
    campaignName: followUp.client.campaign?.name ?? "—",
    projectName: followUp.client.campaign?.project?.name ?? "—",
    assignedToUserId: followUp.assignedToUserId,
    assignedToName: followUp.assignedToUser?.fullName ?? "Unassigned",
    assignedToCode: followUp.assignedToUser?.code ?? "",
    type: followUp.type,
    priority: followUp.priority,
    status: followUp.status,
    dueDate: followUp.dueDate,
    dueTime: followUp.dueTime ? followUp.dueTime.slice(0, 5) : null,
    dueTimeLabel: formatDueTimeLabel(followUp.dueTime),
    dueAt: followUp.dueAt.toISOString(),
    dueBadge: followUp.status === FollowUpStatus.COMPLETED ? "Completed" : followUp.status === FollowUpStatus.CANCELLED ? "Cancelled" : badge.label,
    dueTone: followUp.status === FollowUpStatus.COMPLETED ? "muted" : followUp.status === FollowUpStatus.CANCELLED ? "muted" : badge.tone,
    isOverdue: openFollowUpStatuses.includes(followUp.status) && badge.isOverdue,
    isToday: openFollowUpStatuses.includes(followUp.status) && badge.isToday,
    originalDueDate: followUp.originalDueDate,
    snoozeCount: followUp.snoozeCount,
    note: followUp.note,
    completionNote: followUp.completionNote,
    completedAt: followUp.completedAt ? followUp.completedAt.toISOString() : null,
    completedOnTime,
    lastCallOutcome: lastCall?.outcome ?? null,
    lastCallNote: lastCall?.outcomeNote ?? null,
  };
}

async function getLatestCallsForClients(clientIds: number[]): Promise<Map<number, Call>> {
  const map = new Map<number, Call>();
  if (!clientIds.length) return map;
  const dataSource = await getDataSource();
  const calls = await dataSource
    .getRepository(Call)
    .createQueryBuilder("call")
    .where("call.clientId IN (:...clientIds)", { clientIds })
    .andWhere("call.deletedAt IS NULL")
    .orderBy("call.calledAt", "DESC")
    .getMany();

  for (const call of calls) {
    if (!map.has(call.clientId)) map.set(call.clientId, call);
  }
  return map;
}

export async function getFollowUpSummary(scopedToUserId?: number | null): Promise<FollowUpSummary> {
  const dataSource = await getDataSource();
  const today = todayInWorkspace();
  const nextWeek = addDaysToYmd(today, 7);
  const weekAgo = addDaysToYmd(today, -7);

  const base = () => {
    const qb = dataSource.getRepository(FollowUp).createQueryBuilder("fu").where("fu.deletedAt IS NULL");
    if (scopedToUserId) qb.andWhere("fu.assignedToUserId = :userId", { userId: scopedToUserId });
    return qb;
  };

  const [overdue, dueToday, upcomingWeek, totalOpen, dueLastWeek] = await Promise.all([
    base().andWhere("fu.status IN (:...open)", { open: openFollowUpStatuses }).andWhere("fu.dueDate < :today", { today }).getCount(),
    base().andWhere("fu.status IN (:...open)", { open: openFollowUpStatuses }).andWhere("fu.dueDate = :today", { today }).getCount(),
    base().andWhere("fu.status IN (:...open)", { open: openFollowUpStatuses }).andWhere("fu.dueDate > :today", { today }).andWhere("fu.dueDate <= :nextWeek", { nextWeek }).getCount(),
    base().andWhere("fu.status IN (:...open)", { open: openFollowUpStatuses }).getCount(),
    base()
      .andWhere("fu.dueDate >= :weekAgo", { weekAgo })
      .andWhere("fu.dueDate <= :today", { today })
      .andWhere("fu.status != :cancelled", { cancelled: FollowUpStatus.CANCELLED })
      .getMany(),
  ]);

  const completedThisWeek = dueLastWeek.filter((item) => item.status === FollowUpStatus.COMPLETED).length;
  const completedOnTime = dueLastWeek.filter((item) => item.status === FollowUpStatus.COMPLETED && item.completedAt && item.completedAt.getTime() <= item.dueAt.getTime()).length;
  const complianceRate = dueLastWeek.length === 0 ? 100 : Math.round((completedOnTime / dueLastWeek.length) * 100);

  return { overdue, dueToday, upcomingWeek, completedThisWeek, complianceRate, totalOpen };
}

export async function listFollowUps(params: ListFollowUpsParams): Promise<Paginated<FollowUpItem>> {
  const dataSource = await getDataSource();
  const today = todayInWorkspace();
  const tomorrow = addDaysToYmd(today, 1);
  const weekEnd = addDaysToYmd(today, 7);

  const query = dataSource
    .getRepository(FollowUp)
    .createQueryBuilder("fu")
    .leftJoinAndSelect("fu.client", "client")
    .leftJoinAndSelect("client.campaign", "campaign")
    .leftJoinAndSelect("campaign.project", "project")
    .leftJoinAndSelect("fu.assignedToUser", "assignee")
    .where("fu.deletedAt IS NULL")
    .andWhere("client.deletedAt IS NULL");

  if (params.scopedToUserId) {
    query.andWhere("fu.assignedToUserId = :scopedUserId", { scopedUserId: params.scopedToUserId });
  } else if (params.assigneeCode && params.assigneeCode !== "All reps") {
    query.andWhere("assignee.code = :assigneeCode", { assigneeCode: params.assigneeCode });
  }

  const bucket = params.bucket ?? "today";
  if (bucket === "overdue") {
    query.andWhere("fu.status IN (:...open)", { open: openFollowUpStatuses }).andWhere("fu.dueDate < :today", { today });
  } else if (bucket === "today") {
    query.andWhere("fu.status IN (:...open)", { open: openFollowUpStatuses }).andWhere("fu.dueDate <= :today", { today });
  } else if (bucket === "tomorrow") {
    query.andWhere("fu.status IN (:...open)", { open: openFollowUpStatuses }).andWhere("fu.dueDate = :tomorrow", { tomorrow });
  } else if (bucket === "week") {
    query.andWhere("fu.status IN (:...open)", { open: openFollowUpStatuses }).andWhere("fu.dueDate >= :today", { today }).andWhere("fu.dueDate <= :weekEnd", { weekEnd });
  } else if (bucket === "upcoming") {
    query.andWhere("fu.status IN (:...open)", { open: openFollowUpStatuses }).andWhere("fu.dueDate > :today", { today });
  } else if (bucket === "completed") {
    query.andWhere("fu.status = :completed", { completed: FollowUpStatus.COMPLETED });
  }

  if (params.type && params.type !== "All types") {
    query.andWhere("fu.type = :type", { type: params.type });
  }
  if (params.priority && params.priority !== "All priorities") {
    query.andWhere("fu.priority = :priority", { priority: params.priority });
  }
  if (params.search) {
    query.andWhere("(client.displayName ILIKE :search OR client.businessName ILIKE :search OR client.phone ILIKE :search OR fu.note ILIKE :search)", { search: `%${params.search}%` });
  }

  if (bucket === "completed") {
    query.orderBy("fu.completedAt", "DESC");
  } else {
    query.orderBy("fu.dueDate", "ASC").addOrderBy("fu.dueAt", "ASC");
  }

  const total = await query.getCount();
  const start = (params.page - 1) * params.pageSize;
  const rows = await query.skip(start).take(params.pageSize).getMany();
  const latestCalls = await getLatestCallsForClients(rows.map((row) => row.clientId));

  return paginate(
    rows.map((row) => mapFollowUp(row, today, latestCalls)),
    total,
    params.page,
    params.pageSize,
  );
}

export async function listAgendaFollowUps(options: { startDate: string; endDate: string; scopedToUserId?: number | null; assigneeCode?: string }): Promise<FollowUpItem[]> {
  const dataSource = await getDataSource();
  const today = todayInWorkspace();
  const query = dataSource
    .getRepository(FollowUp)
    .createQueryBuilder("fu")
    .leftJoinAndSelect("fu.client", "client")
    .leftJoinAndSelect("client.campaign", "campaign")
    .leftJoinAndSelect("campaign.project", "project")
    .leftJoinAndSelect("fu.assignedToUser", "assignee")
    .where("fu.deletedAt IS NULL")
    .andWhere("client.deletedAt IS NULL")
    .andWhere("fu.status IN (:...open)", { open: openFollowUpStatuses })
    .andWhere("fu.dueDate >= :startDate", { startDate: options.startDate })
    .andWhere("fu.dueDate <= :endDate", { endDate: options.endDate })
    .orderBy("fu.dueDate", "ASC")
    .addOrderBy("fu.dueAt", "ASC")
    .limit(120);

  if (options.scopedToUserId) {
    query.andWhere("fu.assignedToUserId = :scopedUserId", { scopedUserId: options.scopedToUserId });
  } else if (options.assigneeCode && options.assigneeCode !== "All reps") {
    query.andWhere("assignee.code = :assigneeCode", { assigneeCode: options.assigneeCode });
  }

  const rows = await query.getMany();
  const latestCalls = await getLatestCallsForClients(rows.map((row) => row.clientId));
  return rows.map((row) => mapFollowUp(row, today, latestCalls));
}

export async function listFocusQueue(scopedToUserId?: number | null): Promise<FollowUpItem[]> {
  const dataSource = await getDataSource();
  const today = todayInWorkspace();
  const query = dataSource
    .getRepository(FollowUp)
    .createQueryBuilder("fu")
    .leftJoinAndSelect("fu.client", "client")
    .leftJoinAndSelect("client.campaign", "campaign")
    .leftJoinAndSelect("campaign.project", "project")
    .leftJoinAndSelect("fu.assignedToUser", "assignee")
    .where("fu.deletedAt IS NULL")
    .andWhere("client.deletedAt IS NULL")
    .andWhere("fu.status IN (:...open)", { open: openFollowUpStatuses })
    .andWhere("fu.dueDate <= :today", { today })
    .orderBy("fu.dueDate", "ASC")
    .addOrderBy("fu.dueAt", "ASC")
    .limit(50);

  if (scopedToUserId) {
    query.andWhere("fu.assignedToUserId = :scopedUserId", { scopedUserId: scopedToUserId });
  }

  const rows = await query.getMany();
  const latestCalls = await getLatestCallsForClients(rows.map((row) => row.clientId));
  return rows.map((row) => mapFollowUp(row, today, latestCalls));
}

export async function listClientFollowUps(clientId: number): Promise<FollowUpItem[]> {
  const dataSource = await getDataSource();
  const today = todayInWorkspace();
  const rows = await dataSource
    .getRepository(FollowUp)
    .createQueryBuilder("fu")
    .leftJoinAndSelect("fu.client", "client")
    .leftJoinAndSelect("client.campaign", "campaign")
    .leftJoinAndSelect("campaign.project", "project")
    .leftJoinAndSelect("fu.assignedToUser", "assignee")
    .where("fu.clientId = :clientId", { clientId })
    .andWhere("fu.deletedAt IS NULL")
    .orderBy("CASE WHEN fu.status IN ('Pending', 'Snoozed') THEN 0 ELSE 1 END", "ASC")
    .addOrderBy("fu.dueDate", "ASC")
    .addOrderBy("fu.createdAt", "DESC")
    .getMany();

  return rows.map((row) => mapFollowUp(row, today));
}

export async function createFollowUp(input: {
  clientId: number;
  assignedToUserId: number;
  createdByUserId: number;
  type: FollowUpType;
  priority: FollowUpPriority;
  dueDate: string;
  dueTime?: string | null;
  note?: string | null;
  sourceCallId?: number | null;
}) {
  const dataSource = await getDataSource();
  const normalizedTime = normalizeDueTime(input.dueTime);
  const dueAt = computeDueAt(input.dueDate, normalizedTime);

  const followUp = await dataSource.getRepository(FollowUp).save(
    dataSource.getRepository(FollowUp).create({
      clientId: input.clientId,
      assignedToUserId: input.assignedToUserId,
      createdByUserId: input.createdByUserId,
      sourceCallId: input.sourceCallId ?? null,
      type: input.type,
      priority: input.priority,
      status: FollowUpStatus.PENDING,
      dueDate: input.dueDate,
      dueTime: normalizedTime,
      dueAt,
      originalDueDate: input.dueDate,
      note: input.note?.trim() || null,
    }),
  );

  return followUp;
}

export async function updateFollowUp(input: {
  followUpId: number;
  actorUserId: number;
  canReassign: boolean;
  type?: FollowUpType;
  priority?: FollowUpPriority;
  dueDate?: string;
  dueTime?: string | null;
  note?: string | null;
  assignedToUserId?: number;
}) {
  const dataSource = await getDataSource();
  const repo = dataSource.getRepository(FollowUp);
  const existing = await repo.findOneBy({ id: input.followUpId });
  if (!existing) throw new Error("Follow-up not found.");
  if (!input.canReassign && existing.assignedToUserId !== input.actorUserId) {
    throw new Error("You can only edit your own follow-ups.");
  }

  const before = { dueDate: existing.dueDate, dueTime: existing.dueTime, type: existing.type, priority: existing.priority, assignedToUserId: existing.assignedToUserId, note: existing.note };

  if (input.type) existing.type = input.type;
  if (input.priority) existing.priority = input.priority;
  if (input.note !== undefined) existing.note = input.note?.trim() || null;
  if (input.assignedToUserId && input.canReassign) existing.assignedToUserId = input.assignedToUserId;
  if (input.dueDate !== undefined || input.dueTime !== undefined) {
    const nextDate = input.dueDate ?? existing.dueDate;
    const nextTime = input.dueTime !== undefined ? normalizeDueTime(input.dueTime) : existing.dueTime;
    existing.dueDate = nextDate;
    existing.dueTime = nextTime;
    existing.dueAt = computeDueAt(nextDate, nextTime);
    existing.reminderSentAt = null;
  }

  await repo.save(existing);

  await dataSource.getRepository(AuditLog).save(
    dataSource.getRepository(AuditLog).create({
      actorUserId: input.actorUserId,
      action: "followup.update",
      resourceType: "FollowUp",
      resourceId: existing.id,
      before,
      after: { dueDate: existing.dueDate, dueTime: existing.dueTime, type: existing.type, priority: existing.priority, assignedToUserId: existing.assignedToUserId, note: existing.note },
    }),
  );

  return existing;
}

export async function snoozeFollowUp(input: {
  followUpId: number;
  actorUserId: number;
  canReassign: boolean;
  dueDate: string;
  dueTime?: string | null;
  reason?: string | null;
}) {
  const dataSource = await getDataSource();
  const repo = dataSource.getRepository(FollowUp);
  const existing = await repo.findOneBy({ id: input.followUpId });
  if (!existing) throw new Error("Follow-up not found.");
  if (!input.canReassign && existing.assignedToUserId !== input.actorUserId) {
    throw new Error("You can only snooze your own follow-ups.");
  }

  const normalizedTime = normalizeDueTime(input.dueTime);
  const before = { dueDate: existing.dueDate, dueTime: existing.dueTime, snoozeCount: existing.snoozeCount };

  existing.dueDate = input.dueDate;
  existing.dueTime = normalizedTime;
  existing.dueAt = computeDueAt(input.dueDate, normalizedTime);
  existing.status = FollowUpStatus.SNOOZED;
  existing.snoozeCount += 1;
  existing.reminderSentAt = null;
  if (input.reason?.trim()) {
    existing.note = existing.note ? `${existing.note}\n[Snoozed: ${input.reason.trim()}]` : `[Snoozed: ${input.reason.trim()}]`;
  }

  await repo.save(existing);

  await dataSource.getRepository(AuditLog).save(
    dataSource.getRepository(AuditLog).create({
      actorUserId: input.actorUserId,
      action: "followup.snooze",
      resourceType: "FollowUp",
      resourceId: existing.id,
      before,
      after: { dueDate: existing.dueDate, dueTime: existing.dueTime, snoozeCount: existing.snoozeCount },
    }),
  );

  return existing;
}

export async function completeFollowUp(input: {
  followUpId: number;
  actorUserId: number;
  canReassign: boolean;
  completionNote?: string | null;
}) {
  const dataSource = await getDataSource();
  const repo = dataSource.getRepository(FollowUp);
  const existing = await repo.findOneBy({ id: input.followUpId });
  if (!existing) throw new Error("Follow-up not found.");
  if (!input.canReassign && existing.assignedToUserId !== input.actorUserId) {
    throw new Error("You can only complete your own follow-ups.");
  }

  existing.status = FollowUpStatus.COMPLETED;
  existing.completedAt = new Date();
  existing.completedByUserId = input.actorUserId;
  existing.completionNote = input.completionNote?.trim() || null;

  await repo.save(existing);
  return existing;
}

export async function cancelFollowUp(input: { followUpId: number; actorUserId: number; canReassign: boolean }) {
  const dataSource = await getDataSource();
  const repo = dataSource.getRepository(FollowUp);
  const existing = await repo.findOneBy({ id: input.followUpId });
  if (!existing) throw new Error("Follow-up not found.");
  if (!input.canReassign && existing.assignedToUserId !== input.actorUserId) {
    throw new Error("You can only cancel your own follow-ups.");
  }

  const before = { status: existing.status };
  existing.status = FollowUpStatus.CANCELLED;
  await repo.save(existing);

  await dataSource.getRepository(AuditLog).save(
    dataSource.getRepository(AuditLog).create({
      actorUserId: input.actorUserId,
      action: "followup.cancel",
      resourceType: "FollowUp",
      resourceId: existing.id,
      before,
      after: { status: existing.status },
    }),
  );

  return existing;
}

export async function bulkReassignFollowUps(input: { followUpIds: number[]; toUserId: number; actorUserId: number }) {
  if (!input.followUpIds.length) return 0;
  const dataSource = await getDataSource();

  return dataSource.transaction(async (manager) => {
    const targetUser = await manager.getRepository(User).findOneBy({ id: input.toUserId, active: true });
    if (!targetUser) throw new Error("Target assignee not found.");

    const followUps = await manager.getRepository(FollowUp).findBy({ id: In(input.followUpIds) });
    for (const item of followUps) {
      const before = { assignedToUserId: item.assignedToUserId };
      item.assignedToUserId = targetUser.id;
      await manager.getRepository(FollowUp).save(item);
      await manager.getRepository(AuditLog).save(
        manager.getRepository(AuditLog).create({
          actorUserId: input.actorUserId,
          action: "followup.reassign",
          resourceType: "FollowUp",
          resourceId: item.id,
          before,
          after: { assignedToUserId: targetUser.id },
        }),
      );
    }
    return followUps.length;
  });
}

export async function bulkRescheduleFollowUps(input: { followUpIds: number[]; dueDate: string; dueTime?: string | null; actorUserId: number }) {
  if (!input.followUpIds.length) return 0;
  const dataSource = await getDataSource();
  const normalizedTime = normalizeDueTime(input.dueTime);
  const dueAt = computeDueAt(input.dueDate, normalizedTime);

  return dataSource.transaction(async (manager) => {
    const followUps = await manager.getRepository(FollowUp).findBy({ id: In(input.followUpIds) });
    for (const item of followUps) {
      const before = { dueDate: item.dueDate, dueTime: item.dueTime };
      item.dueDate = input.dueDate;
      item.dueTime = normalizedTime;
      item.dueAt = dueAt;
      item.reminderSentAt = null;
      await manager.getRepository(FollowUp).save(item);
      await manager.getRepository(AuditLog).save(
        manager.getRepository(AuditLog).create({
          actorUserId: input.actorUserId,
          action: "followup.reschedule",
          resourceType: "FollowUp",
          resourceId: item.id,
          before,
          after: { dueDate: input.dueDate, dueTime: normalizedTime },
        }),
      );
    }
    return followUps.length;
  });
}

export async function getOverdueFollowUpsByAssignee() {
  const dataSource = await getDataSource();
  const today = todayInWorkspace();
  const rows = await dataSource
    .getRepository(FollowUp)
    .createQueryBuilder("fu")
    .innerJoin("fu.client", "client")
    .select("fu.assignedToUserId", "userId")
    .addSelect("COUNT(*)", "count")
    .where("fu.deletedAt IS NULL")
    .andWhere("client.deletedAt IS NULL")
    .andWhere("fu.status IN (:...open)", { open: openFollowUpStatuses })
    .andWhere("fu.dueDate < :today", { today })
    .groupBy("fu.assignedToUserId")
    .getRawMany<{ userId: number; count: string }>();

  return rows.map((row) => ({ userId: Number(row.userId), count: Number(row.count) }));
}

export async function getTodayDigestByAssignee() {
  const dataSource = await getDataSource();
  const today = todayInWorkspace();
  const rows = await dataSource
    .getRepository(FollowUp)
    .createQueryBuilder("fu")
    .innerJoin("fu.client", "client")
    .select("fu.assignedToUserId", "userId")
    .addSelect("SUM(CASE WHEN fu.dueDate < :today THEN 1 ELSE 0 END)", "overdue")
    .addSelect("SUM(CASE WHEN fu.dueDate = :today THEN 1 ELSE 0 END)", "dueToday")
    .where("fu.deletedAt IS NULL")
    .andWhere("client.deletedAt IS NULL")
    .andWhere("fu.status IN (:...open)", { open: openFollowUpStatuses })
    .andWhere("fu.dueDate <= :today", { today })
    .groupBy("fu.assignedToUserId")
    .getRawMany<{ userId: number; overdue: string; dueToday: string }>();

  return rows.map((row) => ({ userId: Number(row.userId), overdue: Number(row.overdue), dueToday: Number(row.dueToday) }));
}

export async function claimDueSoonReminders(windowMinutes = 30) {
  const dataSource = await getDataSource();
  const now = new Date();
  const windowEnd = new Date(now.getTime() + windowMinutes * 60_000);

  const items = await dataSource
    .getRepository(FollowUp)
    .createQueryBuilder("fu")
    .leftJoinAndSelect("fu.client", "client")
    .where("fu.deletedAt IS NULL")
    .andWhere("client.deletedAt IS NULL")
    .andWhere("fu.status IN (:...open)", { open: openFollowUpStatuses })
    .andWhere("fu.dueTime IS NOT NULL")
    .andWhere("fu.reminderSentAt IS NULL")
    .andWhere("fu.dueAt >= :now", { now })
    .andWhere("fu.dueAt <= :windowEnd", { windowEnd })
    .getMany();

  if (items.length) {
    await dataSource
      .getRepository(FollowUp)
      .createQueryBuilder()
      .update(FollowUp)
      .set({ reminderSentAt: now })
      .where("id IN (:...ids)", { ids: items.map((item) => item.id) })
      .execute();
  }

  return items;
}

export async function claimOverdueEscalations(overdueDaysThreshold = 3, snoozeThreshold = 3) {
  const dataSource = await getDataSource();
  const cutoffDate = addDaysToYmd(todayInWorkspace(), -overdueDaysThreshold);
  const now = new Date();

  const items = await dataSource
    .getRepository(FollowUp)
    .createQueryBuilder("fu")
    .leftJoinAndSelect("fu.client", "client")
    .leftJoinAndSelect("fu.assignedToUser", "assignee")
    .where("fu.deletedAt IS NULL")
    .andWhere("client.deletedAt IS NULL")
    .andWhere("fu.status IN (:...open)", { open: openFollowUpStatuses })
    .andWhere("fu.escalatedAt IS NULL")
    .andWhere("(fu.dueDate <= :cutoffDate OR fu.snoozeCount >= :snoozeThreshold)", { cutoffDate, snoozeThreshold })
    .getMany();

  if (items.length) {
    await dataSource
      .getRepository(FollowUp)
      .createQueryBuilder()
      .update(FollowUp)
      .set({ escalatedAt: now })
      .where("id IN (:...ids)", { ids: items.map((item) => item.id) })
      .execute();
  }

  return items;
}

export async function listSelectableClientsForFollowUp() {
  const dataSource = await getDataSource();
  const clients = await dataSource
    .getRepository(Client)
    .createQueryBuilder("client")
    .where("client.deletedAt IS NULL")
    .orderBy("client.updatedAt", "DESC")
    .limit(150)
    .getMany();

  return clients.map((client) => ({
    code: client.code,
    name: client.displayName,
    business: client.businessName ?? "—",
    phone: client.phone,
  }));
}

