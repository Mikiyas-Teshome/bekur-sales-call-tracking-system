import { MigrationInterface, QueryRunner } from "typeorm";
import { administratorPermissionKeys, permissionCatalog, salesManagerPermissionKeys, salesRepPermissionKeys } from "../../lib/permissions";

export class CreateFullSuiteSchema1789900000003 implements MigrationInterface {
  name = "CreateFullSuiteSchema1789900000003";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE "public"."kpi_targets_cadence_enum" AS ENUM('Daily', 'Weekly', 'Monthly', 'Quarterly')`);
    await queryRunner.query(`CREATE TYPE "public"."calls_direction_enum" AS ENUM('Outbound', 'Inbound')`);
    await queryRunner.query(`CREATE TYPE "public"."clients_clinictype_enum" AS ENUM('General Clinic', 'Dental Clinic', 'Specialty Clinic', 'Hospital', 'Pharmacy', 'Diagnostic Lab', 'Other')`);
    await queryRunner.query(`CREATE TYPE "public"."clients_priority_enum" AS ENUM('Hot', 'Warm', 'Cold')`);
    await queryRunner.query(`CREATE TYPE "public"."clients_lossreason_enum" AS ENUM('Price / Budget', 'Using Competitor', 'No Decision Maker', 'Timing / Not Ready', 'Missing Feature', 'Unresponsive', 'Other')`);
    await queryRunner.query(`CREATE TYPE "public"."lead_activities_type_enum" AS ENUM('Note', 'WhatsApp', 'Telegram', 'Email', 'Stage Change', 'Assignment', 'Merge')`);
    await queryRunner.query(`CREATE TYPE "public"."message_templates_channel_enum" AS ENUM('WhatsApp', 'Telegram', 'Email')`);
    await queryRunner.query(`CREATE TYPE "public"."message_templates_language_enum" AS ENUM('English', 'Amharic')`);
    await queryRunner.query(`CREATE TYPE "public"."routing_rules_strategy_enum" AS ENUM('Round Robin', 'Capacity')`);

    // Extend kpi_targets
    await queryRunner.query(`ALTER TABLE "kpi_targets" ALTER COLUMN "period" TYPE character varying(16)`);
    await queryRunner.query(`ALTER TABLE "kpi_targets" ADD "cadence" "public"."kpi_targets_cadence_enum" NOT NULL DEFAULT 'Monthly'`);
    await queryRunner.query(`ALTER TABLE "kpi_targets" ADD "proposalsTarget" integer NOT NULL DEFAULT 0`);
    await queryRunner.query(`ALTER TABLE "kpi_targets" ADD "followUpComplianceTarget" integer NOT NULL DEFAULT 85`);
    await queryRunner.query(`ALTER TABLE "kpi_targets" ADD "speedToLeadTargetMins" integer NOT NULL DEFAULT 30`);
    await queryRunner.query(`ALTER TABLE "kpi_targets" ADD "pipelineCoverageTarget" numeric(4,1) NOT NULL DEFAULT 3.0`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_kpi_targets_user_period"`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_kpi_targets_user_period_cadence" ON "kpi_targets" ("userId", "period", "cadence")`);

    // Extend calls
    await queryRunner.query(`ALTER TABLE "calls" ADD "durationSeconds" integer`);
    await queryRunner.query(`ALTER TABLE "calls" ADD "direction" "public"."calls_direction_enum" NOT NULL DEFAULT 'Outbound'`);
    await queryRunner.query(`ALTER TABLE "calls" ADD "editedAt" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "calls" ADD "editedByUserId" integer`);

