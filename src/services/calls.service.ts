import "server-only";
import { getDataSource } from "@/db/data-source";
import { Call, CallDirection, CallOutcome, Client, closedPipelineStages, FollowUp, FollowUpPriority, FollowUpStatus, FollowUpType, LossReason, openFollowUpStatuses, PipelineStage } from "@/entities";
import { resolveCallTimestamp } from "@/lib/call-timestamp";
import { computeDueAt, normalizeDueTime, todayInWorkspace } from "@/lib/follow-up-time";
import { paginate, type Paginated } from "@/lib/pagination";

export type CallLogRow = {
  id: string;
  clientCode: string;
  clientName: string;
  clientPhone: string;
  outcome: string;
  stage: string;
  note: string;
  date: string;
  calledAt: string;
  value: string | null;
  rep: string;
  campaign: string;
  project: string;
};

export type ListAllCallsParams = {
  page: number;
  pageSize: number;
  search?: string;
  outcome?: string;
  repCode?: string;
};

export async function listAllCalls(params: ListAllCallsParams): Promise<Paginated<CallLogRow>> {
  const dataSource = await getDataSource();
  const query = dataSource
    .getRepository(Call)
    .createQueryBuilder("call")
    .leftJoinAndSelect("call.client", "client")
    .leftJoinAndSelect("call.loggedByUser", "loggedByUser")
    .leftJoinAndSelect("call.campaign", "campaign")
    .leftJoinAndSelect("call.project", "project")
    .where("call.deletedAt IS NULL")
    .orderBy("call.calledAt", "DESC");

  if (params.search) {
    query.andWhere("(client.displayName ILIKE :search OR client.phone ILIKE :search OR call.outcomeNote ILIKE :search)", { search: `%${params.search}%` });
  }
  if (params.outcome && params.outcome !== "All outcomes") {
    query.andWhere("call.outcome = :outcome", { outcome: params.outcome });
  }
  if (params.repCode && params.repCode !== "All reps") {
    query.andWhere("loggedByUser.code = :repCode", { repCode: params.repCode });
  }

  const total = await query.getCount();
  const start = (params.page - 1) * params.pageSize;
  const calls = await query.skip(start).take(params.pageSize).getMany();

  const items: CallLogRow[] = calls.map((call) => ({
    id: `call-${call.id}`,
    clientCode: call.client.code,
    clientName: call.client.displayName,
    clientPhone: call.client.phone,
    outcome: call.outcome as string,
    stage: call.pipelineStageAfter as string,
    note: call.outcomeNote ?? "",
    date: call.calledAt.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).replace(",", " ·"),
    calledAt: call.calledAt.toISOString(),
    value: call.dealValue ? `$${Number(call.dealValue).toLocaleString()}` : null,
    rep: call.loggedByUser.fullName,
    campaign: call.campaign?.name ?? "—",
    project: call.project?.name ?? "—",
  }));

  return paginate(items, total, params.page, params.pageSize);
}

export async function getCallHistory(clientId: number) {
  const dataSource = await getDataSource();
  return dataSource
    .getRepository(Call)
    .createQueryBuilder("call")
    .leftJoinAndSelect("call.loggedByUser", "loggedByUser")
    .where("call.clientId = :clientId", { clientId })
    .andWhere("call.deletedAt IS NULL")
    .orderBy("call.calledAt", "DESC")
    .getMany();
}

export async function getCallHistoryView(clientId: number) {
  const calls = await getCallHistory(clientId);

  return calls.map((call) => ({
    id: `call-${call.id}`,
    outcome: call.outcome as string,
    stage: call.pipelineStageAfter as string,
    note: call.outcomeNote ?? "",
    date: call.calledAt.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).replace(",", " ·"),
    calledAt: call.calledAt.toISOString(),
    value: call.dealValue ? `$${Number(call.dealValue).toLocaleString()}` : null,
    rep: call.loggedByUser.fullName,
  }));
}

