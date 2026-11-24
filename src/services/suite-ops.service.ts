import "server-only";
import { createElement } from "react";
import { getDataSource } from "@/db/data-source";
import {
  ActivityType,
  AuditLog,
  Call,
  CallDirection,
  CallOutcome,
  CallPlaybook,
  Client,
  ClientAssignment,
  ClinicType,
  FollowUp,
  LeadActivity,
  LeadPriority,
  LossReason,
  MessageTemplate,
  OutreachChannel,
  PipelineStage,
  RoutingRule,
  RoutingStrategy,
  Tag,
  TemplateLanguage,
  User,
} from "@/entities";
import { sendEmail } from "@/lib/resend";
import { notify } from "@/services/notifications.service";

export async function editCall(input: {
  callId: number;
  actorUserId: number;
  outcome: CallOutcome;
  outcomeNote: string;
  pipelineStageAfter: PipelineStage;
  dealValue: string | null;
  durationSeconds?: number | null;
  direction?: CallDirection;
}) {
  const dataSource = await getDataSource();
  return dataSource.transaction(async (manager) => {
    const callRepo = manager.getRepository(Call);
    const call = await callRepo.findOneByOrFail({ id: input.callId });
    const before = {
      outcome: call.outcome,
      outcomeNote: call.outcomeNote,
      pipelineStageAfter: call.pipelineStageAfter,
      dealValue: call.dealValue,
      durationSeconds: call.durationSeconds,
    };

    call.outcome = input.outcome;
    call.outcomeNote = input.outcomeNote;
    call.pipelineStageAfter = input.pipelineStageAfter;
    call.dealValue = input.dealValue;
    if (input.durationSeconds !== undefined) call.durationSeconds = input.durationSeconds;
    if (input.direction) call.direction = input.direction;
    call.editedAt = new Date();
    call.editedByUserId = input.actorUserId;
    await callRepo.save(call);

    // Recompute client stage only if this call is the newest non-deleted call
    const latest = await callRepo
      .createQueryBuilder("c")
      .where("c.clientId = :clientId", { clientId: call.clientId })
      .andWhere("c.deletedAt IS NULL")
      .orderBy("c.calledAt", "DESC")
      .addOrderBy("c.id", "DESC")
      .getOne();
    if (latest && latest.id === call.id) {
      await manager.getRepository(Client).update({ id: call.clientId }, { pipelineStage: call.pipelineStageAfter });
    }

    await manager.getRepository(AuditLog).save(
      manager.getRepository(AuditLog).create({
        actorUserId: input.actorUserId,
        action: "call.edit",
        resourceType: "Call",
        resourceId: call.id,
        before,
        after: {
          outcome: call.outcome,
          outcomeNote: call.outcomeNote,
          pipelineStageAfter: call.pipelineStageAfter,
          dealValue: call.dealValue,
          durationSeconds: call.durationSeconds,
        },
      }),
    );

    return call;
  });
}

export async function softDeleteCall(callId: number, actorUserId: number) {
  const dataSource = await getDataSource();
  return dataSource.transaction(async (manager) => {
    const callRepo = manager.getRepository(Call);
    const call = await callRepo.findOneByOrFail({ id: callId });
    const before = { id: call.id, clientId: call.clientId, outcome: call.outcome, pipelineStageAfter: call.pipelineStageAfter };

    await callRepo.softDelete({ id: call.id });

    const nextLatest = await callRepo
      .createQueryBuilder("c")
      .where("c.clientId = :clientId", { clientId: call.clientId })
      .andWhere("c.deletedAt IS NULL")
      .orderBy("c.calledAt", "DESC")
      .addOrderBy("c.id", "DESC")
      .getOne();

    await manager.getRepository(Client).update(
      { id: call.clientId },
      { pipelineStage: nextLatest ? nextLatest.pipelineStageAfter : PipelineStage.NEW_LEAD },
    );

    await manager.getRepository(AuditLog).save(
      manager.getRepository(AuditLog).create({
        actorUserId,
        action: "call.soft_delete",
        resourceType: "Call",
        resourceId: call.id,
        before,
        after: { deletedAt: new Date().toISOString() },
      }),
    );

    return true;
  });
}

