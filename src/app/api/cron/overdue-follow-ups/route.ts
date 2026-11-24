import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { claimOverdueEscalations, getTodayDigestByAssignee } from "@/services/follow-ups.service";
import { notify } from "@/services/notifications.service";
import { listUserIdsWithPermission } from "@/services/roles.service";

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [digestByUser, escalations] = await Promise.all([getTodayDigestByAssignee(), claimOverdueEscalations(3, 3)]);

  await Promise.all(
    digestByUser.map((row) => {
      const parts: string[] = [];
      if (row.overdue > 0) parts.push(`${row.overdue} overdue`);
      if (row.dueToday > 0) parts.push(`${row.dueToday} due today`);
      return notify([row.userId], "overdue", {
        title: "Daily follow-up digest",
        body: `You have ${parts.join(" and ")} follow-up${row.overdue + row.dueToday === 1 ? "" : "s"} waiting.`,
        url: "/follow-ups?bucket=today",
      });
    }),
  );

  if (escalations.length > 0) {
    const managerIds = await listUserIdsWithPermission("dashboard:view_team_scope");
    if (managerIds.length > 0) {
      await notify(managerIds, "follow-up-escalations", {
        title: "Follow-up escalation alert",
        body: `${escalations.length} follow-up${escalations.length === 1 ? "" : "s"} are overdue 3+ days or snoozed 3+ times and need review.`,
        url: "/follow-ups?bucket=overdue",
      });
    }
  }

  return NextResponse.json({ notified: digestByUser.length, escalated: escalations.length });
}