    // Extend clients
    await queryRunner.query(`ALTER TABLE "clients" ADD "clinicType" "public"."clients_clinictype_enum"`);
    await queryRunner.query(`ALTER TABLE "clients" ADD "branchCount" integer`);
    await queryRunner.query(`ALTER TABLE "clients" ADD "city" character varying`);
    await queryRunner.query(`ALTER TABLE "clients" ADD "subCity" character varying`);
    await queryRunner.query(`ALTER TABLE "clients" ADD "currentSoftware" character varying`);
    await queryRunner.query(`ALTER TABLE "clients" ADD "priority" "public"."clients_priority_enum" NOT NULL DEFAULT 'Warm'`);
    await queryRunner.query(`ALTER TABLE "clients" ADD "expectedDealValue" numeric(12,2)`);
    await queryRunner.query(`ALTER TABLE "clients" ADD "mrrValue" numeric(12,2)`);
    await queryRunner.query(`ALTER TABLE "clients" ADD "setupFee" numeric(12,2)`);
    await queryRunner.query(`ALTER TABLE "clients" ADD "expectedCloseDate" date`);
    await queryRunner.query(`ALTER TABLE "clients" ADD "lossReason" "public"."clients_lossreason_enum"`);
    await queryRunner.query(`ALTER TABLE "clients" ADD "lossNote" text`);
    await queryRunner.query(`ALTER TABLE "clients" ADD "firstContactAt" TIMESTAMP WITH TIME ZONE`);

    // Backfill firstContactAt from earliest call
    await queryRunner.query(`
      UPDATE "clients" cl
      SET "firstContactAt" = sub."minCalledAt"
      FROM (
        SELECT "clientId", MIN("calledAt") AS "minCalledAt"
        FROM "calls"
        WHERE "deletedAt" IS NULL
        GROUP BY "clientId"
      ) sub
      WHERE cl."id" = sub."clientId" AND cl."firstContactAt" IS NULL
    `);

    // Create kpi_target_templates
    await queryRunner.query(`
      CREATE TABLE "kpi_target_templates" (
        "id" SERIAL NOT NULL,
        "name" character varying NOT NULL,
        "roleCode" character varying,
        "cadence" "public"."kpi_targets_cadence_enum" NOT NULL DEFAULT 'Monthly',
        "callsTarget" integer NOT NULL DEFAULT 0,
        "contactsTarget" integer NOT NULL DEFAULT 0,
        "demosTarget" integer NOT NULL DEFAULT 0,
        "proposalsTarget" integer NOT NULL DEFAULT 0,
        "dealsWonTarget" integer NOT NULL DEFAULT 0,
        "revenueTarget" numeric(12,2) NOT NULL DEFAULT 0,
        "followUpComplianceTarget" integer NOT NULL DEFAULT 85,
        "speedToLeadTargetMins" integer NOT NULL DEFAULT 30,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_kpi_target_templates_name" UNIQUE ("name"),
        CONSTRAINT "PK_kpi_target_templates" PRIMARY KEY ("id")
      )
    `);

    // Create commission_plans
    await queryRunner.query(`
      CREATE TABLE "commission_plans" (
        "id" SERIAL NOT NULL,
        "name" character varying NOT NULL,
        "isDefault" boolean NOT NULL DEFAULT false,
        "perDemoBonus" numeric(10,2) NOT NULL DEFAULT 0,
        "tiers" jsonb NOT NULL DEFAULT '[]',
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_commission_plans_name" UNIQUE ("name"),
        CONSTRAINT "PK_commission_plans" PRIMARY KEY ("id")
      )
    `);

