import { SettingsWorkspace } from "@/features/settings/components/settings-workspace";
import { hasPermission } from "@/lib/permissions";
import { requireUser } from "@/lib/require-user";
import { getProfile } from "@/services/profile.service";
import { listNotificationPreferences } from "@/services/notifications.service";
import { getWorkspaceSettings } from "@/services/governance.service";
import { listCallPlaybooks, listMessageTemplates } from "@/services/suite-ops.service";
import { listRoutingRules } from "@/services/automation.service";
import { listActiveUsersForSelect } from "@/services/team.service";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  const canManageWorkspace = hasPermission(user.permissions, "settings:manage_workspace");
  const canManageOps =
    hasPermission(user.permissions, "templates:manage") ||
    hasPermission(user.permissions, "playbooks:manage") ||
    hasPermission(user.permissions, "routing:manage");

  const [profile, notificationPreferences, workspaceSettings, templates, playbooks, routingRules, reps] = await Promise.all([
    getProfile(user.id),
    listNotificationPreferences(user.id),
    canManageWorkspace ? getWorkspaceSettings() : Promise.resolve(null),
    canManageOps ? listMessageTemplates() : Promise.resolve([]),
    canManageOps ? listCallPlaybooks() : Promise.resolve([]),
    canManageOps ? listRoutingRules() : Promise.resolve([]),
    canManageOps ? listActiveUsersForSelect() : Promise.resolve([]),
  ]);

  return (
    <SettingsWorkspace
      profile={profile}
      notificationPreferences={notificationPreferences}
      workspaceSettings={
        workspaceSettings
          ? {
              currency: workspaceSettings.currency,
              timezone: workspaceSettings.timezone,
              workingDays: workspaceSettings.workingDays,
              workStartTime: workspaceSettings.workStartTime,
              workEndTime: workspaceSettings.workEndTime,
              speedToLeadSlaMins: workspaceSettings.speedToLeadSlaMins,
              staleLeadDays: workspaceSettings.staleLeadDays,
              overdueEscalationDays: workspaceSettings.overdueEscalationDays,
              snoozeEscalationThreshold: workspaceSettings.snoozeEscalationThreshold,
            }
          : null
      }
      operationsAdmin={
        canManageOps
          ? {
              templates,
              playbooks: playbooks.map((p) => ({ id: p.id, title: p.title, category: p.category, script: p.script })),
              routingRules: routingRules.map((r) => ({
                id: r.id,
                name: r.name,
                strategy: r.strategy,
                assigneeUserIds: r.assigneeUserIds,
                autoCreateFirstFollowUp: r.autoCreateFirstFollowUp,
              })),
              reps: reps.map((r) => ({ id: r.id, name: r.name })),
            }
          : null
      }
    />
  );
}
