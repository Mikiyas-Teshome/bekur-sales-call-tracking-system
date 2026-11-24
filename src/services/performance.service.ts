import "server-only";
import { In } from "typeorm";
import { getDataSource } from "@/db/data-source";
import {
  answeredOutcomes,
  AuditLog,
  Call,
  CallOutcome,
  Client,
  CoachingNote,
  CommissionPlan,
  FollowUp,
  FollowUpCadence,
  FollowUpStatus,
  KpiTarget,
  KpiTargetTemplate,
  PipelineStage,
  TargetCadence,
  User,
  WorkspaceSettings,
} from "@/entities";
import { addDaysToYmd, computeDueAt, todayInWorkspace } from "@/lib/follow-up-time";
import { monthKey, monthKeyLabel, monthKeyRange } from "@/lib/report-periods";

export type PacingStatus = "Ahead of Pace" | "On Track" | "At Risk" | "Behind Pace" | "No Target";

export type ExtendedTargetValues = {
  calls: number;
  contacts: number;
  demos: number;
  proposals: number;
  dealsWon: number;
  revenue: number;
  followUpCompliance: number;
  speedToLeadMins: number;
};

export type MetricPacing = {
  key: string;
  label: string;
  kind: "count" | "currency" | "percent" | "minutes";
  actual: number;
  target: number;
  attainmentPct: number | null;
  pacingStatus: PacingStatus;
  dailyRunRateNeeded: number | null;
  projectedEnd: number | null;
};

export type PerformanceScorecard = {
  user: { id: number; code: string; name: string; role: string; initials: string };
  period: string;
  periodLabel: string;
  workingDaysElapsed: number;
  workingDaysTotal: number;
  workingDaysRemaining: number;
  elapsedPct: number;
  overallAttainmentPct: number | null;
  overallPacing: PacingStatus;
  metrics: MetricPacing[];
  commission: {
    planName: string;
    activeRatePct: number;
    revenueCommission: number;
    demoBonus: number;
    totalEstimated: number;
    nextTierPct: number | null;
    nextTierRatePct: number | null;
  };
  monthlyTrend: { period: string; label: string; revenue: number; dealsWon: number; calls: number }[];
  bottleneckHint: string;
  coachingNotes: {
    id: number;
    title: string;
    body: string;
    actionItem: string | null;
    authorName: string;
    createdAt: string;
    acknowledgedAt: string | null;
  }[];
};

function initialsOf(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function computeWorkingDays(period: string, workingDaysOfWeek: number[] = [1, 2, 3, 4, 5, 6]) {
  const [yearStr, monthStr] = period.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const today = todayInWorkspace();

  let total = 0;
  let elapsed = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(Date.UTC(year, month - 1, day));
    const dow = d.getUTCDay();
    if (!workingDaysOfWeek.includes(dow)) continue;
    total += 1;
    const ymd = `${yearStr}-${monthStr}-${String(day).padStart(2, "0")}`;
    if (ymd <= today) elapsed += 1;
  }
  const remaining = Math.max(0, total - elapsed);
  const elapsedPct = total > 0 ? Math.round((elapsed / total) * 100) : 100;
  return { total, elapsed, remaining, elapsedPct };
}

function pacingStatusFor(attainmentPct: number | null, elapsedPct: number): PacingStatus {
  if (attainmentPct === null) return "No Target";
  const diff = attainmentPct - elapsedPct;
  if (diff >= 5) return "Ahead of Pace";
  if (diff >= -5) return "On Track";
  if (diff >= -20) return "At Risk";
  return "Behind Pace";
}

