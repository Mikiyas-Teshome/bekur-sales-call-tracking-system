import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { findAtRiskRepsForPacingAlert } from "@/services/performance.service";
import { notify } from "@/services/notifications.service";

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const atRisk = await findAtRiskRepsForPacingAlert();
  await Promise.all(
    atRisk.map((row) =>
      notify([row.userId], "weekly-digest", {
        title: "Monthly quota pacing check",
        body: `You're at ${row.attainmentPct}% of quota with ${row.elapsedPct}% of working days elapsed. Review your scorecard & overdue follow-ups.`,
        url: "/performance",
      }),
    ),
  );

  return NextResponse.json({ alerted: atRisk.length });
}

