import "server-only";
import type { EntityManager } from "typeorm";
import { getDataSource } from "@/db/data-source";
import {
  AuditLog,
  Call,
  Client,
  ClientAssignment,
  ClinicType,
  closedPipelineStages,
  decisionMakerMetOutcomes,
  FollowUp,
  FollowUpPriority,
  FollowUpStatus,
  FollowUpType,
  LeadSource,
  LossReason,
  openFollowUpStatuses,
  PipelineStage,
  SalesVisit,
  VisitOutcome,
  VisitType,
} from "@/entities";
import { resolveCallTimestamp } from "@/lib/call-timestamp";
import { computeDueAt, normalizeDueTime, todayInWorkspace } from "@/lib/follow-up-time";
import { paginate, type Paginated } from "@/lib/pagination";
import { normalizePhone } from "@/lib/phone";
import { nextClientCode, notifyNewLeads } from "@/services/clients.service";

export type VisitLogRow = {
  id: string;
  visitId: number;
  clientCode: string;
  clientName: string;
  businessName: string;
  clientPhone: string;
  visitType: string;
  outcome: string;
  stage: string;
  note: string;
  contactPersonMet: string;
  decisionMakerMet: boolean;
  locationAddress: string;
  hasGps: boolean;
  checkInLat: string | null;
  checkInLng: string | null;
  competitorObserved: string | null;
  materialsLeft: string | null;
  durationMinutes: number | null;
  date: string;
  visitedAt: string;
  value: string | null;
  rep: string;
  campaign: string;
  project: string;
};

export type VisitHistoryItem = {
  id: string;
  visitId: number;
  visitType: string;
  outcome: string;
  stage: string;
  note: string;
  contactPersonMet: string;
  decisionMakerMet: boolean;
  locationAddress: string;
  hasGps: boolean;
  checkInLat: string | null;
  checkInLng: string | null;
  competitorObserved: string | null;
  materialsLeft: string | null;
  durationMinutes: number | null;
  date: string;
  visitedAt: string;
  value: string | null;
  rep: string;
};

export type VisitSummaryStats = {
  visitsThisWeek: number;
  decisionMakerReachRate: number;
  onSiteDemos: number;
  dealsClosed: number;
};

export type ListAllVisitsParams = {
  page: number;
  pageSize: number;
  search?: string;
  outcome?: string;
  visitType?: string;
  repCode?: string;
};

function formatVisitDate(date: Date) {
  return date.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).replace(",", " ·");
}

export async function getVisitSummaryStats(): Promise<VisitSummaryStats> {
  const dataSource = await getDataSource();
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);

  const row = await dataSource
    .getRepository(SalesVisit)
    .createQueryBuilder("visit")
    .select("COUNT(*)", "total")
    .addSelect("COUNT(*) FILTER (WHERE visit.decisionMakerMet = true OR visit.outcome IN (:...dmOutcomes))", "dmReached")
    .addSelect("COUNT(*) FILTER (WHERE visit.visitType = :demoType OR visit.outcome = :demoOutcome)", "demos")
    .addSelect("COUNT(DISTINCT visit.clientId) FILTER (WHERE visit.pipelineStageAfter = :won)", "won")
    .where("visit.deletedAt IS NULL")
    .andWhere("visit.visitedAt >= :weekAgo", { weekAgo })
    .setParameters({
      dmOutcomes: decisionMakerMetOutcomes,
      demoType: VisitType.ON_SITE_DEMO,
      demoOutcome: VisitOutcome.MET_DEMO_GIVEN,
      won: PipelineStage.CLOSED_WON,
    })
    .getRawOne<{ total: string; dmReached: string; demos: string; won: string }>();

  const total = Number(row?.total ?? 0);
  const dmReached = Number(row?.dmReached ?? 0);
  return {
    visitsThisWeek: total,
    decisionMakerReachRate: total === 0 ? 0 : Math.round((dmReached / total) * 100),
    onSiteDemos: Number(row?.demos ?? 0),
    dealsClosed: Number(row?.won ?? 0),
  };
}

