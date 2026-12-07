import { RoleGate } from "@/components/shared/role-gate";
import { VisitsWorkspace } from "@/features/visits/components/visits-workspace";
import { listAllVisits, getVisitSummaryStats } from "@/services/visits.service";
import { listTeamMembers } from "@/services/team.service";
import { listProjects } from "@/services/projects.service";
import { DEFAULT_PAGE_SIZE, parsePage, parseParam } from "@/lib/pagination";
import { ProjectStatus, VisitOutcome, VisitType } from "@/entities";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function VisitsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const page = parsePage(params.page);
  const search = parseParam(params.search, "");
  const outcome = parseParam(params.outcome, "All outcomes");
  const visitType = parseParam(params.visitType, "All types");
  const repCode = parseParam(params.rep, "All reps");

  const [result, summary, team, projects] = await Promise.all([
    listAllVisits({ page, pageSize: DEFAULT_PAGE_SIZE, search: search || undefined, outcome, visitType, repCode }),
    getVisitSummaryStats(),
    listTeamMembers(),
    listProjects(),
  ]);

  const repOptions = team.map((member) => ({ code: member.id, name: member.name }));
  const outcomeOptions = Object.values(VisitOutcome);
  const visitTypeOptions = Object.values(VisitType);
  const projectOptions = projects.filter((p) => p.status !== ProjectStatus.ARCHIVED).map((p) => ({ code: p.id, name: p.name }));

  return (
    <RoleGate permission="visits:view">
      <VisitsWorkspace
        result={result}
        summary={summary}
        repOptions={repOptions}
        outcomeOptions={outcomeOptions}
        visitTypeOptions={visitTypeOptions}
        projectOptions={projectOptions}
        filters={{ search, outcome, visitType, rep: repCode }}
      />
    </RoleGate>
  );
}
