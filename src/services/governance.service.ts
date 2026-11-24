import "server-only";
import { IsNull, Not } from "typeorm";
import { getDataSource } from "@/db/data-source";
import { AuditLog, Call, Campaign, Client, FollowUp, Project, User, WorkspaceSettings } from "@/entities";

export async function getWorkspaceSettings() {
  const dataSource = await getDataSource();
  const repo = dataSource.getRepository(WorkspaceSettings);
  let settings = await repo.findOne({ where: {} });
  if (!settings) {
    settings = await repo.save(repo.create({ currency: "ETB", timezone: "Africa/Addis_Ababa" }));
  }
  return settings;
}

export async function saveWorkspaceSettings(input: {
  actorUserId: number;
  currency: string;
  timezone: string;
  workingDays: number[];
  workStartTime: string;
  workEndTime: string;
  speedToLeadSlaMins: number;
  staleLeadDays: number;
  overdueEscalationDays: number;
  snoozeEscalationThreshold: number;
}) {
  const dataSource = await getDataSource();
  const repo = dataSource.getRepository(WorkspaceSettings);
  const existing = await getWorkspaceSettings();
  const before = {
    currency: existing.currency,
    timezone: existing.timezone,
    speedToLeadSlaMins: existing.speedToLeadSlaMins,
    staleLeadDays: existing.staleLeadDays,
    overdueEscalationDays: existing.overdueEscalationDays,
  };

  existing.currency = input.currency;
  existing.timezone = input.timezone;
  existing.workingDays = input.workingDays;
  existing.workStartTime = input.workStartTime;
  existing.workEndTime = input.workEndTime;
  existing.speedToLeadSlaMins = input.speedToLeadSlaMins;
  existing.staleLeadDays = input.staleLeadDays;
  existing.overdueEscalationDays = input.overdueEscalationDays;
  existing.snoozeEscalationThreshold = input.snoozeEscalationThreshold;
  const saved = await repo.save(existing);

  await dataSource.getRepository(AuditLog).save(
    dataSource.getRepository(AuditLog).create({
      actorUserId: input.actorUserId,
      action: "workspace_settings.update",
      resourceType: "WorkspaceSettings",
      resourceId: saved.id,
      before,
      after: {
        currency: saved.currency,
        timezone: saved.timezone,
        speedToLeadSlaMins: saved.speedToLeadSlaMins,
        staleLeadDays: saved.staleLeadDays,
        overdueEscalationDays: saved.overdueEscalationDays,
      },
    }),
  );

  return saved;
}

export async function listAuditLogs(limit = 100) {
  const dataSource = await getDataSource();
  const [logs, users] = await Promise.all([
    dataSource.getRepository(AuditLog).find({ order: { createdAt: "DESC" }, take: limit }),
    dataSource.getRepository(User).find({ select: { id: true, fullName: true } }),
  ]);
  const userName = new Map(users.map((u) => [u.id, u.fullName]));

  return logs.map((log) => ({
    id: log.id,
    actor: userName.get(log.actorUserId) ?? `User #${log.actorUserId}`,
    action: log.action,
    resourceType: log.resourceType,
    resourceId: log.resourceId,
    before: log.before,
    after: log.after,
    createdAt: log.createdAt.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }),
  }));
}

export async function listDeletedRecords() {
  const dataSource = await getDataSource();
  const [clients, calls, followUps] = await Promise.all([
    dataSource.getRepository(Client).find({ withDeleted: true, where: { deletedAt: Not(IsNull()) }, take: 50, order: { deletedAt: "DESC" } }),
    dataSource.getRepository(Call).find({ withDeleted: true, where: { deletedAt: Not(IsNull()) }, relations: { client: true }, take: 50, order: { deletedAt: "DESC" } }),
    dataSource.getRepository(FollowUp).find({ withDeleted: true, where: { deletedAt: Not(IsNull()) }, relations: { client: true }, take: 50, order: { deletedAt: "DESC" } }),
  ]);

  return {
    clients: clients.map((c) => ({ id: c.id, label: `${c.displayName} (${c.code})`, detail: c.phone, deletedAt: c.deletedAt?.toLocaleDateString("en-US") ?? "" })),
    calls: calls.map((c) => ({ id: c.id, label: `${c.client?.displayName ?? "Lead"} · ${c.outcome}`, detail: c.outcomeNote ?? "", deletedAt: c.deletedAt?.toLocaleDateString("en-US") ?? "" })),
    followUps: followUps.map((f) => ({ id: f.id, label: `${f.client?.displayName ?? "Lead"} · ${f.type}`, detail: f.dueDate, deletedAt: f.deletedAt?.toLocaleDateString("en-US") ?? "" })),
  };
}

export async function restoreDeletedRecord(input: { kind: "client" | "call" | "followup"; id: number; actorUserId: number }) {
  const dataSource = await getDataSource();
  if (input.kind === "client") await dataSource.getRepository(Client).restore({ id: input.id });
  else if (input.kind === "call") await dataSource.getRepository(Call).restore({ id: input.id });
  else await dataSource.getRepository(FollowUp).restore({ id: input.id });

  await dataSource.getRepository(AuditLog).save(
    dataSource.getRepository(AuditLog).create({
      actorUserId: input.actorUserId,
      action: `${input.kind}.restore`,
      resourceType: input.kind,
      resourceId: input.id,
      before: { deleted: true },
      after: { deleted: false },
    }),
  );
  return true;
}

export async function globalSearch(queryText: string) {
  const q = queryText.trim();
  if (q.length < 2) return { leads: [], campaigns: [], projects: [] };
  const dataSource = await getDataSource();
  const pattern = `%${q}%`;

  const [leads, campaigns, projects] = await Promise.all([
    dataSource
      .getRepository(Client)
      .createQueryBuilder("c")
      .where("c.deletedAt IS NULL")
      .andWhere("(c.displayName ILIKE :p OR c.businessName ILIKE :p OR c.phone ILIKE :p OR c.code ILIKE :p)", { p: pattern })
      .orderBy("c.updatedAt", "DESC")
      .limit(8)
      .getMany(),
    dataSource
      .getRepository(Campaign)
      .createQueryBuilder("camp")
      .where("camp.name ILIKE :p OR camp.code ILIKE :p", { p: pattern })
      .limit(5)
      .getMany(),
    dataSource
      .getRepository(Project)
      .createQueryBuilder("proj")
      .where("proj.name ILIKE :p OR proj.code ILIKE :p", { p: pattern })
      .limit(5)
      .getMany(),
  ]);

  return {
    leads: leads.map((l) => ({ code: l.code, title: l.displayName, subtitle: `${l.businessName ?? "—"} · ${l.phone}`, href: `/leads/${l.code}` })),
    campaigns: campaigns.map((c) => ({ code: c.code, title: c.name, subtitle: `${c.platform} · ${c.status}`, href: `/campaigns` })),
    projects: projects.map((p) => ({ code: p.code, title: p.name, subtitle: p.status, href: `/projects` })),
  };
}