export async function listAllVisits(params: ListAllVisitsParams): Promise<Paginated<VisitLogRow>> {
  const dataSource = await getDataSource();
  const query = dataSource
    .getRepository(SalesVisit)
    .createQueryBuilder("visit")
    .leftJoinAndSelect("visit.client", "client")
    .leftJoinAndSelect("visit.visitedByUser", "visitedByUser")
    .leftJoinAndSelect("visit.campaign", "campaign")
    .leftJoinAndSelect("visit.project", "project")
    .where("visit.deletedAt IS NULL")
    .orderBy("visit.visitedAt", "DESC");

  if (params.search) {
    query.andWhere(
      "(client.displayName ILIKE :search OR client.businessName ILIKE :search OR client.phone ILIKE :search OR visit.outcomeNote ILIKE :search OR visit.contactPersonMet ILIKE :search OR visit.locationAddress ILIKE :search)",
      { search: `%${params.search}%` },
    );
  }
  if (params.outcome && params.outcome !== "All outcomes") {
    query.andWhere("visit.outcome = :outcome", { outcome: params.outcome });
  }
  if (params.visitType && params.visitType !== "All types") {
    query.andWhere("visit.visitType = :visitType", { visitType: params.visitType });
  }
  if (params.repCode && params.repCode !== "All reps") {
    query.andWhere("visitedByUser.code = :repCode", { repCode: params.repCode });
  }

  const total = await query.getCount();
  const start = (params.page - 1) * params.pageSize;
  const visits = await query.skip(start).take(params.pageSize).getMany();

  const items: VisitLogRow[] = visits.map((visit) => ({
    id: `visit-${visit.id}`,
    visitId: visit.id,
    clientCode: visit.client.code,
    clientName: visit.client.displayName,
    businessName: visit.client.businessName ?? "—",
    clientPhone: visit.client.phone,
    visitType: visit.visitType as string,
    outcome: visit.outcome as string,
    stage: visit.pipelineStageAfter as string,
    note: visit.outcomeNote ?? "",
    contactPersonMet: visit.contactPersonMet ?? "—",
    decisionMakerMet: visit.decisionMakerMet,
    locationAddress: visit.locationAddress ?? visit.client.address ?? "—",
    hasGps: Boolean(visit.checkInLat && visit.checkInLng),
    checkInLat: visit.checkInLat,
    checkInLng: visit.checkInLng,
    competitorObserved: visit.competitorObserved,
    materialsLeft: visit.materialsLeft,
    durationMinutes: visit.durationMinutes,
    date: formatVisitDate(visit.visitedAt),
    visitedAt: visit.visitedAt.toISOString(),
    value: visit.dealValue ? `$${Number(visit.dealValue).toLocaleString()}` : null,
    rep: visit.visitedByUser.fullName,
    campaign: visit.campaign?.name ?? "Direct Field",
    project: visit.project?.name ?? "—",
  }));

  return paginate(items, total, params.page, params.pageSize);
}

export async function getVisitHistory(clientId: number) {
  const dataSource = await getDataSource();
  return dataSource
    .getRepository(SalesVisit)
    .createQueryBuilder("visit")
    .leftJoinAndSelect("visit.visitedByUser", "visitedByUser")
    .where("visit.clientId = :clientId", { clientId })
    .andWhere("visit.deletedAt IS NULL")
    .orderBy("visit.visitedAt", "DESC")
    .getMany();
}

export async function getVisitHistoryView(clientId: number): Promise<VisitHistoryItem[]> {
  const visits = await getVisitHistory(clientId);
  return visits.map((visit) => ({
    id: `visit-${visit.id}`,
    visitId: visit.id,
    visitType: visit.visitType as string,
    outcome: visit.outcome as string,
    stage: visit.pipelineStageAfter as string,
    note: visit.outcomeNote ?? "",
    contactPersonMet: visit.contactPersonMet ?? "—",
    decisionMakerMet: visit.decisionMakerMet,
    locationAddress: visit.locationAddress ?? "—",
    hasGps: Boolean(visit.checkInLat && visit.checkInLng),
    checkInLat: visit.checkInLat,
    checkInLng: visit.checkInLng,
    competitorObserved: visit.competitorObserved,
    materialsLeft: visit.materialsLeft,
    durationMinutes: visit.durationMinutes,
    date: formatVisitDate(visit.visitedAt),
    visitedAt: visit.visitedAt.toISOString(),
    value: visit.dealValue ? `$${Number(visit.dealValue).toLocaleString()}` : null,
    rep: visit.visitedByUser.fullName,
  }));
}