export async function updateLeadEnrichment(input: {
  clientId: number;
  actorUserId: number;
  clinicType?: ClinicType | null;
  branchCount?: number | null;
  city?: string | null;
  subCity?: string | null;
  currentSoftware?: string | null;
  priority?: LeadPriority;
  expectedDealValue?: string | null;
  mrrValue?: string | null;
  setupFee?: string | null;
  expectedCloseDate?: string | null;
  lossReason?: LossReason | null;
  lossNote?: string | null;
  pipelineStage?: PipelineStage;
}) {
  const dataSource = await getDataSource();
  const repo = dataSource.getRepository(Client);
  const client = await repo.findOneByOrFail({ id: input.clientId });
  const prevStage = client.pipelineStage;

  if (input.clinicType !== undefined) client.clinicType = input.clinicType;
  if (input.branchCount !== undefined) client.branchCount = input.branchCount;
  if (input.city !== undefined) client.city = input.city?.trim() || null;
  if (input.subCity !== undefined) client.subCity = input.subCity?.trim() || null;
  if (input.currentSoftware !== undefined) client.currentSoftware = input.currentSoftware?.trim() || null;
  if (input.priority) client.priority = input.priority;
  if (input.expectedDealValue !== undefined) client.expectedDealValue = input.expectedDealValue || null;
  if (input.mrrValue !== undefined) client.mrrValue = input.mrrValue || null;
  if (input.setupFee !== undefined) client.setupFee = input.setupFee || null;
  if (input.expectedCloseDate !== undefined) client.expectedCloseDate = input.expectedCloseDate || null;
  if (input.lossReason !== undefined) client.lossReason = input.lossReason;
  if (input.lossNote !== undefined) client.lossNote = input.lossNote?.trim() || null;
  if (input.pipelineStage) client.pipelineStage = input.pipelineStage;

  await repo.save(client);

  if (input.pipelineStage && input.pipelineStage !== prevStage) {
    await dataSource.getRepository(LeadActivity).save(
      dataSource.getRepository(LeadActivity).create({
        clientId: client.id,
        authorUserId: input.actorUserId,
        type: ActivityType.STAGE_CHANGE,
        body: `Stage moved from ${prevStage} to ${input.pipelineStage}${input.lossReason ? ` (${input.lossReason})` : ""}.`,
      }),
    );
  }

  return client;
}

export async function mergeDuplicateLeads(input: { primaryClientId: number; duplicateClientId: number; actorUserId: number }) {
  if (input.primaryClientId === input.duplicateClientId) throw new Error("Select two different leads to merge.");
  const dataSource = await getDataSource();

  return dataSource.transaction(async (manager) => {
    const primary = await manager.getRepository(Client).findOneByOrFail({ id: input.primaryClientId });
    const duplicate = await manager.getRepository(Client).findOneByOrFail({ id: input.duplicateClientId });

    await manager.getRepository(Call).update({ clientId: duplicate.id }, { clientId: primary.id });
    await manager.getRepository(FollowUp).update({ clientId: duplicate.id }, { clientId: primary.id });
    await manager.getRepository(LeadActivity).update({ clientId: duplicate.id }, { clientId: primary.id });
    await manager.getRepository(ClientAssignment).update({ clientId: duplicate.id }, { clientId: primary.id });

    await manager.getRepository(Client).softDelete({ id: duplicate.id });

    await manager.getRepository(LeadActivity).save(
      manager.getRepository(LeadActivity).create({
        clientId: primary.id,
        authorUserId: input.actorUserId,
        type: ActivityType.MERGE,
        body: `Merged duplicate lead ${duplicate.displayName} (${duplicate.code} · ${duplicate.phone}) into this record.`,
      }),
    );

    await manager.getRepository(AuditLog).save(
      manager.getRepository(AuditLog).create({
        actorUserId: input.actorUserId,
        action: "lead.merge",
        resourceType: "Client",
        resourceId: primary.id,
        before: { duplicateId: duplicate.id, duplicateCode: duplicate.code },
        after: { primaryId: primary.id, primaryCode: primary.code },
      }),
    );

    return primary;
  });
}

