"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Award, Check, Copy, Sparkles, Target, TrendingUp } from "lucide-react";
import { Surface, SurfaceHeader, SurfaceTitle } from "@/components/shared/surface";
import { FilterMenu } from "@/components/shared/filter-menu";
import { Textarea } from "@/components/ui/textarea";
import { chipClass, primaryPillClass, softPillClass, toneChipClasses } from "@/components/shared/pill";
import { useRolePreview } from "@/components/shared/role-preview";
import { hasPermission } from "@/lib/permissions";
import { useSearchParamsUpdater } from "@/lib/use-search-params-updater";
import { cn } from "@/lib/utils";
import type { PacingStatus, PerformanceScorecard } from "@/services/performance.service";
import {
  acknowledgeCoachingNoteAction,
  applyTargetTemplateAction,
  cloneTargetsAction,
  createCoachingNoteAction,
  saveCommissionPlanAction,
  saveExtendedTargetAction,
} from "@/actions/performance";
import { TargetCadence } from "@/entities/enums";

type MatrixData = {
  period: string;
  periodLabel: string;
  rows: {
    userId: number;
    userCode: string;
    name: string;
    role: string;
    calls: number;
    contacts: number;
    demos: number;
    proposals: number;
    dealsWon: number;
    revenue: number;
    followUpCompliance: number;
    speedToLeadMins: number;
  }[];
  templates: { id: number; name: string; roleCode: string | null }[];
  commissionPlan?: { id: number; name: string; perDemoBonus: number; tiers: { minAttainmentPct: number; ratePct: number }[] } | null;
};

function pacingTone(status: PacingStatus) {
  switch (status) {
    case "Ahead of Pace":
      return toneChipClasses.success;
    case "On Track":
      return toneChipClasses.primary;
    case "At Risk":
      return toneChipClasses.warning;
    case "Behind Pace":
      return toneChipClasses.destructive;
    default:
      return toneChipClasses.muted;
  }
}

function formatVal(kind: string, val: number, currency: string) {
  if (kind === "currency") return `${val.toLocaleString()} ${currency}`;
  if (kind === "percent") return `${val}%`;
  if (kind === "minutes") return `${val}m`;
  return val.toLocaleString();
}