export type LogVisitInput = {
  clientId: number;
  visitedByUserId: number;
  visitType: VisitType;
  outcome: VisitOutcome;
  outcomeNote: string | null;
  pipelineStageAfter: PipelineStage;
  dealValue: string | null;
  contactPersonMet?: string | null;
  decisionMakerMet?: boolean;
  competitorObserved?: string | null;
  materialsLeft?: string | null;
  locationAddress?: string | null;
  checkInLat?: string | null;
  checkInLng?: string | null;
  checkInAccuracyMeters?: number | null;
  durationMinutes?: number | null;
  nextFollowUpDate: string | null;
  nextFollowUpTime?: string | null;
  nextFollowUpType?: FollowUpType | null;
  nextFollowUpPriority?: FollowUpPriority | null;
  nextFollowUpNote?: string | null;
  completeFollowUpId?: number | null;
  lossReason?: LossReason | null;
  visitedAt?: string | null;
};

async function persistVisitForClient(manager: EntityManager, client: Client, input: Omit<LogVisitInput, "clientId">, now: Date) {
  const today = todayInWorkspace(now);
  const visitedAt = resolveCallTimestamp(input.visitedAt);
  const inferredDm = input.decisionMakerMet ?? decisionMakerMetOutcomes.includes(input.outcome);

  const savedVisit = await manager.getRepository(SalesVisit).save(
    manager.getRepository(SalesVisit).create({
      clientId: client.id,
      visitedByUserId: input.visitedByUserId,
      campaignId: client.campaignId,
      projectId: client.campaign?.projectId ?? client.projectId ?? null,
      visitType: input.visitType,
      visitedAt,
      outcome: input.outcome,
      outcomeNote: input.outcomeNote,
      pipelineStageAfter: input.pipelineStageAfter,
      dealValue: input.dealValue,
      contactPersonMet: input.contactPersonMet ?? null,
      decisionMakerMet: inferredDm,
      competitorObserved: input.competitorObserved ?? null,
      materialsLeft: input.materialsLeft ?? null,
      locationAddress: input.locationAddress ?? client.address ?? null,
      checkInLat: input.checkInLat ?? null,
      checkInLng: input.checkInLng ?? null,
      checkInAccuracyMeters: input.checkInAccuracyMeters ?? null,
      durationMinutes: input.durationMinutes ?? null,
      nextFollowUpDate: input.nextFollowUpDate,
    }),
  );

  client.pipelineStage = input.pipelineStageAfter;
  if (!client.firstContactAt) client.firstContactAt = savedVisit.visitedAt;
  if (input.lossReason) client.lossReason = input.lossReason;
  if (input.locationAddress && !client.address) client.address = input.locationAddress;
  if (input.checkInLat && input.checkInLng && !client.latitude && !client.longitude) {
    client.latitude = input.checkInLat;
    client.longitude = input.checkInLng;
  }
  await manager.getRepository(Client).save(client);

  const followUpRepo = manager.getRepository(FollowUp);
  if (input.completeFollowUpId) {
    await followUpRepo
      .createQueryBuilder()
      .update(FollowUp)
      .set({
        status: FollowUpStatus.COMPLETED,
        completedAt: now,
        completedByUserId: input.visitedByUserId,
        completedByVisitId: savedVisit.id,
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
        completedByUserId: input.visitedByUserId,
        completedByVisitId: savedVisit.id,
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
        assignedToUserId: client.currentAssignedUserId ?? input.visitedByUserId,
        createdByUserId: input.visitedByUserId,
        sourceVisitId: savedVisit.id,
        type: input.nextFollowUpType ?? FollowUpType.ON_SITE_VISIT,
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

  return savedVisit;
}

async function notifyWonDealIfNeeded(stage: PipelineStage, clientName: string, actorUserId: number) {
  if (stage !== PipelineStage.CLOSED_WON) return;
  try {
    const { listUserIdsWithPermission } = await import("@/services/roles.service");
    const { notify } = await import("@/services/notifications.service");
    const managerIds = (await listUserIdsWithPermission("dashboard:view_team_scope")).filter((id) => id !== actorUserId);
    if (managerIds.length) {
      await notify(managerIds, "team-activity", { title: "Field deal closed", body: `${clientName} was marked Closed Won after an in-person visit.`, url: "/visits" });
    }
  } catch (error) {
    console.error("Team activity notification failed", error);
  }
}

export async function logVisit(input: LogVisitInput) {
  const dataSource = await getDataSource();
  const now = new Date();

  const result = await dataSource.transaction(async (manager) => {
    const client = await manager.getRepository(Client).findOneOrFail({ where: { id: input.clientId }, relations: { campaign: true } });
    const savedVisit = await persistVisitForClient(manager, client, input, now);
    return { savedVisit, clientName: client.displayName };
  });

  await notifyWonDealIfNeeded(input.pipelineStageAfter, result.clientName, input.visitedByUserId);
  return result.savedVisit;
}

export async function logWalkInLeadAndVisit(
  input: Omit<LogVisitInput, "clientId"> & {
    displayName: string;
    phone: string;
    businessName?: string | null;
    leadSource?: LeadSource;
    projectId?: number | null;
    clinicType?: ClinicType | null;
    city?: string | null;
    subCity?: string | null;
    address?: string | null;
    landmark?: string | null;
  },
) {
  const dataSource = await getDataSource();
  const phoneNormalized = normalizePhone(input.phone);
  const existing = await dataSource.getRepository(Client).findOne({ where: { phoneNormalized } });
  if (existing) {
    throw new Error(`A lead with this phone already exists (${existing.code} · ${existing.displayName}). Select that lead to log the visit.`);
  }

  const code = await nextClientCode(dataSource);
  const now = new Date();
  const visitedAt = resolveCallTimestamp(input.visitedAt);

  const result = await dataSource.transaction(async (manager) => {
    const client = await manager.getRepository(Client).save(
      manager.getRepository(Client).create({
        code,
        displayName: input.displayName,
        phone: input.phone,
        businessName: input.businessName ?? null,
        leadSource: input.leadSource ?? LeadSource.FIELD_WALK_IN,
        campaignId: null,
        projectId: input.projectId ?? null,
        clinicType: input.clinicType ?? null,
        city: input.city ?? null,
        subCity: input.subCity ?? null,
        address: input.address ?? input.locationAddress ?? null,
        landmark: input.landmark ?? null,
        latitude: input.checkInLat ?? null,
        longitude: input.checkInLng ?? null,
        currentAssignedUserId: input.visitedByUserId,
        firstContactDate: visitedAt.toISOString().slice(0, 10),
        firstContactAt: visitedAt,
        pipelineStage: input.pipelineStageAfter,
      }),
    );

    await manager.getRepository(ClientAssignment).save(
      manager.getRepository(ClientAssignment).create({
        clientId: client.id,
        userId: input.visitedByUserId,
        assignedByUserId: input.visitedByUserId,
      }),
    );

    const savedVisit = await persistVisitForClient(manager, client, input, now);
    return { client, savedVisit };
  });

  await notifyNewLeads(1, `${result.client.displayName} was added from a field walk-in visit.`);
  await notifyWonDealIfNeeded(input.pipelineStageAfter, result.client.displayName, input.visitedByUserId);
  return result;
}

async function syncLatestClientStage(manager: EntityManager, clientId: number) {
  const latestCall = await manager
    .getRepository(Call)
    .createQueryBuilder("c")
    .where("c.clientId = :clientId", { clientId })
    .andWhere("c.deletedAt IS NULL")
    .orderBy("c.calledAt", "DESC")
    .addOrderBy("c.id", "DESC")
    .getOne();

  const latestVisit = await manager
    .getRepository(SalesVisit)
    .createQueryBuilder("v")
    .where("v.clientId = :clientId", { clientId })
    .andWhere("v.deletedAt IS NULL")
    .orderBy("v.visitedAt", "DESC")
    .addOrderBy("v.id", "DESC")
    .getOne();

  if (!latestCall && !latestVisit) return;

  let nextStage: PipelineStage;
  if (latestCall && latestVisit) {
    nextStage = latestVisit.visitedAt >= latestCall.calledAt ? latestVisit.pipelineStageAfter : latestCall.pipelineStageAfter;
  } else {
    nextStage = (latestVisit?.pipelineStageAfter ?? latestCall?.pipelineStageAfter)!;
  }

  await manager.getRepository(Client).update({ id: clientId }, { pipelineStage: nextStage });
}

export async function editVisit(input: {
  visitId: number;
  actorUserId: number;
  visitType: VisitType;
  outcome: VisitOutcome;
  outcomeNote: string;
  pipelineStageAfter: PipelineStage;
  dealValue: string | null;
  contactPersonMet?: string | null;
  decisionMakerMet?: boolean;
  competitorObserved?: string | null;
  materialsLeft?: string | null;
  durationMinutes?: number | null;
}) {
  const dataSource = await getDataSource();
  return dataSource.transaction(async (manager) => {
    const repo = manager.getRepository(SalesVisit);
    const visit = await repo.findOneByOrFail({ id: input.visitId });
    const before = {
      visitType: visit.visitType,
      outcome: visit.outcome,
      outcomeNote: visit.outcomeNote,
      pipelineStageAfter: visit.pipelineStageAfter,
      dealValue: visit.dealValue,
      contactPersonMet: visit.contactPersonMet,
      decisionMakerMet: visit.decisionMakerMet,
    };

    visit.visitType = input.visitType;
    visit.outcome = input.outcome;
    visit.outcomeNote = input.outcomeNote;
    visit.pipelineStageAfter = input.pipelineStageAfter;
    visit.dealValue = input.dealValue;
    if (input.contactPersonMet !== undefined) visit.contactPersonMet = input.contactPersonMet;
    if (input.decisionMakerMet !== undefined) visit.decisionMakerMet = input.decisionMakerMet;
    if (input.competitorObserved !== undefined) visit.competitorObserved = input.competitorObserved;
    if (input.materialsLeft !== undefined) visit.materialsLeft = input.materialsLeft;
    if (input.durationMinutes !== undefined) visit.durationMinutes = input.durationMinutes;
    visit.editedAt = new Date();
    visit.editedByUserId = input.actorUserId;
    await repo.save(visit);

    await syncLatestClientStage(manager, visit.clientId);

    await manager.getRepository(AuditLog).save(
      manager.getRepository(AuditLog).create({
        actorUserId: input.actorUserId,
        action: "visit.edit",
        resourceType: "SalesVisit",
        resourceId: visit.id,
        before,
        after: {
          visitType: visit.visitType,
          outcome: visit.outcome,
          outcomeNote: visit.outcomeNote,
          pipelineStageAfter: visit.pipelineStageAfter,
          dealValue: visit.dealValue,
          contactPersonMet: visit.contactPersonMet,
          decisionMakerMet: visit.decisionMakerMet,
        },
      }),
    );

    return visit;
  });
}

export async function softDeleteVisit(visitId: number, actorUserId: number) {
  const dataSource = await getDataSource();
  return dataSource.transaction(async (manager) => {
    const repo = manager.getRepository(SalesVisit);
    const visit = await repo.findOneByOrFail({ id: visitId });
    const before = { id: visit.id, clientId: visit.clientId, outcome: visit.outcome, pipelineStageAfter: visit.pipelineStageAfter };
    await repo.softRemove(visit);

    await syncLatestClientStage(manager, visit.clientId);

    await manager.getRepository(AuditLog).save(
      manager.getRepository(AuditLog).create({
        actorUserId,
        action: "visit.delete",
        resourceType: "SalesVisit",
        resourceId: visit.id,
        before,
        after: null,
      }),
    );
  });
}
