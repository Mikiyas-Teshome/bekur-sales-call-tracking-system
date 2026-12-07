import { MigrationInterface, QueryRunner } from "typeorm";
import { administratorPermissionKeys, permissionCatalog, salesManagerPermissionKeys, salesRepPermissionKeys } from "../../lib/permissions";

export class CreateSalesVisitsAndFieldLeads1789900000004 implements MigrationInterface {
  name = "CreateSalesVisitsAndFieldLeads1789900000004";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE "public"."clients_leadsource_enum" AS ENUM('Campaign', 'Field Walk-in', 'Field Referral', 'Event / Expo', 'Partner', 'Inbound')`);
    await queryRunner.query(`CREATE TYPE "public"."sales_visits_visittype_enum" AS ENUM('Cold Walk-in', 'Scheduled Visit', 'Follow-up Visit', 'On-Site Demo', 'Contract / Closing')`);
    await queryRunner.query(
      `CREATE TYPE "public"."sales_visits_outcome_enum" AS ENUM(
        'Met - Interested',
        'Met - Demo Given',
        'Met - Proposal Handed Over',
        'Met - Follow-up Scheduled',
        'Met - Not Now',
        'Met - Using Competitor',
        'Met - Not Interested',
        'Met Gatekeeper Only',
        'Decision Maker Absent',
        'Left Materials / Brochure',
        'Clinic Closed / Relocated',
        'Wrong Address',
        'Converted / Sale',
        'Do Not Visit'
      )`,
    );

    // Extend clients for field leads
    await queryRunner.query(`ALTER TABLE "clients" ADD "leadSource" "public"."clients_leadsource_enum" NOT NULL DEFAULT 'Campaign'`);
    await queryRunner.query(`ALTER TABLE "clients" ALTER COLUMN "campaignId" DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE "clients" ADD "projectId" integer`);
    await queryRunner.query(`ALTER TABLE "clients" ADD "address" text`);
    await queryRunner.query(`ALTER TABLE "clients" ADD "landmark" character varying`);
    await queryRunner.query(`ALTER TABLE "clients" ADD "latitude" numeric(10,7)`);
    await queryRunner.query(`ALTER TABLE "clients" ADD "longitude" numeric(10,7)`);
    await queryRunner.query(`ALTER TABLE "clients" ADD CONSTRAINT "FK_clients_project" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);

    // Backfill client.projectId from campaign.projectId where null
    await queryRunner.query(`
      UPDATE "clients" cl
      SET "projectId" = c."projectId"
      FROM "campaigns" c
      WHERE cl."campaignId" = c."id" AND cl."projectId" IS NULL
    `);

    // Allow nullable campaignId/projectId on calls for field walk-in leads
    await queryRunner.query(`ALTER TABLE "calls" ALTER COLUMN "campaignId" DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE "calls" ALTER COLUMN "projectId" DROP NOT NULL`);

    // Create sales_visits
    await queryRunner.query(`
      CREATE TABLE "sales_visits" (
        "id" SERIAL NOT NULL,
        "clientId" integer NOT NULL,
        "visitedByUserId" integer NOT NULL,
        "campaignId" integer,
        "projectId" integer,
        "visitType" "public"."sales_visits_visittype_enum" NOT NULL DEFAULT 'Cold Walk-in',
        "visitedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "outcome" "public"."sales_visits_outcome_enum" NOT NULL,
        "outcomeNote" text,
        "pipelineStageAfter" "public"."clients_pipelinestage_enum" NOT NULL,
        "dealValue" numeric(12,2),
        "contactPersonMet" character varying,
        "decisionMakerMet" boolean NOT NULL DEFAULT false,
        "competitorObserved" character varying,
        "materialsLeft" character varying,
        "locationAddress" character varying,
        "checkInLat" numeric(10,7),
        "checkInLng" numeric(10,7),
        "checkInAccuracyMeters" integer,
        "durationMinutes" integer,
        "nextFollowUpDate" date,
        "editedAt" TIMESTAMP WITH TIME ZONE,
        "editedByUserId" integer,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        CONSTRAINT "PK_sales_visits" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_sales_visits_client_visited_at" ON "sales_visits" ("clientId", "visitedAt")`);
    await queryRunner.query(`CREATE INDEX "IDX_sales_visits_user_visited_at" ON "sales_visits" ("visitedByUserId", "visitedAt")`);
    await queryRunner.query(`ALTER TABLE "sales_visits" ADD CONSTRAINT "FK_sales_visits_client" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "sales_visits" ADD CONSTRAINT "FK_sales_visits_user" FOREIGN KEY ("visitedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "sales_visits" ADD CONSTRAINT "FK_sales_visits_campaign" FOREIGN KEY ("campaignId") REFERENCES "campaigns"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "sales_visits" ADD CONSTRAINT "FK_sales_visits_project" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);

    // Link follow_ups to sales_visits
    await queryRunner.query(`ALTER TABLE "follow_ups" ADD "sourceVisitId" integer`);
    await queryRunner.query(`ALTER TABLE "follow_ups" ADD "completedByVisitId" integer`);
    await queryRunner.query(`ALTER TABLE "follow_ups" ADD CONSTRAINT "FK_follow_ups_source_visit" FOREIGN KEY ("sourceVisitId") REFERENCES "sales_visits"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "follow_ups" ADD CONSTRAINT "FK_follow_ups_completed_visit" FOREIGN KEY ("completedByVisitId") REFERENCES "sales_visits"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);

    // Extend kpi_targets and workspace_settings
    await queryRunner.query(`ALTER TABLE "kpi_targets" ADD "visitsTarget" integer NOT NULL DEFAULT 0`);
    await queryRunner.query(`ALTER TABLE "workspace_settings" ADD "requireGpsOnVisit" boolean NOT NULL DEFAULT false`);

    // Sync permission catalog for visits:*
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
    await queryRunner.query(`ALTER TABLE "workspace_settings" DROP COLUMN IF EXISTS "requireGpsOnVisit"`);
    await queryRunner.query(`ALTER TABLE "kpi_targets" DROP COLUMN IF EXISTS "visitsTarget"`);
    await queryRunner.query(`ALTER TABLE "follow_ups" DROP CONSTRAINT IF EXISTS "FK_follow_ups_completed_visit"`);
    await queryRunner.query(`ALTER TABLE "follow_ups" DROP CONSTRAINT IF EXISTS "FK_follow_ups_source_visit"`);
    await queryRunner.query(`ALTER TABLE "follow_ups" DROP COLUMN IF EXISTS "completedByVisitId", DROP COLUMN IF EXISTS "sourceVisitId"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "sales_visits"`);
    await queryRunner.query(`ALTER TABLE "calls" ALTER COLUMN "projectId" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "calls" ALTER COLUMN "campaignId" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "clients" DROP CONSTRAINT IF EXISTS "FK_clients_project"`);
    await queryRunner.query(`ALTER TABLE "clients" DROP COLUMN IF EXISTS "longitude", DROP COLUMN IF EXISTS "latitude", DROP COLUMN IF EXISTS "landmark", DROP COLUMN IF EXISTS "address", DROP COLUMN IF EXISTS "projectId", DROP COLUMN IF EXISTS "leadSource"`);
    await queryRunner.query(`ALTER TABLE "clients" ALTER COLUMN "campaignId" SET NOT NULL`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."sales_visits_outcome_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."sales_visits_visittype_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."clients_leadsource_enum"`);
  }
}