export async function logCall(input: {
  clientId: number;
  loggedByUserId: number;
  outcome: CallOutcome;
  outcomeNote: string | null;
  pipelineStageAfter: PipelineStage;
  dealValue: string | null;
  nextFollowUpDate: string | null;
  nextFollowUpTime?: string | null;
  nextFollowUpType?: FollowUpType | null;
  nextFollowUpPriority?: FollowUpPriority | null;
  nextFollowUpNote?: string | null;
  completeFollowUpId?: number | null;
  durationSeconds?: number | null;
  direction?: CallDirection;
  lossReason?: LossReason | null;
  calledAt?: string | null;
}) {
  const dataSource = await getDataSource();
  const now = new Date();
  const today = todayInWorkspace(now);

  const call = await dataSource.transaction(async (manager) => {
    const client = await manager.getRepository(Client).findOneOrFail({ where: { id: input.clientId }, relations: { campaign: true } });

    const savedCall = await manager.getRepository(Call).save(
      manager.getRepository(Call).create({
        clientId: client.id,
        loggedByUserId: input.loggedByUserId,
        campaignId: client.campaignId,
        projectId: client.campaign?.projectId ?? client.projectId ?? null,
        calledAt: resolveCallTimestamp(input.calledAt),
        outcome: input.outcome,
        outcomeNote: input.outcomeNote,
        pipelineStageAfter: input.pipelineStageAfter,
        dealValue: input.dealValue,
        nextFollowUpDate: input.nextFollowUpDate,
        durationSeconds: input.durationSeconds ?? null,
        direction: input.direction ?? CallDirection.OUTBOUND,
      }),
    );

    client.pipelineStage = input.pipelineStageAfter;
    if (!client.firstContactAt) client.firstContactAt = savedCall.calledAt;
    if (input.lossReason) client.lossReason = input.lossReason;
    await manager.getRepository(Client).save(client);

    const followUpRepo = manager.getRepository(FollowUp);

    if (input.completeFollowUpId) {
      await followUpRepo
        .createQueryBuilder()
        .update(FollowUp)
        .set({
          status: FollowUpStatus.COMPLETED,
          completedAt: now,
          completedByUserId: input.loggedByUserId,
          completedByCallId: savedCall.id,
        })
        .where("id = :id AND clientId = :clientId AND status IN (:...open)", {
          id: input.completeFollowUpId,
          clientId: client.id,
          open: openFollowUpStatuses,
        })
        .execute();
    } else {
      await followUpRepo
        .createQueryBuilder()
        .update(FollowUp)
        .set({
          status: FollowUpStatus.COMPLETED,
          completedAt: now,
          completedByUserId: input.loggedByUserId,
          completedByCallId: savedCall.id,
        })
        .where("clientId = :clientId AND status IN (:...open) AND dueDate <= :today", {
          clientId: client.id,
          open: openFollowUpStatuses,
          today,
        })
        .execute();
    }

    if (closedPipelineStages.includes(input.pipelineStageAfter)) {
      await followUpRepo
        .createQueryBuilder()
        .update(FollowUp)
        .set({ status: FollowUpStatus.CANCELLED })
        .where("clientId = :clientId AND status IN (:...open)", {
          clientId: client.id,
          open: openFollowUpStatuses,
        })
        .execute();
    } else if (input.nextFollowUpDate) {
      const normalizedTime = normalizeDueTime(input.nextFollowUpTime);
      await followUpRepo.save(
        followUpRepo.create({
          clientId: client.id,
          assignedToUserId: client.currentAssignedUserId ?? input.loggedByUserId,
          createdByUserId: input.loggedByUserId,
          sourceCallId: savedCall.id,
          type: input.nextFollowUpType ?? FollowUpType.CALL,
          priority: input.nextFollowUpPriority ?? FollowUpPriority.NORMAL,
          status: FollowUpStatus.PENDING,
          dueDate: input.nextFollowUpDate,
          dueTime: normalizedTime,
          dueAt: computeDueAt(input.nextFollowUpDate, normalizedTime),
          originalDueDate: input.nextFollowUpDate,
          note: input.nextFollowUpNote?.trim() || input.outcomeNote || null,
        }),
      );
    }

    return { savedCall, clientName: client.displayName };
  });

  if (input.pipelineStageAfter === PipelineStage.CLOSED_WON) {
    try {
      const { listUserIdsWithPermission } = await import("@/services/roles.service");
      const { notify } = await import("@/services/notifications.service");
      const managerIds = (await listUserIdsWithPermission("dashboard:view_team_scope")).filter((id) => id !== input.loggedByUserId);
      if (managerIds.length) await notify(managerIds, "team-activity", { title: "Deal closed 🎉", body: `${call.clientName} was just marked Closed Won.`, url: "/leads" });
    } catch (error) {
      console.error("Team activity notification failed", error);
    }
  }

  return call.savedCall;
}