export function PerformanceWorkspace({
  scorecard,
  matrix,
  currency,
  people,
  periodOptions,
}: {
  scorecard: PerformanceScorecard;
  matrix: MatrixData | null;
  currency: string;
  people: { code: string; name: string }[];
  periodOptions: string[];
}) {
  const { effectivePermissions } = useRolePreview();
  const canViewTeam = hasPermission(effectivePermissions, "performance:view_team");
  const canManageTargets = hasPermission(effectivePermissions, "kpi:manage_targets");
  const canCoach = hasPermission(effectivePermissions, "coaching:manage");
  const canManageCommissions = hasPermission(effectivePermissions, "commissions:manage");

  const [tab, setTab] = useState<"scorecard" | "targets" | "commission">("scorecard");
  const [cadence, setCadence] = useState<TargetCadence>(TargetCadence.MONTHLY);
  const [planName, setPlanName] = useState(matrix?.commissionPlan?.name ?? "Standard Clinic SaaS Plan");
  const [perDemoBonus, setPerDemoBonus] = useState(matrix?.commissionPlan?.perDemoBonus ?? 500);
  const [tiers, setTiers] = useState(
    matrix?.commissionPlan?.tiers ?? [
      { minAttainmentPct: 0, ratePct: 5 },
      { minAttainmentPct: 100, ratePct: 8 },
      { minAttainmentPct: 125, ratePct: 10 },
    ],
  );
  const [coachTitle, setCoachTitle] = useState("");
  const [coachBody, setCoachBody] = useState("");
  const [coachAction, setCoachAction] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const updateParams = useSearchParamsUpdater();
  const router = useRouter();

  const [draftRows, setDraftRows] = useState(matrix?.rows ?? []);

  const maxTrendRev = Math.max(...scorecard.monthlyTrend.map((m) => m.revenue), 1);

  const submitCoaching = () => {
    setMessage(null);
    startTransition(async () => {
      const res = await createCoachingNoteAction({
        repUserId: scorecard.user.id,
        period: scorecard.period,
        title: coachTitle,
        body: coachBody,
        actionItem: coachAction || null,
      });
      if (!res.ok) {
        setMessage(res.error);
        return;
      }
      setCoachTitle("");
      setCoachBody("");
      setCoachAction("");
      router.refresh();
    });
  };

  const saveRow = (row: (typeof draftRows)[number]) => {
    setMessage(null);
    startTransition(async () => {
      const res = await saveExtendedTargetAction({
        userId: row.userId,
        period: scorecard.period,
        cadence,
        calls: Number(row.calls),
        contacts: Number(row.contacts),
        demos: Number(row.demos),
        proposals: Number(row.proposals),
        dealsWon: Number(row.dealsWon),
        revenue: Number(row.revenue),
        followUpCompliance: Number(row.followUpCompliance),
        speedToLeadMins: Number(row.speedToLeadMins),
      });
      setMessage(res.ok ? `Saved targets for ${row.name}.` : res.error);
      router.refresh();
    });
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-full bg-muted p-1">
          <button
            type="button"
            onClick={() => setTab("scorecard")}
            className={cn("h-9 rounded-full px-4 text-xs font-semibold transition-colors", tab === "scorecard" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
          >
            Rep Scorecard
          </button>
          {canManageTargets && matrix ? (
            <button
              type="button"
              onClick={() => setTab("targets")}
              className={cn("h-9 rounded-full px-4 text-xs font-semibold transition-colors", tab === "targets" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
            >
              Target Matrix
            </button>
          ) : null}
          {canManageCommissions ? (
            <button
              type="button"
              onClick={() => setTab("commission")}
              className={cn("h-9 rounded-full px-4 text-xs font-semibold transition-colors", tab === "commission" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
            >
              Commission Plan
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterMenu
            label="Period"
            value={scorecard.period}
            options={periodOptions}
            onChange={(value) => updateParams({ period: value })}
          />
          {canViewTeam && people.length > 0 ? (
            <FilterMenu
              label="Rep"
              value={scorecard.user.name}
              options={people.map((p) => p.name)}
              onChange={(value) => {
                const match = people.find((p) => p.name === value);
                if (match) updateParams({ rep: match.code });
              }}
            />
          ) : null}
        </div>
      </div>

      {tab === "scorecard" ? (
        <>
          <Surface tone="primary">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-white/75">
                  {scorecard.user.name} · {scorecard.user.role} · {scorecard.periodLabel}
                </p>
                <div className="mt-2 flex flex-wrap items-baseline gap-3">
                  <span className="text-[40px] leading-none font-bold tracking-tight">
                    {scorecard.overallAttainmentPct === null ? "—" : `${scorecard.overallAttainmentPct}%`}
                  </span>
                  <span className="inline-flex h-7 items-center rounded-full bg-white/20 px-3 text-xs font-bold text-white">
                    {scorecard.overallPacing}
                  </span>
                </div>
                <p className="mt-2 text-sm text-white/80">
                  Day {scorecard.workingDaysElapsed} of {scorecard.workingDaysTotal} working days ({scorecard.elapsedPct}% elapsed · {scorecard.workingDaysRemaining} days left)
                </p>
              </div>

              <div className="rounded-2xl bg-white/15 p-4 backdrop-blur-sm sm:min-w-64">
                <div className="flex items-center gap-2 text-xs font-semibold text-white/80">
                  <Award className="size-4" />
                  Estimated Commission ({scorecard.commission.planName})
                </div>
                <p className="mt-1.5 text-2xl font-bold tracking-tight">
                  {scorecard.commission.totalEstimated.toLocaleString()} {currency}
                </p>
                <p className="mt-1 text-xs text-white/75">
                  {scorecard.commission.activeRatePct}% tier ({scorecard.commission.revenueCommission.toLocaleString()}) + {scorecard.commission.demoBonus.toLocaleString()} demo bonus
                  {scorecard.commission.nextTierPct ? ` · Next: ${scorecard.commission.nextTierRatePct}% at ${scorecard.commission.nextTierPct}% quota` : ""}
                </p>
              </div>
            </div>
          </Surface>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 lg:gap-5">
            {scorecard.metrics.map((metric) => (
              <Surface key={metric.key}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-muted-foreground">{metric.label}</p>
                  <span className={cn(chipClass, "h-6 px-2 text-[11px]", pacingTone(metric.pacingStatus))}>{metric.pacingStatus}</span>
                </div>
                <p className="mt-3 text-[28px] leading-none font-bold tracking-tight">{formatVal(metric.kind, metric.actual, currency)}</p>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Target: {metric.target > 0 ? formatVal(metric.kind, metric.target, currency) : "Not set"}
                  {metric.attainmentPct !== null ? ` (${metric.attainmentPct}%)` : ""}
                </p>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, metric.attainmentPct ?? 0)}%` }} />
                </div>
                {metric.dailyRunRateNeeded !== null && metric.dailyRunRateNeeded > 0 ? (
                  <p className="mt-2 text-[11px] font-medium text-muted-foreground">
                    Need {formatVal(metric.kind, metric.dailyRunRateNeeded, currency)}/working day
                  </p>
                ) : metric.projectedEnd !== null ? (
                  <p className="mt-2 text-[11px] font-medium text-muted-foreground">
                    Projected: {formatVal(metric.kind, metric.projectedEnd, currency)}
                  </p>
                ) : null}
              </Surface>
            ))}
          </div>

          <div className="grid gap-4 xl:grid-cols-2 lg:gap-5">
            <Surface>
              <SurfaceHeader>
                <div>
                  <SurfaceTitle>6-Month Revenue Trend</SurfaceTitle>
                  <p className="mt-1 text-xs text-muted-foreground">Closed-won revenue and call consistency</p>
                </div>
                <TrendingUp className="size-4 text-primary" />
              </SurfaceHeader>
              <div className="mt-6 flex h-44 items-end gap-3">
                {scorecard.monthlyTrend.map((point) => (
                  <div key={point.period} className="flex flex-1 flex-col items-center gap-2">
                    <div className="w-full rounded-t-xl bg-primary/20 p-1" style={{ height: `${Math.max(12, Math.round((point.revenue / maxTrendRev) * 130))}px` }}>
                      <div className="h-full w-full rounded-lg bg-primary" />
                    </div>
                    <span className="text-[11px] font-semibold text-muted-foreground">{point.label}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-accent/60 p-3.5 text-xs text-accent-foreground">
                <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
                <p>{scorecard.bottleneckHint}</p>
              </div>
            </Surface>

            <Surface>
              <SurfaceHeader>
                <div>
                  <SurfaceTitle>1:1 Coaching Notes</SurfaceTitle>
                  <p className="mt-1 text-xs text-muted-foreground">Manager feedback and agreed action items</p>
                </div>
                <Target className="size-4 text-primary" />
              </SurfaceHeader>

              {canCoach ? (
                <div className="mt-4 space-y-2.5 rounded-2xl bg-muted/60 p-3.5">
                  <input
                    value={coachTitle}
                    onChange={(e) => setCoachTitle(e.target.value)}
                    placeholder="Coaching topic (e.g., Demo closing follow-up)"
                    className="h-10 w-full rounded-full border border-input bg-background px-4 text-sm outline-none"
                  />
                  <Textarea value={coachBody} onChange={(e) => setCoachBody(e.target.value)} placeholder="Feedback and observations…" className="min-h-16 rounded-2xl bg-background" />
                  <input
                    value={coachAction}
                    onChange={(e) => setCoachAction(e.target.value)}
                    placeholder="Agreed action item (optional)"
                    className="h-10 w-full rounded-full border border-input bg-background px-4 text-sm outline-none"
                  />
                  <button type="button" disabled={pending || !coachTitle.trim() || !coachBody.trim()} onClick={submitCoaching} className={cn(primaryPillClass, "h-10 px-4 text-xs disabled:opacity-50")}>
                    Add coaching note
                  </button>
                </div>
              ) : null}

              <ul className="mt-4 space-y-2.5">
                {scorecard.coachingNotes.length === 0 ? (
                  <li className="text-sm text-muted-foreground">No coaching notes recorded yet.</li>
                ) : (
                  scorecard.coachingNotes.map((note) => (
                    <li key={note.id} className="rounded-2xl border border-border p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold">{note.title}</p>
                        <span className="text-xs text-muted-foreground">{note.createdAt}</span>
                      </div>
                      <p className="mt-1.5 text-xs leading-5 text-foreground/90">{note.body}</p>
                      {note.actionItem ? <p className="mt-2 text-xs font-semibold text-primary">Action: {note.actionItem}</p> : null}
                      <div className="mt-2.5 flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>by {note.authorName}</span>
                        {note.acknowledgedAt ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-success">
                            <Check className="size-3.5" />
                            Acknowledged {note.acknowledgedAt}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startTransition(async () => { await acknowledgeCoachingNoteAction(note.id); router.refresh(); })}
                            className={cn(softPillClass, "h-7 px-3 text-[11px]")}
                          >
                            Acknowledge
                          </button>
                        )}
                      </div>
                    </li>
                  ))
                )}
              </ul>
            </Surface>
          </div>
        </>
      ) : matrix ? (
        <Surface>
          <SurfaceHeader>
            <div>
              <SurfaceTitle>Team Target Matrix · {matrix.periodLabel}</SurfaceTitle>
              <p className="mt-1 text-xs text-muted-foreground">Edit monthly quotas per rep, clone last month, or apply a role template.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <FilterMenu
                label="Cadence"
                value={cadence}
                options={Object.values(TargetCadence)}
                onChange={(val) => setCadence(val as TargetCadence)}
              />
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await cloneTargetsAction({ targetPeriod: matrix.period, growthMultiplierPct: 10 });
                    setMessage(`Cloned ${res.count} rep target(s) from last month (+10%).`);
                    router.refresh();
                  })
                }
                className={cn(softPillClass, "h-10 px-4 text-xs")}
              >
                <Copy className="size-3.5" />
                Clone last month (+10%)
              </button>
              {matrix.templates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const res = await applyTargetTemplateAction({
                        templateId: tpl.id,
                        userIds: draftRows.map((r) => r.userId),
                        period: matrix.period,
                      });
                      setMessage(`Applied "${tpl.name}" to ${res.count} teammates.`);
                      router.refresh();
                    })
                  }
                  className={cn(softPillClass, "h-10 px-4 text-xs")}
                >
                  Apply: {tpl.name}
                </button>
              ))}
            </div>
          </SurfaceHeader>

          {message ? <p className="mt-3 text-sm font-semibold text-primary">{message}</p> : null}

          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="pb-3">Rep</th>
                  <th className="pb-3">Calls</th>
                  <th className="pb-3">Contacts</th>
                  <th className="pb-3">Demos</th>
                  <th className="pb-3">Proposals</th>
                  <th className="pb-3">Won</th>
                  <th className="pb-3">Revenue ({currency})</th>
                  <th className="pb-3">FU %</th>
                  <th className="pb-3 text-right">Save</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {draftRows.map((row, idx) => {
                  const updateField = (field: keyof typeof row, val: number) => {
                    setDraftRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: val } : r)));
                  };
                  return (
                    <tr key={row.userId}>
                      <td className="py-3 pr-2 font-bold">
                        {row.name}
                        <span className="block text-[11px] font-normal text-muted-foreground">{row.role}</span>
                      </td>
                      {(["calls", "contacts", "demos", "proposals", "dealsWon", "revenue", "followUpCompliance"] as const).map((field) => (
                        <td key={field} className="py-3 pr-2">
                          <input
                            type="number"
                            min={0}
                            value={row[field]}
                            onChange={(e) => updateField(field, Number(e.target.value))}
                            className="h-9 w-20 rounded-full border border-input bg-background px-3 text-xs tabular-nums outline-none"
                          />
                        </td>
                      ))}
                      <td className="py-3 text-right">
                        <button type="button" disabled={pending} onClick={() => saveRow(row)} className={cn(primaryPillClass, "h-9 px-3.5 text-xs")}>
                          Save
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Surface>
      ) : tab === "commission" && canManageCommissions ? (
        <Surface>
          <SurfaceHeader>
            <div>
              <SurfaceTitle>Commission Plan & Accelerators</SurfaceTitle>
              <p className="mt-1 text-xs text-muted-foreground">Configure base commission rates, quota accelerator tiers, and per-demo bonuses.</p>
            </div>
          </SurfaceHeader>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-muted-foreground">Plan name</label>
              <input value={planName} onChange={(e) => setPlanName(e.target.value)} className="mt-1.5 h-11 w-full rounded-full border border-input bg-background px-4 text-sm outline-none" />
            </div>
            <div>
              <label className="text-xs font-bold text-muted-foreground">Per-demo bonus ({currency})</label>
              <input type="number" min={0} value={perDemoBonus} onChange={(e) => setPerDemoBonus(Number(e.target.value))} className="mt-1.5 h-11 w-full rounded-full border border-input bg-background px-4 text-sm outline-none" />
            </div>
          </div>
          <div className="mt-5 space-y-2.5">
            <p className="text-xs font-bold text-muted-foreground">Attainment Tiers</p>
            {tiers.map((tier, idx) => (
              <div key={idx} className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground">At</span>
                <input
                  type="number"
                  min={0}
                  value={tier.minAttainmentPct}
                  onChange={(e) => setTiers((prev) => prev.map((t, i) => (i === idx ? { ...t, minAttainmentPct: Number(e.target.value) } : t)))}
                  className="h-10 w-24 rounded-full border border-input bg-background px-3 text-sm tabular-nums"
                />
                <span className="text-xs text-muted-foreground">% quota →</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={tier.ratePct}
                  onChange={(e) => setTiers((prev) => prev.map((t, i) => (i === idx ? { ...t, ratePct: Number(e.target.value) } : t)))}
                  className="h-10 w-24 rounded-full border border-input bg-background px-3 text-sm tabular-nums"
                />
                <span className="text-xs text-muted-foreground">% commission</span>
                {tiers.length > 1 ? (
                  <button type="button" onClick={() => setTiers((prev) => prev.filter((_, i) => i !== idx))} className="text-xs font-semibold text-destructive hover:underline">
                    Remove
                  </button>
                ) : null}
              </div>
            ))}
            <button type="button" onClick={() => setTiers((prev) => [...prev, { minAttainmentPct: 150, ratePct: 12 }])} className={cn(softPillClass, "h-9 px-3.5 text-xs")}>
              + Add tier
            </button>
          </div>
          {message ? <p className="mt-4 text-sm font-semibold text-primary">{message}</p> : null}
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const res = await saveCommissionPlanAction({ name: planName, perDemoBonus, tiers });
                setMessage(res.ok ? "Commission plan updated." : res.error);
                router.refresh();
              })
            }
            className={cn(primaryPillClass, "mt-5 h-11 px-5 text-sm")}
          >
            {pending ? "Saving…" : "Save commission plan"}
          </button>
        </Surface>
      ) : null}
    </div>
  );
}
