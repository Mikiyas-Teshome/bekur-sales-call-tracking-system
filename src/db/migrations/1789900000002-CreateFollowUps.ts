import { MigrationInterface, QueryRunner } from "typeorm";

const permissions = [
  { key: "followups:view", resource: "followups", action: "view", label: "View follow-ups", group: "Follow-ups", roles: ["administrator", "sales-manager", "sales-rep"] },
  { key: "followups:view_team", resource: "followups", action: "view_team", label: "View team follow-ups", group: "Follow-ups", roles: ["administrator", "sales-manager"] },
  { key: "followups:manage", resource: "followups", action: "manage", label: "Schedule, snooze, and complete follow-ups", group: "Follow-ups", roles: ["administrator", "sales-manager", "sales-rep"] },
  { key: "followups:reassign", resource: "followups", action: "reassign", label: "Reassign or bulk-reschedule follow-ups", group: "Follow-ups", roles: ["administrator", "sales-manager"] },
];

export class CreateFollowUps1789900000002 implements MigrationInterface {
  name = "CreateFollowUps1789900000002";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE "public"."follow_ups_type_enum" AS ENUM('Call', 'WhatsApp', 'Telegram', 'Demo', 'Proposal', 'On-Site Visit', 'Email')`);
    await queryRunner.query(`CREATE TYPE "public"."follow_ups_priority_enum" AS ENUM('Low', 'Normal', 'High', 'Urgent')`);
    await queryRunner.query(`CREATE TYPE "public"."follow_ups_status_enum" AS ENUM('Pending', 'Snoozed', 'Completed', 'Cancelled')`);

    await queryRunner.query(`
      CREATE TABLE "follow_ups" (
        "id" SERIAL NOT NULL,
        "clientId" integer NOT NULL,
        "assignedToUserId" integer NOT NULL,
        "createdByUserId" integer NOT NULL,
        "sourceCallId" integer,
        "completedByCallId" integer,
        "type" "public"."follow_ups_type_enum" NOT NULL DEFAULT 'Call',
        "priority" "public"."follow_ups_priority_enum" NOT NULL DEFAULT 'Normal',
        "status" "public"."follow_ups_status_enum" NOT NULL DEFAULT 'Pending',
        "dueDate" date NOT NULL,
        "dueTime" TIME,
        "dueAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "originalDueDate" date NOT NULL,
        "note" text,
        "completionNote" text,
        "snoozeCount" integer NOT NULL DEFAULT 0,
        "completedAt" TIMESTAMP WITH TIME ZONE,
        "completedByUserId" integer,
        "reminderSentAt" TIMESTAMP WITH TIME ZONE,
        "escalatedAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        CONSTRAINT "PK_follow_ups" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`CREATE INDEX "IDX_follow_ups_assignee_status_due" ON "follow_ups" ("assignedToUserId", "status", "dueDate")`);
    await queryRunner.query(`CREATE INDEX "IDX_follow_ups_client_status_due_at" ON "follow_ups" ("clientId", "status", "dueAt")`);
    await queryRunner.query(`CREATE INDEX "IDX_follow_ups_status_due_at" ON "follow_ups" ("status", "dueAt")`);

    await queryRunner.query(`ALTER TABLE "follow_ups" ADD CONSTRAINT "FK_follow_ups_client" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "follow_ups" ADD CONSTRAINT "FK_follow_ups_assignee" FOREIGN KEY ("assignedToUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "follow_ups" ADD CONSTRAINT "FK_follow_ups_creator" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "follow_ups" ADD CONSTRAINT "FK_follow_ups_source_call" FOREIGN KEY ("sourceCallId") REFERENCES "calls"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "follow_ups" ADD CONSTRAINT "FK_follow_ups_completed_call" FOREIGN KEY ("completedByCallId") REFERENCES "calls"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "follow_ups" ADD CONSTRAINT "FK_follow_ups_completed_by" FOREIGN KEY ("completedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);

    // Backfill latest open follow-up per active client from existing calls.nextFollowUpDate
    await queryRunner.query(`
      INSERT INTO "follow_ups" (
        "clientId",
        "assignedToUserId",
        "createdByUserId",
        "sourceCallId",
        "type",
        "priority",
        "status",
        "dueDate",
        "dueTime",
        "dueAt",
        "originalDueDate",
        "note"
      )
      SELECT DISTINCT ON (c."clientId")
        c."clientId",
        COALESCE(cl."currentAssignedUserId", c."loggedByUserId"),
        c."loggedByUserId",
        c."id",
        'Call'::"public"."follow_ups_type_enum",
        'Normal'::"public"."follow_ups_priority_enum",
        'Pending'::"public"."follow_ups_status_enum",
        c."nextFollowUpDate",
        NULL,
        ((c."nextFollowUpDate"::text || ' 18:00:00')::timestamp AT TIME ZONE 'Africa/Addis_Ababa'),
        c."nextFollowUpDate",
        c."outcomeNote"
      FROM "calls" c
      INNER JOIN "clients" cl ON cl."id" = c."clientId"
      WHERE c."deletedAt" IS NULL
        AND cl."deletedAt" IS NULL
        AND c."nextFollowUpDate" IS NOT NULL
        AND cl."pipelineStage" NOT IN ('Closed Won', 'Closed Lost', 'Unqualified', 'Do Not Contact')
      ORDER BY c."clientId", c."calledAt" DESC, c."id" DESC
    `);

    for (const permission of permissions) {
      await queryRunner.query(`INSERT INTO "permissions" ("key", "resource", "action", "label", "group") VALUES ($1, $2, $3, $4, $5) ON CONFLICT ("key") DO NOTHING`, [permission.key, permission.resource, permission.action, permission.label, permission.group]);
      for (const roleCode of permission.roles) {
        await queryRunner.query(
          `INSERT INTO "role_permissions" ("roleId", "permissionId")
           SELECT r.id, p.id FROM "roles" r, "permissions" p WHERE r.code = $1 AND p.key = $2
           ON CONFLICT DO NOTHING`,
          [roleCode, permission.key],
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const permission of permissions) {
      await queryRunner.query(`DELETE FROM "role_permissions" WHERE "permissionId" IN (SELECT id FROM "permissions" WHERE key = $1)`, [permission.key]);
      await queryRunner.query(`DELETE FROM "permissions" WHERE key = $1`, [permission.key]);
    }
    await queryRunner.query(`ALTER TABLE "follow_ups" DROP CONSTRAINT "FK_follow_ups_completed_by"`);
    await queryRunner.query(`ALTER TABLE "follow_ups" DROP CONSTRAINT "FK_follow_ups_completed_call"`);
    await queryRunner.query(`ALTER TABLE "follow_ups" DROP CONSTRAINT "FK_follow_ups_source_call"`);
    await queryRunner.query(`ALTER TABLE "follow_ups" DROP CONSTRAINT "FK_follow_ups_creator"`);
    await queryRunner.query(`ALTER TABLE "follow_ups" DROP CONSTRAINT "FK_follow_ups_assignee"`);
    await queryRunner.query(`ALTER TABLE "follow_ups" DROP CONSTRAINT "FK_follow_ups_client"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_follow_ups_status_due_at"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_follow_ups_client_status_due_at"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_follow_ups_assignee_status_due"`);
    await queryRunner.query(`DROP TABLE "follow_ups"`);
    await queryRunner.query(`DROP TYPE "public"."follow_ups_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."follow_ups_priority_enum"`);
    await queryRunner.query(`DROP TYPE "public"."follow_ups_type_enum"`);
  }
}