export async function listLeadActivities(clientId: number) {
  const dataSource = await getDataSource();
  const rows = await dataSource
    .getRepository(LeadActivity)
    .createQueryBuilder("act")
    .leftJoinAndSelect("act.authorUser", "author")
    .where("act.clientId = :clientId", { clientId })
    .orderBy("act.pinned", "DESC")
    .addOrderBy("act.createdAt", "DESC")
    .limit(50)
    .getMany();

  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    body: row.body,
    pinned: row.pinned,
    author: row.authorUser.fullName,
    createdAt: row.createdAt.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
  }));
}

export async function addLeadActivity(input: { clientId: number; authorUserId: number; type: ActivityType; body: string; pinned?: boolean; metadata?: Record<string, unknown> | null }) {
  const dataSource = await getDataSource();
  const saved = await dataSource.getRepository(LeadActivity).save(
    dataSource.getRepository(LeadActivity).create({
      clientId: input.clientId,
      authorUserId: input.authorUserId,
      type: input.type,
      body: input.body.trim(),
      pinned: input.pinned ?? false,
      metadata: input.metadata ?? null,
    }),
  );

  // Detect @mentions by first name or email prefix
  const mentionMatches = input.body.match(/@([a-zA-Z0-9._-]+)/g);
  if (mentionMatches?.length) {
    const client = await dataSource.getRepository(Client).findOneBy({ id: input.clientId });
    const users = await dataSource.getRepository(User).find({ where: { active: true } });
    const mentionedIds = new Set<number>();
    for (const token of mentionMatches) {
      const handle = token.slice(1).toLowerCase();
      for (const u of users) {
        if (u.id === input.authorUserId) continue;
        if (u.fullName.toLowerCase().startsWith(handle) || u.email.toLowerCase().startsWith(handle)) {
          mentionedIds.add(u.id);
        }
      }
    }
    if (mentionedIds.size && client) {
      await notify(Array.from(mentionedIds), "team-activity", {
        title: `Mentioned on ${client.displayName}`,
        body: input.body.slice(0, 140),
        url: `/leads/${client.code}`,
      }).catch(() => {});
    }
  }

  return saved;
}

export async function togglePinActivity(activityId: number) {
  const dataSource = await getDataSource();
  const repo = dataSource.getRepository(LeadActivity);
  const row = await repo.findOneByOrFail({ id: activityId });
  row.pinned = !row.pinned;
  return repo.save(row);
}

export async function listCallPlaybooks() {
  const dataSource = await getDataSource();
  return dataSource.getRepository(CallPlaybook).find({ where: { active: true }, order: { category: "ASC", title: "ASC" } });
}

export async function listMessageTemplates(channel?: OutreachChannel) {
  const dataSource = await getDataSource();
  const where = channel ? { active: true, channel } : { active: true };
  const rows = await dataSource.getRepository(MessageTemplate).find({ where, order: { channel: "ASC", language: "ASC", name: "ASC" } });
  return rows.map((t) => ({
    id: t.id,
    name: t.name,
    channel: t.channel,
    language: t.language,
    subject: t.subject,
    body: t.body,
  }));
}

export async function saveMessageTemplate(input: { name: string; channel: OutreachChannel; language: TemplateLanguage; subject?: string | null; body: string }) {
  const dataSource = await getDataSource();
  return dataSource.getRepository(MessageTemplate).save(
    dataSource.getRepository(MessageTemplate).create({
      name: input.name.trim(),
      channel: input.channel,
      language: input.language,
      subject: input.subject?.trim() || null,
      body: input.body.trim(),
      active: true,
    }),
  );
}

