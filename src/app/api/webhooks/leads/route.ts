import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/services/clients.service";
import { createFirstContactFollowUp, resolveCampaignByCode, routeNewLead } from "@/services/automation.service";

const webhookLeadSchema = z.object({
  displayName: z.string().trim().min(1),
  phone: z.string().trim().min(7),
  businessName: z.string().trim().optional(),
  campaignCode: z.string().min(1),
});

export async function POST(request: NextRequest) {
  const secret = process.env.LEAD_WEBHOOK_SECRET || process.env.CRON_SECRET;
  const provided = request.headers.get("x-webhook-secret") ?? request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!secret || provided !== secret) {
    return NextResponse.json({ error: "Unauthorized webhook request" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = webhookLeadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid lead payload" }, { status: 400 });
  }

  const campaign = await resolveCampaignByCode(parsed.data.campaignCode);
  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  const routed = await routeNewLead({ campaignId: campaign.id, projectId: campaign.projectId });

  try {
    const client = await createClient({
      displayName: parsed.data.displayName,
      phone: parsed.data.phone,
      businessName: parsed.data.businessName,
      campaignId: campaign.id,
      assignedUserId: routed.assignedUserId,
    });

    if (routed.assignedUserId && routed.autoCreateFirstFollowUp) {
      await createFirstContactFollowUp(client.id, routed.assignedUserId);
    }

    return NextResponse.json({ ok: true, clientCode: client.code, assignedUserId: routed.assignedUserId }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Could not ingest lead" }, { status: 409 });
  }
}

