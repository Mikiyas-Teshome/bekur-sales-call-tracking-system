"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, History, RotateCcw, Trash2 } from "lucide-react";
import { Surface, SurfaceHeader, SurfaceTitle } from "@/components/shared/surface";
import { chipClass, softPillClass, toneChipClasses } from "@/components/shared/pill";
import { useRolePreview } from "@/components/shared/role-preview";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { restoreRecordAction } from "@/actions/governance";

type AuditRow = {
  id: number;
  actor: string;
  action: string;
  resourceType: string;
  resourceId: number;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  createdAt: string;
};

type DeletedSet = {
  clients: { id: number; label: string; detail: string; deletedAt: string }[];
  calls: { id: number; label: string; detail: string; deletedAt: string }[];
  followUps: { id: number; label: string; detail: string; deletedAt: string }[];
};

export function AuditWorkspace({ logs, deleted }: { logs: AuditRow[]; deleted: DeletedSet }) {
  const { effectivePermissions } = useRolePreview();
  const canRestore = hasPermission(effectivePermissions, "audit:restore");
  const [tab, setTab] = useState<"audit" | "recycle">("audit");
  const [search, setSearch] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const filteredLogs = logs.filter((log) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return log.actor.toLowerCase().includes(q) || log.action.toLowerCase().includes(q) || log.resourceType.toLowerCase().includes(q);
  });

  const restore = (kind: "client" | "call" | "followup", id: number) => {
    startTransition(async () => {
      await restoreRecordAction({ kind, id });
      router.refresh();
    });
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-full bg-muted p-1">
          <button type="button" onClick={() => setTab("audit")} className={cn("inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold", tab === "audit" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground")}>
            <History className="size-3.5" />
            Audit Logs ({logs.length})
          </button>
          <button type="button" onClick={() => setTab("recycle")} className={cn("inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold", tab === "recycle" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground")}>
            <Trash2 className="size-3.5" />
            Recycle Bin ({deleted.clients.length + deleted.calls.length + deleted.followUps.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            const link = document.createElement("a");
            link.href = "/api/exports/audit-logs";
            link.download = "bekur-audit-logs.csv";
            link.click();
          }}
          className={cn(softPillClass, "h-10 px-4 text-xs")}
        >
          <Download className="size-3.5" />
          Export CSV
        </button>
      </div>

      {tab === "audit" ? (
        <Surface>
          <SurfaceHeader>
            <div>
              <SurfaceTitle>Governance Audit Log</SurfaceTitle>
              <p className="mt-1 text-xs text-muted-foreground">Every admin change, target update, call edit/deletion, and lead merge.</p>
            </div>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by actor or action…"
              className="h-10 w-64 rounded-full border border-input bg-background px-4 text-xs outline-none"
            />
          </SurfaceHeader>
          <div className="mt-4 divide-y divide-border">
            {filteredLogs.map((log) => (
              <div key={log.id} className="py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn(chipClass, "h-6 px-2 text-[11px]", toneChipClasses.primary)}>{log.action}</span>
                    <span className="text-sm font-bold">{log.actor}</span>
                    <span className="text-xs text-muted-foreground">
                      {log.resourceType} #{log.resourceId}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground">{log.createdAt}</span>
                </div>
                {log.after ? (
                  <pre className="mt-2 overflow-x-auto rounded-xl bg-muted/65 p-2.5 text-[11px] text-muted-foreground">{JSON.stringify(log.after)}</pre>
                ) : null}
              </div>
            ))}
          </div>
        </Surface>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {(
            [
              { title: "Deleted Leads", kind: "client", rows: deleted.clients },
              { title: "Deleted Calls", kind: "call", rows: deleted.calls },
              { title: "Deleted Follow-Ups", kind: "followup", rows: deleted.followUps },
            ] as const
          ).map((group) => (
            <Surface key={group.kind}>
              <SurfaceTitle>{group.title}</SurfaceTitle>
              <ul className="mt-4 space-y-2.5">
                {group.rows.length === 0 ? (
                  <li className="text-xs text-muted-foreground">None</li>
                ) : (
                  group.rows.map((row) => (
                    <li key={row.id} className="flex items-center justify-between gap-2 rounded-2xl bg-muted/65 p-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold">{row.label}</p>
                        <p className="truncate text-[11px] text-muted-foreground">{row.detail}</p>
                      </div>
                      {canRestore ? (
                        <button type="button" disabled={pending} onClick={() => restore(group.kind, row.id)} className={cn(softPillClass, "h-8 shrink-0 px-3 text-[11px]")}>
                          <RotateCcw className="size-3" />
                          Restore
                        </button>
                      ) : null}
                    </li>
                  ))
                )}
              </ul>
            </Surface>
          ))}
        </div>
      )}
    </div>
  );
}
