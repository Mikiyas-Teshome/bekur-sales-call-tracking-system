import { RoleGate } from "@/components/shared/role-gate";
import { PerformanceWorkspace } from "@/features/performance/components/performance-workspace";
import { requireUser } from "@/lib/require-user";
import { hasPermission } from "@/lib/permissions";
import { monthKey } from "@/lib/report-periods";
import { getPerformanceScorecard, getTeamTargetsMatrix } from "@/services/performance.service";
import { listActiveUsersForSelect, resolveUserId } from "@/services/team.service";
import { getDataSource } from "@/db/data-source";
import { WorkspaceSettings } from "@/entities";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function recentMonths(count = 6): string[] {
  const now = new Date();
  return Array.from({ length: count }, (_, idx) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - idx, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

export default async function PerformancePage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  const canViewTeam = hasPermission(user.permissions, "performance:view_team");
  const canManageTargets = hasPermission(user.permissions, "kpi:manage_targets");

  const params = await searchParams;
  const period = typeof params.period === "string" && /^\d{4}-\d{2}$/.test(params.period) ? params.period : monthKey();
  const repCode = typeof params.rep === "string" ? params.rep : undefined;

  let targetUserId = user.id;
  if (canViewTeam && repCode) {
    const resolved = await resolveUserId(repCode);
    if (resolved) targetUserId = resolved;
  }

  const dataSource = await getDataSource();
  const [scorecard, matrix, people, settings] = await Promise.all([
    getPerformanceScorecard({ userId: targetUserId, period }),
    canManageTargets ? getTeamTargetsMatrix(period) : Promise.resolve(null),
    canViewTeam ? listActiveUsersForSelect() : Promise.resolve([]),
    dataSource.getRepository(WorkspaceSettings).findOne({ where: {} }),
  ]);

  return (
    <RoleGate permission="reports:view">
      <PerformanceWorkspace
        scorecard={scorecard}
        matrix={matrix}
        currency={settings?.currency ?? "ETB"}
        people={people.map((p) => ({ code: p.code, name: p.name }))}
        periodOptions={recentMonths(6)}
      />
    </RoleGate>
  );
}

