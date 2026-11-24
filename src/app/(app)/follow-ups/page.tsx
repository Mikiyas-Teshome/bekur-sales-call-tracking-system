import { RoleGate } from "@/components/shared/role-gate";
import { FollowUpsWorkspace } from "@/features/follow-ups/components/follow-ups-workspace";
import { requireUser } from "@/lib/require-user";
import { hasPermission } from "@/lib/permissions";
import { DEFAULT_PAGE_SIZE, parsePage, parseParam } from "@/lib/pagination";
import { addDaysToYmd, todayInWorkspace } from "@/lib/follow-up-time";
import {
  getFollowUpSummary,
  listAgendaFollowUps,
  listFocusQueue,
  listFollowUps,
  listSelectableClientsForFollowUp,
  type FollowUpBucket,
} from "@/services/follow-ups.service";
import { listActiveUsersForSelect } from "@/services/team.service";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const validBuckets = new Set<FollowUpBucket>(["overdue", "today", "tomorrow", "week", "upcoming", "completed", "all"]);

export default async function FollowUpsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  const canViewTeam = hasPermission(user.permissions, "followups:view_team");
  const scopedToUserId = canViewTeam ? null : user.id;

  const params = await searchParams;
  const page = parsePage(params.page);
  const rawBucket = parseParam(params.bucket, "today") as FollowUpBucket;
  const bucket: FollowUpBucket = validBuckets.has(rawBucket) ? rawBucket : "today";
  const type = parseParam(params.type, "All types");
  const priority = parseParam(params.priority, "All priorities");
  const assignee = parseParam(params.assignee, "All reps");
  const search = parseParam(params.search, "");

  const today = todayInWorkspace();
  const agendaStart = addDaysToYmd(today, -3);
  const agendaEnd = addDaysToYmd(today, 14);

  const [result, summary, agendaItems, focusQueue, reps, clients] = await Promise.all([
    listFollowUps({ page, pageSize: DEFAULT_PAGE_SIZE, bucket, type, priority, assigneeCode: assignee, search: search || undefined, scopedToUserId }),
    getFollowUpSummary(scopedToUserId),
    listAgendaFollowUps({ startDate: agendaStart, endDate: agendaEnd, scopedToUserId, assigneeCode: assignee }),
    listFocusQueue(scopedToUserId),
    listActiveUsersForSelect(),
    listSelectableClientsForFollowUp(),
  ]);

  return (
    <RoleGate permission="followups:view">
      <FollowUpsWorkspace
        result={result}
        summary={summary}
        agendaItems={agendaItems}
        focusQueue={focusQueue}
        reps={reps}
        clients={clients}
        filters={{ bucket, type, priority, assignee, search }}
      />
    </RoleGate>
  );
}

