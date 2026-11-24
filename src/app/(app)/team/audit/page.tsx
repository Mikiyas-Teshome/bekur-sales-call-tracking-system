import { RoleGate } from "@/components/shared/role-gate";
import { AuditWorkspace } from "@/features/team/audit-workspace";
import { listAuditLogs, listDeletedRecords } from "@/services/governance.service";

export const dynamic = "force-dynamic";

export default async function AuditPage() {
  const [logs, deleted] = await Promise.all([listAuditLogs(100), listDeletedRecords()]);
  return (
    <RoleGate permission="audit:view">
      <AuditWorkspace logs={logs} deleted={deleted} />
    </RoleGate>
  );
}

