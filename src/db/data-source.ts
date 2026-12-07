import "reflect-metadata";
import "pg";
import { DataSource } from "typeorm";
import {
  AuditLog,
  AuthToken,
  Call,
  CallPlaybook,
  Campaign,
  Client,
  ClientAssignment,
  CoachingNote,
  CommissionPlan,
  DeviceToken,
  FollowUp,
  FollowUpCadence,
  KpiTarget,
  KpiTargetTemplate,
  LeadActivity,
  MessageTemplate,
  NotificationPreference,
  Permission,
  Project,
  Role,
  RoutingRule,
  SalesVisit,
  Tag,
  User,
  UserNotification,
  WorkspaceSettings,
} from "../entities";

function requireEnv(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

function normalizeConnectionUrl(value: string) {
  if (!value) return value;

  try {
    const parsed = new URL(value);
    const params = new URLSearchParams(parsed.search);
    for (const key of ["sslmode", "channel_binding"]) {
      params.delete(key);
    }
    parsed.search = params.toString();
    return parsed.toString();
  } catch {
    return value.replace(/[?&](sslmode|channel_binding)=[^&]+/g, "");
  }
}

let appDataSource: DataSource | null = null;
let initialization: Promise<DataSource> | null = null;

function createDataSource() {
  const connectionUrl = normalizeConnectionUrl(requireEnv("DATABASE_URL_POOLED"));
  const isLocalConnection = /localhost|127\.0\.0\.1/.test(connectionUrl);

  return new DataSource({
    type: "postgres",
    url: connectionUrl,
    ssl: isLocalConnection ? false : { rejectUnauthorized: false },
    entities: [
      User,
      Role,
      Permission,
      Project,
      Campaign,
      Client,
      ClientAssignment,
      Call,
      SalesVisit,
      CallPlaybook,
      FollowUp,
      FollowUpCadence,
      Tag,
      LeadActivity,
      MessageTemplate,
      RoutingRule,
      WorkspaceSettings,
      AuditLog,
      AuthToken,
      DeviceToken,
      NotificationPreference,
      UserNotification,
      KpiTarget,
      KpiTargetTemplate,
      CommissionPlan,
      CoachingNote,
    ],
    synchronize: false,
    logging: false,
  });
}

export function getDataSource() {
  if (!appDataSource) appDataSource = createDataSource();
  if (appDataSource.isInitialized) return Promise.resolve(appDataSource);
  if (!initialization) initialization = appDataSource.initialize();
  return initialization;
}
