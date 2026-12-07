export const permissionCatalog = [
  { key: "dashboard:view", resource: "dashboard", action: "view", label: "View dashboard", group: "Dashboard" },
  { key: "dashboard:view_team_scope", resource: "dashboard", action: "view_team_scope", label: "View team-wide dashboard scope", group: "Dashboard" },
  { key: "leads:view", resource: "leads", action: "view", label: "View leads", group: "Leads" },
  { key: "leads:create", resource: "leads", action: "create", label: "Create leads", group: "Leads" },
  { key: "leads:edit", resource: "leads", action: "edit", label: "Edit lead details and clinic info", group: "Leads" },
  { key: "leads:import", resource: "leads", action: "import", label: "Bulk import leads", group: "Leads" },
  { key: "leads:reassign", resource: "leads", action: "reassign", label: "Reassign leads", group: "Leads" },
  { key: "leads:merge", resource: "leads", action: "merge", label: "Merge duplicate leads", group: "Leads" },
  { key: "leads:export", resource: "leads", action: "export", label: "Export leads to CSV", group: "Leads" },
  { key: "leads:view_assignment_history", resource: "leads", action: "view_assignment_history", label: "View assignment history", group: "Leads" },
  { key: "calls:log", resource: "calls", action: "log", label: "Log calls", group: "Calls" },
  { key: "calls:edit", resource: "calls", action: "edit", label: "Edit logged calls", group: "Calls" },
  { key: "calls:delete", resource: "calls", action: "delete", label: "Soft-delete logged calls", group: "Calls" },
  { key: "visits:view", resource: "visits", action: "view", label: "View field sales visits", group: "Visits" },
  { key: "visits:log", resource: "visits", action: "log", label: "Log in-person sales visits", group: "Visits" },
  { key: "visits:edit", resource: "visits", action: "edit", label: "Edit logged sales visits", group: "Visits" },
  { key: "visits:delete", resource: "visits", action: "delete", label: "Soft-delete logged sales visits", group: "Visits" },
  { key: "followups:view", resource: "followups", action: "view", label: "View follow-ups", group: "Follow-ups" },
  { key: "followups:view_team", resource: "followups", action: "view_team", label: "View team follow-ups", group: "Follow-ups" },
  { key: "followups:manage", resource: "followups", action: "manage", label: "Schedule, snooze, and complete follow-ups", group: "Follow-ups" },
  { key: "followups:reassign", resource: "followups", action: "reassign", label: "Reassign or bulk-reschedule follow-ups", group: "Follow-ups" },
  { key: "followups:manage_cadences", resource: "followups", action: "manage_cadences", label: "Manage follow-up cadence playbooks", group: "Follow-ups" },
  { key: "team:view", resource: "team", action: "view", label: "View team", group: "Team" },
  { key: "team:invite", resource: "team", action: "invite", label: "Invite teammates", group: "Team" },
  { key: "team:assign_role", resource: "team", action: "assign_role", label: "Change a teammate's role", group: "Team" },
  { key: "team:manage_assignments", resource: "team", action: "manage_assignments", label: "Manage a teammate's lead assignments", group: "Team" },
  { key: "team:deactivate_member", resource: "team", action: "deactivate_member", label: "Deactivate a teammate", group: "Team" },
  { key: "roles:manage", resource: "roles", action: "manage", label: "Manage roles and permissions", group: "Roles" },
  { key: "projects:view", resource: "projects", action: "view", label: "View projects", group: "Projects" },
  { key: "projects:create", resource: "projects", action: "create", label: "Create projects", group: "Projects" },
  { key: "projects:archive", resource: "projects", action: "archive", label: "Archive projects", group: "Projects" },
  { key: "campaigns:view", resource: "campaigns", action: "view", label: "View campaigns", group: "Campaigns" },
  { key: "campaigns:create", resource: "campaigns", action: "create", label: "Create campaigns", group: "Campaigns" },
  { key: "campaigns:manage_status", resource: "campaigns", action: "manage_status", label: "Pause, resume, or end campaigns", group: "Campaigns" },
  { key: "reports:view", resource: "reports", action: "view", label: "View reports", group: "Reports" },
  { key: "reports:view_team", resource: "reports", action: "view_team", label: "View team-wide reports", group: "Reports" },
  { key: "reports:export", resource: "reports", action: "export", label: "Export reports to CSV", group: "Reports" },
  { key: "kpi:manage_targets", resource: "kpi", action: "manage_targets", label: "Set KPI targets and templates", group: "Performance" },
  { key: "performance:view_team", resource: "performance", action: "view_team", label: "View team performance scorecards", group: "Performance" },
  { key: "coaching:manage", resource: "coaching", action: "manage", label: "Create and manage 1:1 coaching notes", group: "Performance" },
  { key: "commissions:manage", resource: "commissions", action: "manage", label: "Manage commission plans and tiers", group: "Performance" },
  { key: "templates:manage", resource: "templates", action: "manage", label: "Manage WhatsApp, Telegram, and Email templates", group: "Outreach" },
  { key: "playbooks:manage", resource: "playbooks", action: "manage", label: "Manage call scripts and objection playbooks", group: "Outreach" },
  { key: "routing:manage", resource: "routing", action: "manage", label: "Manage automated lead routing rules", group: "Automation" },
  { key: "webhooks:manage", resource: "webhooks", action: "manage", label: "Manage inbound lead webhooks", group: "Automation" },
  { key: "settings:manage_workspace", resource: "settings", action: "manage_workspace", label: "Manage workspace settings", group: "Governance" },
  { key: "audit:view", resource: "audit", action: "view", label: "View audit logs", group: "Governance" },
  { key: "audit:restore", resource: "audit", action: "restore", label: "Restore soft-deleted records", group: "Governance" },
  { key: "profile:edit_own", resource: "profile", action: "edit_own", label: "Edit own profile", group: "Self-service" },
  { key: "security:change_password_own", resource: "security", action: "change_password_own", label: "Change own password", group: "Self-service" },
  { key: "notifications:manage_own", resource: "notifications", action: "manage_own", label: "Manage own notification preferences", group: "Self-service" },
] as const;

export type PermissionKey = (typeof permissionCatalog)[number]["key"];

export type PermissionSet = "*" | PermissionKey[];

export function hasPermission(permissions: PermissionSet | undefined | null, key: PermissionKey): boolean {
  if (!permissions) return false;
  if (permissions === "*") return true;
  return permissions.includes(key);
}

export const administratorPermissionKeys: PermissionKey[] = permissionCatalog.map((permission) => permission.key);

export const salesManagerPermissionKeys: PermissionKey[] = permissionCatalog
  .map((permission) => permission.key)
  .filter((key) => !key.startsWith("team:") && key !== "roles:manage" && key !== "settings:manage_workspace" && key !== "audit:restore");

export const salesRepPermissionKeys: PermissionKey[] = [
  "dashboard:view",
  "leads:view",
  "leads:create",
  "leads:edit",
  "calls:log",
  "calls:edit",
  "visits:view",
  "visits:log",
  "visits:edit",
  "followups:view",
  "followups:manage",
  "campaigns:view",
  "reports:view",
  "profile:edit_own",
  "security:change_password_own",
  "notifications:manage_own",
];