function previousMonthKey(period: string, monthsBack = 1): string {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 - monthsBack, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function getExtendedActuals(userId: number, from: Date, to: Date) {
  const dataSource = await getDataSource();
  const demoStages = [PipelineStage.DEMO_SCHEDULED, PipelineStage.DEMO_COMPLETED];
  const proposalStages = [PipelineStage.PROPOSAL_SENT, PipelineStage.NEGOTIATION];
  const fromDate = from.toISOString().slice(0, 10);
  const toDate = to.toISOString().slice(0, 10);

  const [callRow, followUps, speedRow] = await Promise.all([
    dataSource
      .getRepository(Call)
      .createQueryBuilder("call")
      .select("COUNT(*)", "calls")
      .addSelect("COUNT(DISTINCT call.clientId) FILTER (WHERE call.outcome IN (:...answered))", "contacts")
      .addSelect("COUNT(DISTINCT call.clientId) FILTER (WHERE call.outcome = :demoOutcome OR call.pipelineStageAfter IN (:...demoStages))", "demos")
      .addSelect("COUNT(DISTINCT call.clientId) FILTER (WHERE call.pipelineStageAfter IN (:...proposalStages))", "proposals")
      .addSelect("COUNT(DISTINCT call.clientId) FILTER (WHERE call.pipelineStageAfter = :won)", "dealsWon")
      .addSelect("COALESCE(SUM(call.dealValue) FILTER (WHERE call.pipelineStageAfter = :won), 0)", "revenue")
      .where("call.deletedAt IS NULL")
      .andWhere("call.loggedByUserId = :userId", { userId })
      .andWhere("call.calledAt >= :from AND call.calledAt < :to", { from, to })
      .setParameters({ answered: answeredOutcomes, demoOutcome: CallOutcome.ANSWERED_REQUESTED_DEMO, demoStages, proposalStages, won: PipelineStage.CLOSED_WON })
      .getRawOne<{ calls: string; contacts: string; demos: string; proposals: string; dealsWon: string; revenue: string }>(),
    dataSource
      .getRepository(FollowUp)
      .createQueryBuilder("fu")
      .where("fu.deletedAt IS NULL")
      .andWhere("fu.assignedToUserId = :userId", { userId })
      .andWhere("fu.status != :cancelled", { cancelled: FollowUpStatus.CANCELLED })
      .andWhere("fu.dueDate >= :fromDate AND fu.dueDate <= :toDate", { fromDate, toDate })
      .getMany(),
    dataSource
      .getRepository(Client)
      .createQueryBuilder("client")
      .select("AVG(EXTRACT(EPOCH FROM (client.firstContactAt - client.createdAt)) / 60.0)", "avgMins")
      .where("client.deletedAt IS NULL")
      .andWhere("client.currentAssignedUserId = :userId", { userId })
      .andWhere("client.firstContactAt IS NOT NULL")
      .andWhere("client.createdAt >= :from AND client.createdAt < :to", { from, to })
      .getRawOne<{ avgMins: string | null }>(),
  ]);

  const onTime = followUps.filter((f) => f.status === FollowUpStatus.COMPLETED && f.completedAt && f.completedAt.getTime() <= f.dueAt.getTime()).length;
  const followUpCompliance = followUps.length > 0 ? Math.round((onTime / followUps.length) * 100) : 100;

  return {
    calls: Number(callRow?.calls ?? 0),
    contacts: Number(callRow?.contacts ?? 0),
    demos: Number(callRow?.demos ?? 0),
    proposals: Number(callRow?.proposals ?? 0),
    dealsWon: Number(callRow?.dealsWon ?? 0),
    revenue: Number(callRow?.revenue ?? 0),
    followUpCompliance,
    speedToLeadMins: speedRow?.avgMins ? Math.max(1, Math.round(Number(speedRow.avgMins))) : 0,
  };
}

export async function getPerformanceScorecard(input: { userId: number; period?: string }): Promise<PerformanceScorecard> {
  const dataSource = await getDataSource();
  const period = input.period && /^\d{4}-\d{2}$/.test(input.period) ? input.period : monthKey();
  const { from, to } = monthKeyRange(period);

  const [user, settings, target, plan, actuals, coachingRows] = await Promise.all([
    dataSource.getRepository(User).findOneOrFail({ where: { id: input.userId }, relations: { role: true } }),
    dataSource.getRepository(WorkspaceSettings).findOne({ where: {} }),
    dataSource.getRepository(KpiTarget).findOne({ where: { userId: input.userId, period, cadence: TargetCadence.MONTHLY } }),
    dataSource.getRepository(CommissionPlan).findOne({ where: { isDefault: true } }),
    getExtendedActuals(input.userId, from, to),
    dataSource
      .getRepository(CoachingNote)
      .createQueryBuilder("note")
      .leftJoinAndSelect("note.authorUser", "author")
      .where("note.repUserId = :userId", { userId: input.userId })
      .orderBy("note.createdAt", "DESC")
      .limit(12)
      .getMany(),
  ]);

  const working = computeWorkingDays(period, settings?.workingDays ?? [1, 2, 3, 4, 5, 6]);

  const buildMetric = (
    key: string,
    label: string,
    kind: MetricPacing["kind"],
    actual: number,
    targetVal: number,
    lowerIsBetter = false,
  ): MetricPacing => {
    let attainmentPct: number | null = null;
    if (targetVal > 0) {
      attainmentPct = lowerIsBetter
        ? actual <= 0
          ? 100
          : Math.min(150, Math.round((targetVal / actual) * 100))
        : Math.round((actual / targetVal) * 100);
    }
    const dailyRunRateNeeded =
      kind === "count" || kind === "currency"
        ? targetVal > actual && working.remaining > 0
          ? Math.ceil((targetVal - actual) / working.remaining)
          : 0
        : null;
    const projectedEnd =
      (kind === "count" || kind === "currency") && working.elapsed > 0
        ? Math.round((actual / working.elapsed) * working.total)
        : null;

    return {
      key,
      label,
      kind,
      actual,
      target: targetVal,
      attainmentPct,
      pacingStatus: kind === "percent" || kind === "minutes" ? (attainmentPct !== null && attainmentPct >= 100 ? "Ahead of Pace" : attainmentPct !== null && attainmentPct >= 85 ? "On Track" : attainmentPct !== null ? "At Risk" : "No Target") : pacingStatusFor(attainmentPct, working.elapsedPct),
      dailyRunRateNeeded,
      projectedEnd,
    };
  };

  const metrics: MetricPacing[] = [
    buildMetric("calls", "Calls made", "count", actuals.calls, target?.callsTarget ?? 0),
    buildMetric("contacts", "Leads reached", "count", actuals.contacts, target?.contactsTarget ?? 0),
    buildMetric("demos", "Demos booked", "count", actuals.demos, target?.demosTarget ?? 0),
    buildMetric("proposals", "Proposals sent", "count", actuals.proposals, target?.proposalsTarget ?? 0),
    buildMetric("dealsWon", "Deals won", "count", actuals.dealsWon, target?.dealsWonTarget ?? 0),
    buildMetric("revenue", "Revenue won", "currency", actuals.revenue, Number(target?.revenueTarget ?? 0)),
    buildMetric("followUpCompliance", "Follow-up compliance", "percent", actuals.followUpCompliance, target?.followUpComplianceTarget ?? 85),
    buildMetric("speedToLeadMins", "Speed-to-lead (min)", "minutes", actuals.speedToLeadMins, target?.speedToLeadTargetMins ?? 30, true),
  ];

  const primaryAttainments = metrics
    .slice(0, 6)
    .map((m) => m.attainmentPct)
    .filter((v): v is number => v !== null);
  const overallAttainmentPct = primaryAttainments.length ? Math.round(primaryAttainments.reduce((s, v) => s + v, 0) / primaryAttainments.length) : null;
  const overallPacing = pacingStatusFor(overallAttainmentPct, working.elapsedPct);

  // Commission calculation
  const tiers = [...(plan?.tiers ?? [{ minAttainmentPct: 0, ratePct: 5 }])].sort((a, b) => a.minAttainmentPct - b.minAttainmentPct);
  const revenueAttainment = metrics.find((m) => m.key === "revenue")?.attainmentPct ?? 0;
  let activeRatePct = tiers[0]?.ratePct ?? 5;
  let nextTier: { minAttainmentPct: number; ratePct: number } | null = null;
  for (const tier of tiers) {
    if (revenueAttainment >= tier.minAttainmentPct) {
      activeRatePct = tier.ratePct;
    } else if (!nextTier) {
      nextTier = tier;
    }
  }
  const revenueCommission = Math.round((actuals.revenue * activeRatePct) / 100);
  const demoBonus = Math.round(actuals.demos * Number(plan?.perDemoBonus ?? 0));

  // 6-month trend
  const trendPeriods = Array.from({ length: 6 }, (_, i) => previousMonthKey(period, 5 - i));
  const monthlyTrend = await Promise.all(
    trendPeriods.map(async (p) => {
      const range = monthKeyRange(p);
      const row = await dataSource
        .getRepository(Call)
        .createQueryBuilder("call")
        .select("COUNT(*)", "calls")
        .addSelect("COUNT(DISTINCT call.clientId) FILTER (WHERE call.pipelineStageAfter = :won)", "won")
        .addSelect("COALESCE(SUM(call.dealValue) FILTER (WHERE call.pipelineStageAfter = :won), 0)", "revenue")
        .where("call.deletedAt IS NULL")
        .andWhere("call.loggedByUserId = :userId", { userId: input.userId })
        .andWhere("call.calledAt >= :from AND call.calledAt < :to", range)
        .setParameter("won", PipelineStage.CLOSED_WON)
        .getRawOne<{ calls: string; won: string; revenue: string }>();
      return {
        period: p,
        label: monthKeyLabel(p).split(" ")[0],
        calls: Number(row?.calls ?? 0),
        dealsWon: Number(row?.won ?? 0),
        revenue: Number(row?.revenue ?? 0),
      };
    }),
  );

  let bottleneckHint = "Momentum looks balanced across calling, follow-ups, and closing.";
  if (actuals.calls > 20 && actuals.contacts / Math.max(actuals.calls, 1) < 0.25) {
    bottleneckHint = "High dial volume with lower reach rate — try shifting outbound calls to peak answer hours (10 AM–12 PM & 2 PM–4 PM).";
  } else if (actuals.followUpCompliance < 75) {
    bottleneckHint = "Follow-up compliance is below 75% — use Focus Session mode each morning to clear overdue callbacks first.";
  } else if (actuals.demos >= 3 && actuals.dealsWon === 0) {
    bottleneckHint = "Strong demo activity without closes yet — apply the Post-Demo Closing Cadence and review objection playbooks.";
  }

  return {
    user: { id: user.id, code: user.code, name: user.fullName, role: user.role.name, initials: initialsOf(user.fullName) },
    period,
    periodLabel: monthKeyLabel(period),
    workingDaysElapsed: working.elapsed,
    workingDaysTotal: working.total,
    workingDaysRemaining: working.remaining,
    elapsedPct: working.elapsedPct,
    overallAttainmentPct,
    overallPacing,
    metrics,
    commission: {
      planName: plan?.name ?? "Standard Plan",
      activeRatePct,
      revenueCommission,
      demoBonus,
      totalEstimated: revenueCommission + demoBonus,
      nextTierPct: nextTier?.minAttainmentPct ?? null,
      nextTierRatePct: nextTier?.ratePct ?? null,
    },
    monthlyTrend,
    bottleneckHint,
    coachingNotes: coachingRows.map((note) => ({
      id: note.id,
      title: note.title,
      body: note.body,
      actionItem: note.actionItem,
      authorName: note.authorUser.fullName,
      createdAt: note.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
      acknowledgedAt: note.acknowledgedAt ? note.acknowledgedAt.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : null,
    })),
  };
}

export async function getTeamTargetsMatrix(period = monthKey()) {
  const dataSource = await getDataSource();
  const [users, targets, templates, commissionPlan] = await Promise.all([
    dataSource.getRepository(User).find({ where: { active: true }, relations: { role: true }, order: { fullName: "ASC" } }),
    dataSource.getRepository(KpiTarget).find({ where: { period, cadence: TargetCadence.MONTHLY } }),
    dataSource.getRepository(KpiTargetTemplate).find({ order: { name: "ASC" } }),
    dataSource.getRepository(CommissionPlan).findOne({ where: { isDefault: true } }),
  ]);

  const targetByUser = new Map(targets.map((t) => [t.userId, t]));

  return {
    period,
    periodLabel: monthKeyLabel(period),
    rows: users.map((u) => {
      const t = targetByUser.get(u.id);
      return {
        userId: u.id,
        userCode: u.code,
        name: u.fullName,
        role: u.role.name,
        calls: t?.callsTarget ?? 0,
        contacts: t?.contactsTarget ?? 0,
        demos: t?.demosTarget ?? 0,
        proposals: t?.proposalsTarget ?? 0,
        dealsWon: t?.dealsWonTarget ?? 0,
        revenue: Number(t?.revenueTarget ?? 0),
        followUpCompliance: t?.followUpComplianceTarget ?? 85,
        speedToLeadMins: t?.speedToLeadTargetMins ?? 30,
      };
    }),
    templates: templates.map((tpl) => ({
      id: tpl.id,
      name: tpl.name,
      roleCode: tpl.roleCode,
      calls: tpl.callsTarget,
      contacts: tpl.contactsTarget,
      demos: tpl.demosTarget,
      proposals: tpl.proposalsTarget,
      dealsWon: tpl.dealsWonTarget,
      revenue: Number(tpl.revenueTarget),
      followUpCompliance: tpl.followUpComplianceTarget,
      speedToLeadMins: tpl.speedToLeadTargetMins,
    })),
    commissionPlan: commissionPlan
      ? {
          id: commissionPlan.id,
          name: commissionPlan.name,
          perDemoBonus: Number(commissionPlan.perDemoBonus),
          tiers: commissionPlan.tiers,
        }
      : null,
  };
}

export async function saveExtendedKpiTarget(input: {
  userId: number;
  period: string;
  cadence?: TargetCadence;
  values: ExtendedTargetValues;
  setByUserId: number;
}) {
  const dataSource = await getDataSource();
  const repo = dataSource.getRepository(KpiTarget);
  const cadence = input.cadence ?? TargetCadence.MONTHLY;
  const existing = await repo.findOne({ where: { userId: input.userId, period: input.period, cadence } });
  const target = existing ?? repo.create({ userId: input.userId, period: input.period, cadence });

  target.callsTarget = Math.round(input.values.calls);
  target.contactsTarget = Math.round(input.values.contacts);
  target.demosTarget = Math.round(input.values.demos);
  target.proposalsTarget = Math.round(input.values.proposals);
  target.dealsWonTarget = Math.round(input.values.dealsWon);
  target.revenueTarget = input.values.revenue.toFixed(2);
  target.followUpComplianceTarget = Math.round(input.values.followUpCompliance);
  target.speedToLeadTargetMins = Math.round(input.values.speedToLeadMins);
  target.setByUserId = input.setByUserId;

  const saved = await repo.save(target);
  await dataSource.getRepository(AuditLog).save(
    dataSource.getRepository(AuditLog).create({
      actorUserId: input.setByUserId,
      action: "kpi_target.save",
      resourceType: "KpiTarget",
      resourceId: saved.id,
      before: null,
      after: { userId: input.userId, period: input.period, ...input.values },
    }),
  );
  return saved;
}

export async function applyTargetTemplateToUsers(input: { templateId: number; userIds: number[]; period: string; actorUserId: number }) {
  const dataSource = await getDataSource();
  const template = await dataSource.getRepository(KpiTargetTemplate).findOneByOrFail({ id: input.templateId });
  for (const userId of input.userIds) {
    await saveExtendedKpiTarget({
      userId,
      period: input.period,
      setByUserId: input.actorUserId,
      values: {
        calls: template.callsTarget,
        contacts: template.contactsTarget,
        demos: template.demosTarget,
        proposals: template.proposalsTarget,
        dealsWon: template.dealsWonTarget,
        revenue: Number(template.revenueTarget),
        followUpCompliance: template.followUpComplianceTarget,
        speedToLeadMins: template.speedToLeadTargetMins,
      },
    });
  }
  return input.userIds.length;
}

export async function clonePreviousPeriodTargets(input: { targetPeriod: string; growthMultiplierPct?: number; actorUserId: number }) {
  const dataSource = await getDataSource();
  const prevPeriod = previousMonthKey(input.targetPeriod, 1);
  const multiplier = 1 + (input.growthMultiplierPct ?? 0) / 100;
  const previous = await dataSource.getRepository(KpiTarget).find({ where: { period: prevPeriod, cadence: TargetCadence.MONTHLY } });
  for (const row of previous) {
    await saveExtendedKpiTarget({
      userId: row.userId,
      period: input.targetPeriod,
      setByUserId: input.actorUserId,
      values: {
        calls: Math.round(row.callsTarget * multiplier),
        contacts: Math.round(row.contactsTarget * multiplier),
        demos: Math.round(row.demosTarget * multiplier),
        proposals: Math.round(row.proposalsTarget * multiplier),
        dealsWon: Math.round(row.dealsWonTarget * multiplier),
        revenue: Math.round(Number(row.revenueTarget) * multiplier),
        followUpCompliance: row.followUpComplianceTarget,
        speedToLeadMins: row.speedToLeadTargetMins,
      },
    });
  }
  return previous.length;
}

export async function createCoachingNote(input: { repUserId: number; authorUserId: number; period: string; title: string; body: string; actionItem?: string | null }) {
  const dataSource = await getDataSource();
  return dataSource.getRepository(CoachingNote).save(
    dataSource.getRepository(CoachingNote).create({
      repUserId: input.repUserId,
      authorUserId: input.authorUserId,
      period: input.period,
      title: input.title,
      body: input.body,
      actionItem: input.actionItem?.trim() || null,
    }),
  );
}

export async function acknowledgeCoachingNote(noteId: number, repUserId: number) {
  const dataSource = await getDataSource();
  const repo = dataSource.getRepository(CoachingNote);
  const note = await repo.findOneBy({ id: noteId, repUserId });
  if (!note) throw new Error("Coaching note not found.");
  note.acknowledgedAt = new Date();
  return repo.save(note);
}

export async function listFollowUpCadences() {
  const dataSource = await getDataSource();
  return dataSource.getRepository(FollowUpCadence).find({ where: { active: true }, order: { name: "ASC" } });
}

export async function applyCadenceToClient(input: { cadenceId: number; clientId: number; assignedToUserId: number; createdByUserId: number }) {
  const dataSource = await getDataSource();
  const cadence = await dataSource.getRepository(FollowUpCadence).findOneByOrFail({ id: input.cadenceId });
  const today = todayInWorkspace();
  const repo = dataSource.getRepository(FollowUp);

  const created: FollowUp[] = [];
  for (const step of cadence.steps) {
    const dueDate = addDaysToYmd(today, step.dayOffset);
    const saved = await repo.save(
      repo.create({
        clientId: input.clientId,
        assignedToUserId: input.assignedToUserId,
        createdByUserId: input.createdByUserId,
        type: step.type,
        priority: step.priority,
        status: FollowUpStatus.PENDING,
        dueDate,
        dueTime: null,
        dueAt: computeDueAt(dueDate, null),
        originalDueDate: dueDate,
        note: `[${cadence.name}] ${step.note}`,
      }),
    );
    created.push(saved);
  }
  return created.length;
}

export async function saveCommissionPlan(input: {
  name: string;
  perDemoBonus: number;
  tiers: { minAttainmentPct: number; ratePct: number }[];
  actorUserId: number;
}) {
  const dataSource = await getDataSource();
  const repo = dataSource.getRepository(CommissionPlan);
  let plan = await repo.findOne({ where: { isDefault: true } });
  if (!plan) plan = repo.create({ isDefault: true, name: input.name });
  plan.name = input.name.trim();
  plan.perDemoBonus = input.perDemoBonus.toFixed(2);
  plan.tiers = [...input.tiers].sort((a, b) => a.minAttainmentPct - b.minAttainmentPct);
  const saved = await repo.save(plan);
  await dataSource.getRepository(AuditLog).save(
    dataSource.getRepository(AuditLog).create({
      actorUserId: input.actorUserId,
      action: "commission_plan.save",
      resourceType: "CommissionPlan",
      resourceId: saved.id,
      before: null,
      after: { name: saved.name, perDemoBonus: saved.perDemoBonus, tiers: saved.tiers },
    }),
  );
  return saved;
}

export async function findAtRiskRepsForPacingAlert() {
  const dataSource = await getDataSource();
  const period = monthKey();
  const users = await dataSource.getRepository(User).find({ where: { active: true } });
  const userIds = users.map((u) => u.id);
  if (!userIds.length) return [];

  const targets = await dataSource.getRepository(KpiTarget).find({ where: { userId: In(userIds), period, cadence: TargetCadence.MONTHLY } });
  const atRisk: { userId: number; attainmentPct: number; elapsedPct: number }[] = [];
  for (const target of targets) {
    const scorecard = await getPerformanceScorecard({ userId: target.userId, period });
    if (scorecard.overallPacing === "At Risk" || scorecard.overallPacing === "Behind Pace") {
      atRisk.push({ userId: target.userId, attainmentPct: scorecard.overallAttainmentPct ?? 0, elapsedPct: scorecard.elapsedPct });
    }
  }
  return atRisk;
}