    // Create coaching_notes
    await queryRunner.query(`
      CREATE TABLE "coaching_notes" (
        "id" SERIAL NOT NULL,
        "repUserId" integer NOT NULL,
        "authorUserId" integer NOT NULL,
        "period" character varying(16) NOT NULL,
        "title" character varying NOT NULL,
        "body" text NOT NULL,
        "actionItem" text,
        "acknowledgedAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_coaching_notes" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_coaching_notes_rep_period" ON "coaching_notes" ("repUserId", "period")`);
    await queryRunner.query(`ALTER TABLE "coaching_notes" ADD CONSTRAINT "FK_coaching_notes_rep" FOREIGN KEY ("repUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "coaching_notes" ADD CONSTRAINT "FK_coaching_notes_author" FOREIGN KEY ("authorUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);

    // Create follow_up_cadences
    await queryRunner.query(`
      CREATE TABLE "follow_up_cadences" (
        "id" SERIAL NOT NULL,
        "name" character varying NOT NULL,
        "description" text,
        "active" boolean NOT NULL DEFAULT true,
        "steps" jsonb NOT NULL DEFAULT '[]',
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_follow_up_cadences_name" UNIQUE ("name"),
        CONSTRAINT "PK_follow_up_cadences" PRIMARY KEY ("id")
      )
    `);

    // Create tags + client_tags
    await queryRunner.query(`
      CREATE TABLE "tags" (
        "id" SERIAL NOT NULL,
        "name" character varying NOT NULL,
        "tone" character varying NOT NULL DEFAULT 'primary',
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_tags_name" UNIQUE ("name"),
        CONSTRAINT "PK_tags" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "client_tags" (
        "clientId" integer NOT NULL,
        "tagId" integer NOT NULL,
        CONSTRAINT "PK_client_tags" PRIMARY KEY ("clientId", "tagId")
      )
    `);
    await queryRunner.query(`ALTER TABLE "client_tags" ADD CONSTRAINT "FK_client_tags_client" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
    await queryRunner.query(`ALTER TABLE "client_tags" ADD CONSTRAINT "FK_client_tags_tag" FOREIGN KEY ("tagId") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE`);

    // Create lead_activities
    await queryRunner.query(`
      CREATE TABLE "lead_activities" (
        "id" SERIAL NOT NULL,
        "clientId" integer NOT NULL,
        "authorUserId" integer NOT NULL,
        "type" "public"."lead_activities_type_enum" NOT NULL DEFAULT 'Note',
        "body" text NOT NULL,
        "pinned" boolean NOT NULL DEFAULT false,
        "metadata" jsonb,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_lead_activities" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_lead_activities_client_created" ON "lead_activities" ("clientId", "createdAt")`);
    await queryRunner.query(`ALTER TABLE "lead_activities" ADD CONSTRAINT "FK_lead_activities_client" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "lead_activities" ADD CONSTRAINT "FK_lead_activities_author" FOREIGN KEY ("authorUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);

    // Create call_playbooks
    await queryRunner.query(`
      CREATE TABLE "call_playbooks" (
        "id" SERIAL NOT NULL,
        "title" character varying NOT NULL,
        "category" character varying NOT NULL DEFAULT 'Objection',
        "script" text NOT NULL,
        "active" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_call_playbooks" PRIMARY KEY ("id")
      )
    `);

    // Create message_templates
    await queryRunner.query(`
      CREATE TABLE "message_templates" (
        "id" SERIAL NOT NULL,
        "name" character varying NOT NULL,
        "channel" "public"."message_templates_channel_enum" NOT NULL DEFAULT 'WhatsApp',
        "language" "public"."message_templates_language_enum" NOT NULL DEFAULT 'English',
        "subject" character varying,
        "body" text NOT NULL,
        "active" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_message_templates" PRIMARY KEY ("id")
      )
    `);

    // Create routing_rules
    await queryRunner.query(`
      CREATE TABLE "routing_rules" (
        "id" SERIAL NOT NULL,
        "name" character varying NOT NULL,
        "projectId" integer,
        "campaignId" integer,
        "strategy" "public"."routing_rules_strategy_enum" NOT NULL DEFAULT 'Round Robin',
        "assigneeUserIds" jsonb NOT NULL DEFAULT '[]',
        "lastAssignedIndex" integer NOT NULL DEFAULT 0,
        "autoCreateFirstFollowUp" boolean NOT NULL DEFAULT true,
        "active" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_routing_rules" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`ALTER TABLE "routing_rules" ADD CONSTRAINT "FK_routing_rules_project" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "routing_rules" ADD CONSTRAINT "FK_routing_rules_campaign" FOREIGN KEY ("campaignId") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);

    // Create workspace_settings
    await queryRunner.query(`
      CREATE TABLE "workspace_settings" (
        "id" SERIAL NOT NULL,
        "currency" character varying NOT NULL DEFAULT 'ETB',
        "timezone" character varying NOT NULL DEFAULT 'Africa/Addis_Ababa',
        "workingDays" jsonb NOT NULL DEFAULT '[1,2,3,4,5,6]',
        "workStartTime" character varying NOT NULL DEFAULT '08:30',
        "workEndTime" character varying NOT NULL DEFAULT '17:30',
        "speedToLeadSlaMins" integer NOT NULL DEFAULT 30,
        "staleLeadDays" integer NOT NULL DEFAULT 14,
        "overdueEscalationDays" integer NOT NULL DEFAULT 3,
        "snoozeEscalationThreshold" integer NOT NULL DEFAULT 3,
        "stageProbabilities" jsonb NOT NULL DEFAULT '{"Qualified":25,"Demo Scheduled":40,"Demo Completed":55,"Proposal Sent":70,"Negotiation":85}',
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_workspace_settings" PRIMARY KEY ("id")
      )
    `);

    // Seed defaults: workspace settings, commission plan, target templates, follow-up cadences, playbooks, and EN/AM outreach templates
    await queryRunner.query(`INSERT INTO "workspace_settings" ("currency", "timezone") VALUES ('ETB', 'Africa/Addis_Ababa')`);
    await queryRunner.query(
      `INSERT INTO "commission_plans" ("name", "isDefault", "perDemoBonus", "tiers") VALUES ($1, true, 500, $2)`,
      ["Standard Clinic SaaS Plan", JSON.stringify([{ minAttainmentPct: 0, ratePct: 5 }, { minAttainmentPct: 100, ratePct: 8 }, { minAttainmentPct: 125, ratePct: 10 }])],
    );
    await queryRunner.query(
      `INSERT INTO "kpi_target_templates" ("name", "roleCode", "cadence", "callsTarget", "contactsTarget", "demosTarget", "proposalsTarget", "dealsWonTarget", "revenueTarget", "followUpComplianceTarget", "speedToLeadTargetMins")
       VALUES
       ('Sales Rep Monthly Standard', 'sales-rep', 'Monthly', 400, 140, 20, 12, 5, 250000, 85, 30),
       ('Senior Closer Monthly', 'sales-manager', 'Monthly', 250, 100, 25, 18, 8, 450000, 90, 20)`,
    );
    await queryRunner.query(
      `INSERT INTO "follow_up_cadences" ("name", "description", "steps") VALUES
       ($1, $2, $3),
       ($4, $5, $6)`,
      [
        "New Lead 5-Day Chase",
        "Structured 4-touch cadence for unresponsive new clinic leads.",
        JSON.stringify([
          { dayOffset: 0, type: "Call", priority: "High", note: "First contact call — introduce Bekur Clinic Management" },
          { dayOffset: 1, type: "WhatsApp", priority: "Normal", note: "Send short WhatsApp intro with 2-minute overview" },
          { dayOffset: 3, type: "Call", priority: "Normal", note: "Second call attempt — offer quick 15-min live demo" },
          { dayOffset: 5, type: "WhatsApp", priority: "Low", note: "Final check-in before moving to nurturing" },
        ]),
        "Post-Demo Closing Cadence",
        "Keep momentum high after a completed product demo.",
        JSON.stringify([
          { dayOffset: 1, type: "Proposal", priority: "High", note: "Send tailored clinic pricing proposal" },
          { dayOffset: 3, type: "Call", priority: "High", note: "Walk through pricing and answer owner questions" },
          { dayOffset: 6, type: "WhatsApp", priority: "Normal", note: "Confirm onboarding date and implementation checklist" },
        ]),
      ],
    );
    await queryRunner.query(
      `INSERT INTO "call_playbooks" ("title", "category", "script") VALUES
       ('Too expensive / budget concern', 'Objection', 'Acknowledge budget, then frame ROI: most clinics recover the monthly fee in week 1 by stopping billing leakage, speeding up patient intake, and reducing manual card-room work. Offer starter package or quarterly plan.'),
       ('Already using paper or Excel', 'Objection', 'Paper works until patient files get lost or you open a second branch. Ask: How long does it take to pull a returning patient history or daily revenue summary? Offer a 10-minute side-by-side demo.'),
       ('Need to ask the clinic owner', 'Objection', 'Great — let us book a brief 15-minute walkthrough with both you and the owner so you do not have to explain every module yourself. Does tomorrow at 10 AM or 3 PM work?')`,
    );
    await queryRunner.query(
      `INSERT INTO "message_templates" ("name", "channel", "language", "subject", "body") VALUES
       ('Missed Call Intro (EN)', 'WhatsApp', 'English', NULL, 'Hello {contact_name}, this is {rep_name} from Bekur. I just tried calling regarding {clinic_name}. We help clinics modernize patient records, billing, and lab workflows. When is a good time for a quick 5-minute chat?'),
       ('Missed Call Intro (AM)', 'WhatsApp', 'Amharic', NULL, 'ሰላም {contact_name}፣ ከበኩር {rep_name} ነኝ። ስለ {clinic_name} ለማነጋገር ደውዬ ነበር። የክሊኒክ ታካሚ መዝገብ እና ሂሳብ ስርዓትን ለማዘመን እንረዳለን። መቼ ብደውልልዎ ይመችዎታል?'),
       ('Demo Confirmation (EN)', 'WhatsApp', 'English', NULL, 'Hi {contact_name}, confirming our Bekur Clinic Management demo for {clinic_name}. Looking forward to showing you how we streamline reception, EMR, and billing! — {rep_name}'),
       ('Proposal Follow-Up Email', 'Email', 'English', 'Bekur Clinic Management Proposal for {clinic_name}', 'Hello {contact_name},\n\nThank you for your time speaking with us about {clinic_name}. As discussed, Bekur streamlines patient registration, EMR, pharmacy/lab integration, and daily financial reporting.\n\nPlease reply with any questions or a convenient time to finalize onboarding.\n\nBest regards,\n{rep_name}')`,
    );

    // Sync full permission catalog
    for (const permission of permissionCatalog) {
      await queryRunner.query(
        `INSERT INTO "permissions" ("key", "resource", "action", "label", "group") VALUES ($1, $2, $3, $4, $5) ON CONFLICT ("key") DO NOTHING`,
        [permission.key, permission.resource, permission.action, permission.label, permission.group],
      );
    }
    const roleGrants: { roleCode: string; keys: string[] }[] = [
      { roleCode: "administrator", keys: administratorPermissionKeys },
      { roleCode: "sales-manager", keys: salesManagerPermissionKeys },
      { roleCode: "sales-rep", keys: salesRepPermissionKeys },
    ];
    for (const grant of roleGrants) {
      for (const key of grant.keys) {
        await queryRunner.query(
          `INSERT INTO "role_permissions" ("roleId", "permissionId")
           SELECT r.id, p.id FROM "roles" r, "permissions" p WHERE r.code = $1 AND p.key = $2
           ON CONFLICT DO NOTHING`,
          [grant.roleCode, key],
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "workspace_settings"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "routing_rules"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "message_templates"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "call_playbooks"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "lead_activities"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "client_tags"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "tags"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "follow_up_cadences"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "coaching_notes"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "commission_plans"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "kpi_target_templates"`);
    await queryRunner.query(`ALTER TABLE "clients" DROP COLUMN IF EXISTS "firstContactAt", DROP COLUMN IF EXISTS "lossNote", DROP COLUMN IF EXISTS "lossReason", DROP COLUMN IF EXISTS "expectedCloseDate", DROP COLUMN IF EXISTS "setupFee", DROP COLUMN IF EXISTS "mrrValue", DROP COLUMN IF EXISTS "expectedDealValue", DROP COLUMN IF EXISTS "priority", DROP COLUMN IF EXISTS "currentSoftware", DROP COLUMN IF EXISTS "subCity", DROP COLUMN IF EXISTS "city", DROP COLUMN IF EXISTS "branchCount", DROP COLUMN IF EXISTS "clinicType"`);
    await queryRunner.query(`ALTER TABLE "calls" DROP COLUMN IF EXISTS "editedByUserId", DROP COLUMN IF EXISTS "editedAt", DROP COLUMN IF EXISTS "direction", DROP COLUMN IF EXISTS "durationSeconds"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_kpi_targets_user_period_cadence"`);
    await queryRunner.query(`ALTER TABLE "kpi_targets" DROP COLUMN IF EXISTS "pipelineCoverageTarget", DROP COLUMN IF EXISTS "speedToLeadTargetMins", DROP COLUMN IF EXISTS "followUpComplianceTarget", DROP COLUMN IF EXISTS "proposalsTarget", DROP COLUMN IF EXISTS "cadence"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."routing_rules_strategy_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."message_templates_language_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."message_templates_channel_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."lead_activities_type_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."clients_lossreason_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."clients_priority_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."clients_clinictype_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."calls_direction_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."kpi_targets_cadence_enum"`);
  }
}

