import "server-only";
import { getDataSource } from "@/db/data-source";
import { answeredOutcomes, Call, CallOutcome, decisionMakerMetOutcomes, KpiTarget, PipelineStage, SalesVisit, VisitOutcome, VisitType } from "@/entities";
import { emptyKpiValues, type KpiValues } from "@/lib/kpi-metrics";

const demoStages = [PipelineStage.DEMO_SCHEDULED, PipelineStage.DEMO_COMPLETED];

export async function getKpiActuals(userIds: number[], from: Date, to: Date): Promise<Map<number, KpiValues>> {
  const result = new Map<number, KpiValues>();
  if (!userIds.length) return result;

  const dataSource = await getDataSource();
  const [callRows, visitRows] = await Promise.all([
    dataSource
      .getRepository(Call)
      .createQueryBuilder("call")
      .select("call.loggedByUserId", "userId")
      .addSelect("COUNT(*)", "calls")
      .addSelect("COUNT(DISTINCT call.clientId) FILTER (WHERE call.outcome IN (:...answered))", "contacts")
      .addSelect("COUNT(DISTINCT call.clientId) FILTER (WHERE call.outcome = :demoOutcome OR call.pipelineStageAfter IN (:...demoStages))", "demos")
      .addSelect("COUNT(DISTINCT call.clientId) FILTER (WHERE call.pipelineStageAfter = :won)", "dealsWon")
      .addSelect("COALESCE(SUM(call.dealValue) FILTER (WHERE call.pipelineStageAfter = :won), 0)", "revenue")
      .where("call.deletedAt IS NULL")
      .andWhere("call.loggedByUserId IN (:...userIds)", { userIds })
      .andWhere("call.calledAt >= :from AND call.calledAt < :to", { from, to })
      .setParameters({ answered: answeredOutcomes, demoOutcome: CallOutcome.ANSWERED_REQUESTED_DEMO, demoStages, won: PipelineStage.CLOSED_WON })
      .groupBy("call.loggedByUserId")
      .getRawMany<{ userId: number; calls: string; contacts: string; demos: string; dealsWon: string; revenue: string }>(),
    dataSource
      .getRepository(SalesVisit)
      .createQueryBuilder("visit")
      .select("visit.visitedByUserId", "userId")
      .addSelect("COUNT(*)", "visits")
      .addSelect("COUNT(DISTINCT visit.clientId) FILTER (WHERE visit.decisionMakerMet = true OR visit.outcome IN (:...dmOutcomes))", "contacts")
      .addSelect("COUNT(DISTINCT visit.clientId) FILTER (WHERE visit.visitType = :visitDemoType OR visit.outcome = :visitDemoOutcome OR visit.pipelineStageAfter IN (:...demoStages))", "demos")
      .addSelect("COUNT(DISTINCT visit.clientId) FILTER (WHERE visit.pipelineStageAfter = :won)", "dealsWon")
      .addSelect("COALESCE(SUM(visit.dealValue) FILTER (WHERE visit.pipelineStageAfter = :won), 0)", "revenue")
      .where("visit.deletedAt IS NULL")
      .andWhere("visit.visitedByUserId IN (:...userIds)", { userIds })
      .andWhere("visit.visitedAt >= :from AND visit.visitedAt < :to", { from, to })
      .setParameters({
        dmOutcomes: decisionMakerMetOutcomes,
        visitDemoType: VisitType.ON_SITE_DEMO,
        visitDemoOutcome: VisitOutcome.MET_DEMO_GIVEN,
        demoStages,
        won: PipelineStage.CLOSED_WON,
      })
      .groupBy("visit.visitedByUserId")
      .getRawMany<{ userId: number; visits: string; contacts: string; demos: string; dealsWon: string; revenue: string }>(),
  ]);

  for (const userId of userIds) result.set(userId, emptyKpiValues());
  for (const row of callRows) {
    const entry = result.get(Number(row.userId))!;
    entry.calls += Number(row.calls);
    entry.contacts += Number(row.contacts);
    entry.demos += Number(row.demos);
    entry.dealsWon += Number(row.dealsWon);
    entry.revenue += Number(row.revenue);
  }
  for (const row of visitRows) {
    const entry = result.get(Number(row.userId))!;
    entry.visits += Number(row.visits);
    entry.contacts += Number(row.contacts);
    entry.demos += Number(row.demos);
    entry.dealsWon += Number(row.dealsWon);
    entry.revenue += Number(row.revenue);
  }
  return result;
}

export function targetToValues(target: KpiTarget | null | undefined): KpiValues {
  if (!target) return emptyKpiValues();
  return { calls: target.callsTarget, visits: target.visitsTarget ?? 0, contacts: target.contactsTarget, demos: target.demosTarget, dealsWon: target.dealsWonTarget, revenue: Number(target.revenueTarget) };
}

export async function getKpiTargets(userIds: number[], period: string): Promise<Map<number, KpiValues>> {
  const result = new Map<number, KpiValues>();
  if (!userIds.length) return result;

  const dataSource = await getDataSource();
  const targets = await dataSource.getRepository(KpiTarget).find({ where: userIds.map((userId) => ({ userId, period })) });
  for (const target of targets) result.set(target.userId, targetToValues(target));
  return result;
}

export async function getKpiTargetForUser(userId: number, period: string) {
  const dataSource = await getDataSource();
  const target = await dataSource.getRepository(KpiTarget).findOne({ where: { userId, period } });
  return { values: targetToValues(target), exists: Boolean(target) };
}

export async function saveKpiTarget(input: { userId: number; period: string; values: KpiValues; setByUserId: number }) {
  const dataSource = await getDataSource();
  const repo = dataSource.getRepository(KpiTarget);
  const existing = await repo.findOne({ where: { userId: input.userId, period: input.period } });
  const target = existing ?? repo.create({ userId: input.userId, period: input.period });

  target.callsTarget = Math.round(input.values.calls);
  target.visitsTarget = Math.round(input.values.visits);
  target.contactsTarget = Math.round(input.values.contacts);
  target.demosTarget = Math.round(input.values.demos);
  target.dealsWonTarget = Math.round(input.values.dealsWon);
  target.revenueTarget = input.values.revenue.toFixed(2);
  target.setByUserId = input.setByUserId;
  return repo.save(target);
}
