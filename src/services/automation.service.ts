import "server-only";
import { getDataSource } from "@/db/data-source";
import {
  Campaign,
  Client,
  closedPipelineStages,
  FollowUp,
  FollowUpPriority,
  FollowUpStatus,
  FollowUpType,
  PipelineStage,
  RoutingRule,
  RoutingStrategy,
  WorkspaceSettings,
} from "@/entities";
import { computeDueAt, todayInWorkspace } from "@/lib/follow-up-time";

export async function routeNewLead(input: { campaignId: number; projectId?: number | null }): Promise<{ assignedUserId: number | null; autoCreateFirstFollowUp: boolean }> {
  const dataSource = await getDataSource();
  const ruleRepo = dataSource.getRepository(RoutingRule);

  const rules = await ruleRepo.find({ where: { active: true }, order: { id: "ASC" } });
  const rule =
    rules.find((r) => r.campaignId === input.campaignId) ??
    rules.find((r) => input.projectId && r.projectId === input.projectId && r.campaignId === null) ??
    rules.find((r) => r.projectId === null && r.campaignId === null);

  if (!rule || !rule.assigneeUserIds.length) {
    return { assignedUserId: null, autoCreateFirstFollowUp: false };
  }

  let selectedUserId: number;
  if (rule.strategy === RoutingStrategy.CAPACITY) {
    const counts = await dataSource
      .getRepository(Client)
      .createQueryBuilder("client")
      .select("client.currentAssignedUserId", "userId")
      .addSelect("COUNT(*)", "count")
      .where("client.deletedAt IS NULL")
      .andWhere("client.pipelineStage NOT IN (:...closed)", { closed: closedPipelineStages })
      .andWhere("client.currentAssignedUserId IN (:...ids)", { ids: rule.assigneeUserIds })
      .groupBy("client.currentAssignedUserId")
      .getRawMany<{ userId: number; count: string }>();

    const countMap = new Map(counts.map((c) => [Number(c.userId), Number(c.count)]));
    selectedUserId = [...rule.assigneeUserIds].sort((a, b) => (countMap.get(a) ?? 0) - (countMap.get(b) ?? 0))[0];
  } else {
    const nextIdx = rule.lastAssignedIndex % rule.assigneeUserIds.length;
    selectedUserId = rule.assigneeUserIds[nextIdx];
    rule.lastAssignedIndex = (nextIdx + 1) % rule.assigneeUserIds.length;
    await ruleRepo.save(rule);
  }

  return { assignedUserId: selectedUserId, autoCreateFirstFollowUp: rule.autoCreateFirstFollowUp };
}

export async function createFirstContactFollowUp(clientId: number, assignedUserId: number) {
  const dataSource = await getDataSource();
  const today = todayInWorkspace();
  return dataSource.getRepository(FollowUp).save(
    dataSource.getRepository(FollowUp).create({
      clientId,
      assignedToUserId: assignedUserId,
      createdByUserId: assignedUserId,
      type: FollowUpType.CALL,
      priority: FollowUpPriority.HIGH,
      status: FollowUpStatus.PENDING,
      dueDate: today,
      dueTime: null,
      dueAt: computeDueAt(today, null),
      originalDueDate: today,
      note: "Speed-to-lead first contact call",
    }),
  );
}

export async function getKanbanPipelineData() {
  const dataSource = await getDataSource();
  const [clients, settings] = await Promise.all([
    dataSource
      .getRepository(Client)
      .createQueryBuilder("client")
      .leftJoinAndSelect("client.campaign", "campaign")
      .leftJoinAndSelect("client.currentAssignedUser", "assignee")
      .where("client.deletedAt IS NULL")
      .andWhere("client.pipelineStage NOT IN (:...closed)", { closed: closedPipelineStages })
      .orderBy("client.updatedAt", "DESC")
      .limit(250)
      .getMany(),
    dataSource.getRepository(WorkspaceSettings).findOne({ where: {} }),
  ]);

  const probabilities: Record<string, number> = settings?.stageProbabilities ?? {
    [PipelineStage.NEW_LEAD]: 10,
    [PipelineStage.CONTACTED]: 15,
    [PipelineStage.QUALIFIED]: 25,
    [PipelineStage.DEMO_SCHEDULED]: 40,
    [PipelineStage.DEMO_COMPLETED]: 55,
    [PipelineStage.PROPOSAL_SENT]: 70,
    [PipelineStage.NEGOTIATION]: 85,
  };

  const columnsOrder: PipelineStage[] = [
    PipelineStage.NEW_LEAD,
    PipelineStage.CONTACTED,
    PipelineStage.QUALIFIED,
    PipelineStage.DEMO_SCHEDULED,
    PipelineStage.DEMO_COMPLETED,
    PipelineStage.PROPOSAL_SENT,
    PipelineStage.NEGOTIATION,
  ];

  let totalPipeline = 0;
  let weightedPipeline = 0;

  const columns = columnsOrder.map((stage) => {
    const items = clients.filter((c) => c.pipelineStage === stage);
    const prob = probabilities[stage] ?? 15;
    const columnValue = items.reduce((sum, c) => sum + Number(c.expectedDealValue ?? 0), 0);
    totalPipeline += columnValue;
    weightedPipeline += Math.round((columnValue * prob) / 100);

    return {
      stage,
      probability: prob,
      totalValue: columnValue,
      leads: items.map((c) => ({
        code: c.code,
        name: c.displayName,
        business: c.businessName ?? "—",
        phone: c.phone,
        priority: c.priority,
        assignee: c.currentAssignedUser?.fullName ?? "Unassigned",
        campaign: c.campaign?.name ?? "—",
        expectedDealValue: Number(c.expectedDealValue ?? 0),
      })),
    };
  });

  return {
    currency: settings?.currency ?? "ETB",
    totalPipeline,
    weightedPipeline,
    openCount: clients.length,
    columns,
  };
}

export async function listRoutingRules() {
  const dataSource = await getDataSource();
  return dataSource.getRepository(RoutingRule).find({ relations: { project: true, campaign: true }, order: { id: "DESC" } });
}

export async function resolveCampaignByCode(code: string) {
  const dataSource = await getDataSource();
  return dataSource.getRepository(Campaign).findOne({ where: { code } });
}

