import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { claimDueSoonReminders } from "@/services/follow-ups.service";
import { formatDueTimeLabel } from "@/lib/follow-up-time";
import { notify } from "@/services/notifications.service";

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const dueSoon = await claimDueSoonReminders(30);

  await Promise.all(
    dueSoon.map((item) => {
      const timeLabel = formatDueTimeLabel(item.dueTime) ?? "soon";
      return notify([item.assignedToUserId], "follow-up-reminders", {
        title: `${item.type} reminder · ${timeLabel}`,
        body: `${item.client.displayName}${item.client.businessName ? ` (${item.client.businessName})` : ""}${item.note ? ` — ${item.note}` : ""}`,
        url: `/leads/${item.client.code}`,
      });
    }),
  );

  return NextResponse.json({ reminded: dueSoon.length });
}