export function interpolateTemplate(text: string, vars: { contactName: string; clinicName: string; repName: string; repPhone?: string }) {
  return text
    .replaceAll("{contact_name}", vars.contactName)
    .replaceAll("{clinic_name}", vars.clinicName && vars.clinicName !== "—" ? vars.clinicName : "your clinic")
    .replaceAll("{rep_name}", vars.repName)
    .replaceAll("{rep_phone}", vars.repPhone ?? "");
}

export async function sendDirectLeadEmail(input: { clientId: number; authorUserId: number; toEmail: string; subject: string; body: string }) {
  const react = createElement(
    "div",
    { style: { fontFamily: "sans-serif", lineHeight: "1.6", color: "#111" } },
    ...input.body.split("\n").map((line, index) => createElement("p", { key: index, style: { margin: "0 0 10px" } }, line)),
  );

  await sendEmail({ to: input.toEmail, subject: input.subject, react });
  await addLeadActivity({
    clientId: input.clientId,
    authorUserId: input.authorUserId,
    type: ActivityType.EMAIL,
    body: `Email sent to ${input.toEmail} — Subject: ${input.subject}\n${input.body.slice(0, 200)}`,
  });
  return true;
}

export async function deleteMessageTemplate(id: number) {
  const dataSource = await getDataSource();
  await dataSource.getRepository(MessageTemplate).delete({ id });
  return true;
}

export async function saveCallPlaybook(input: { title: string; category: string; script: string }) {
  const dataSource = await getDataSource();
  return dataSource.getRepository(CallPlaybook).save(
    dataSource.getRepository(CallPlaybook).create({
      title: input.title.trim(),
      category: input.category.trim() || "Objection",
      script: input.script.trim(),
      active: true,
    }),
  );
}

export async function deleteCallPlaybook(id: number) {
  const dataSource = await getDataSource();
  await dataSource.getRepository(CallPlaybook).delete({ id });
  return true;
}

export async function attachTagToClient(clientId: number, tagName: string) {
  const dataSource = await getDataSource();
  const clean = tagName.trim();
  if (!clean) throw new Error("Enter a tag name.");
  const tagRepo = dataSource.getRepository(Tag);
  let tag = await tagRepo.findOne({ where: { name: clean } });
  if (!tag) tag = await tagRepo.save(tagRepo.create({ name: clean, tone: "primary" }));

  const clientRepo = dataSource.getRepository(Client);
  const client = await clientRepo.findOneOrFail({ where: { id: clientId }, relations: { tags: true } });
  if (!client.tags.some((t) => t.id === tag.id)) {
    client.tags.push(tag);
    await clientRepo.save(client);
  }
  return tag;
}

export async function detachTagFromClient(clientId: number, tagId: number) {
  const dataSource = await getDataSource();
  const clientRepo = dataSource.getRepository(Client);
  const client = await clientRepo.findOneOrFail({ where: { id: clientId }, relations: { tags: true } });
  client.tags = client.tags.filter((t) => t.id !== tagId);
  await clientRepo.save(client);
  return true;
}

export async function saveRoutingRule(input: {
  name: string;
  strategy: RoutingStrategy;
  assigneeUserIds: number[];
  autoCreateFirstFollowUp: boolean;
}) {
  const dataSource = await getDataSource();
  return dataSource.getRepository(RoutingRule).save(
    dataSource.getRepository(RoutingRule).create({
      name: input.name.trim(),
      strategy: input.strategy,
      assigneeUserIds: input.assigneeUserIds,
      autoCreateFirstFollowUp: input.autoCreateFirstFollowUp,
      active: true,
    }),
  );
}

export async function deleteRoutingRule(id: number) {
  const dataSource = await getDataSource();
  await dataSource.getRepository(RoutingRule).delete({ id });
  return true;
}
