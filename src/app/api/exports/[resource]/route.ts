import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/auth";
import { hasPermission, type PermissionSet } from "@/lib/permissions";
import { getDataSource } from "@/db/data-source";
import { AuditLog, Call, Client, FollowUp, SalesVisit } from "@/entities";

function csvCell(value: unknown) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

function toCsv(headers: string[], rows: unknown[][]) {
  return [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\n");
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ resource: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const permissions = session.user.permissions as PermissionSet;
  const userId = Number(session.user.id);
  const { resource } = await params;
  const dataSource = await getDataSource();

  if (resource === "leads") {
    if (!hasPermission(permissions, "leads:export")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const rows = await dataSource.getRepository(Client).find({ relations: { campaign: true, currentAssignedUser: true }, order: { createdAt: "DESC" }, take: 5000 });
    const csv = toCsv(
      ["Code", "Name", "Business", "Phone", "Stage", "Priority", "Campaign", "Assignee", "Expected Deal", "Created"],
      rows.map((c) => [c.code, c.displayName, c.businessName ?? "", c.phone, c.pipelineStage, c.priority, c.campaign?.name ?? "", c.currentAssignedUser?.fullName ?? "", c.expectedDealValue ?? "", c.createdAt.toISOString()]),
    );
    return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="bekur-leads.csv"' } });
  }

  if (resource === "calls") {
    if (!hasPermission(permissions, "reports:export")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const canSeeTeam = hasPermission(permissions, "reports:view_team");
    const qb = dataSource.getRepository(Call).createQueryBuilder("call").leftJoinAndSelect("call.client", "client").leftJoinAndSelect("call.loggedByUser", "rep").where("call.deletedAt IS NULL").orderBy("call.calledAt", "DESC").take(5000);
    if (!canSeeTeam) qb.andWhere("call.loggedByUserId = :userId", { userId });
    const rows = await qb.getMany();
    const csv = toCsv(
      ["Date", "Client Code", "Client", "Rep", "Outcome", "Stage After", "Deal Value", "Note"],
      rows.map((c) => [c.calledAt.toISOString(), c.client?.code ?? "", c.client?.displayName ?? "", c.loggedByUser?.fullName ?? "", c.outcome, c.pipelineStageAfter, c.dealValue ?? "", c.outcomeNote ?? ""]),
    );
    return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="bekur-calls.csv"' } });
  }

  if (resource === "visits") {
    if (!hasPermission(permissions, "reports:export") && !hasPermission(permissions, "visits:view")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const canSeeTeam = hasPermission(permissions, "reports:view_team");
    const qb = dataSource.getRepository(SalesVisit).createQueryBuilder("visit").leftJoinAndSelect("visit.client", "client").leftJoinAndSelect("visit.visitedByUser", "rep").where("visit.deletedAt IS NULL").orderBy("visit.visitedAt", "DESC").take(5000);
    if (!canSeeTeam) qb.andWhere("visit.visitedByUserId = :userId", { userId });
    const rows = await qb.getMany();
    const csv = toCsv(
      ["Date", "Client Code", "Clinic / Client", "Rep", "Visit Type", "Outcome", "Person Met", "Decision Maker", "Stage After", "Deal Value", "Address", "Lat", "Lng", "Note"],
      rows.map((v) => [
        v.visitedAt.toISOString(),
        v.client?.code ?? "",
        v.client?.businessName ?? v.client?.displayName ?? "",
        v.visitedByUser?.fullName ?? "",
        v.visitType,
        v.outcome,
        v.contactPersonMet ?? "",
        v.decisionMakerMet ? "Yes" : "No",
        v.pipelineStageAfter,
        v.dealValue ?? "",
        v.locationAddress ?? "",
        v.checkInLat ?? "",
        v.checkInLng ?? "",
        v.outcomeNote ?? "",
      ]),
    );
    return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="bekur-visits.csv"' } });
  }

  if (resource === "follow-ups") {
    if (!hasPermission(permissions, "reports:export")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const canSeeTeam = hasPermission(permissions, "followups:view_team");
    const qb = dataSource.getRepository(FollowUp).createQueryBuilder("fu").leftJoinAndSelect("fu.client", "client").leftJoinAndSelect("fu.assignedToUser", "rep").where("fu.deletedAt IS NULL").orderBy("fu.dueDate", "ASC").take(5000);
    if (!canSeeTeam) qb.andWhere("fu.assignedToUserId = :userId", { userId });
    const rows = await qb.getMany();
    const csv = toCsv(
      ["Due Date", "Due Time", "Client", "Type", "Priority", "Status", "Assignee", "Snoozes", "Note"],
      rows.map((f) => [f.dueDate, f.dueTime ?? "", f.client?.displayName ?? "", f.type, f.priority, f.status, f.assignedToUser?.fullName ?? "", f.snoozeCount, f.note ?? ""]),
    );
    return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="bekur-follow-ups.csv"' } });
  }

  if (resource === "audit-logs") {
    if (!hasPermission(permissions, "audit:view")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const rows = await dataSource.getRepository(AuditLog).find({ order: { createdAt: "DESC" }, take: 2000 });
    const csv = toCsv(
      ["Timestamp", "Actor ID", "Action", "Resource Type", "Resource ID", "Before", "After"],
      rows.map((a) => [a.createdAt.toISOString(), a.actorUserId, a.action, a.resourceType, a.resourceId, JSON.stringify(a.before ?? {}), JSON.stringify(a.after ?? {})]),
    );
    return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="bekur-audit-logs.csv"' } });
  }

  return NextResponse.json({ error: "Unknown export resource" }, { status: 404 });
}

