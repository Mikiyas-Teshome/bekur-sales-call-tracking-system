"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { History, SlidersHorizontal } from "lucide-react";
import { Surface, SurfaceHeader, SurfaceTitle } from "@/components/shared/surface";
import { primaryPillClass, softPillClass } from "@/components/shared/pill";
import { cn } from "@/lib/utils";
import { saveWorkspaceSettingsAction } from "@/actions/governance";

const fieldClass = "mt-2 h-11 w-full rounded-full border border-input bg-background px-4 text-sm font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

export type WorkspaceSettingsProps = {
  currency: string;
  timezone: string;
  workingDays: number[];
  workStartTime: string;
  workEndTime: string;
  speedToLeadSlaMins: number;
  staleLeadDays: number;
  overdueEscalationDays: number;
  snoozeEscalationThreshold: number;
};

export function WorkspaceSettingsPanel({ initial }: { initial: WorkspaceSettingsProps }) {
  const [currency, setCurrency] = useState<"ETB" | "USD">(initial.currency === "USD" ? "USD" : "ETB");
  const [timezone, setTimezone] = useState(initial.timezone);
  const [workStartTime, setWorkStartTime] = useState(initial.workStartTime);
  const [workEndTime, setWorkEndTime] = useState(initial.workEndTime);
  const [speedToLeadSlaMins, setSpeedToLeadSlaMins] = useState(initial.speedToLeadSlaMins);
  const [staleLeadDays, setStaleLeadDays] = useState(initial.staleLeadDays);
  const [overdueEscalationDays, setOverdueEscalationDays] = useState(initial.overdueEscalationDays);
  const [snoozeEscalationThreshold, setSnoozeEscalationThreshold] = useState(initial.snoozeEscalationThreshold);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const save = () => {
    setMessage(null);
    startTransition(async () => {
      const res = await saveWorkspaceSettingsAction({
        currency,
        timezone,
        workingDays: initial.workingDays,
        workStartTime,
        workEndTime,
        speedToLeadSlaMins: Number(speedToLeadSlaMins),
        staleLeadDays: Number(staleLeadDays),
        overdueEscalationDays: Number(overdueEscalationDays),
        snoozeEscalationThreshold: Number(snoozeEscalationThreshold),
      });
      setMessage(res.ok ? "Workspace settings saved." : res.error);
      router.refresh();
    });
  };

  return (
    <Surface>
      <SurfaceHeader>
        <div>
          <SurfaceTitle>Workspace Settings</SurfaceTitle>
          <p className="mt-1 text-xs text-muted-foreground">Currency, timezone, working hours, and SLA thresholds.</p>
        </div>
        <Link href="/team/audit" className={cn(softPillClass, "h-9 px-3.5 text-xs")}>
          <History className="size-3.5" />
          Audit Log & Recycle Bin
        </Link>
      </SurfaceHeader>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <fieldset>
          <label className="text-xs font-bold text-muted-foreground">Default Currency</label>
          <select value={currency} onChange={(e) => setCurrency(e.target.value as "ETB" | "USD")} className={fieldClass}>
            <option value="ETB">ETB (Ethiopian Birr)</option>
            <option value="USD">USD (US Dollar)</option>
          </select>
        </fieldset>
        <fieldset>
          <label className="text-xs font-bold text-muted-foreground">Timezone</label>
          <input value={timezone} onChange={(e) => setTimezone(e.target.value)} className={fieldClass} />
        </fieldset>
        <fieldset>
          <label className="text-xs font-bold text-muted-foreground">Workday start</label>
          <input type="time" value={workStartTime} onChange={(e) => setWorkStartTime(e.target.value)} className={fieldClass} />
        </fieldset>
        <fieldset>
          <label className="text-xs font-bold text-muted-foreground">Workday end</label>
          <input type="time" value={workEndTime} onChange={(e) => setWorkEndTime(e.target.value)} className={fieldClass} />
        </fieldset>
        <fieldset>
          <label className="text-xs font-bold text-muted-foreground">Speed-to-lead SLA (minutes)</label>
          <input type="number" min={5} value={speedToLeadSlaMins} onChange={(e) => setSpeedToLeadSlaMins(Number(e.target.value))} className={fieldClass} />
        </fieldset>
        <fieldset>
          <label className="text-xs font-bold text-muted-foreground">Stale lead threshold (days)</label>
          <input type="number" min={1} value={staleLeadDays} onChange={(e) => setStaleLeadDays(Number(e.target.value))} className={fieldClass} />
        </fieldset>
        <fieldset>
          <label className="text-xs font-bold text-muted-foreground">Manager overdue escalation (days)</label>
          <input type="number" min={1} value={overdueEscalationDays} onChange={(e) => setOverdueEscalationDays(Number(e.target.value))} className={fieldClass} />
        </fieldset>
        <fieldset>
          <label className="text-xs font-bold text-muted-foreground">Manager snooze escalation (count)</label>
          <input type="number" min={1} value={snoozeEscalationThreshold} onChange={(e) => setSnoozeEscalationThreshold(Number(e.target.value))} className={fieldClass} />
        </fieldset>
      </div>

      {message ? <p className="mt-4 text-sm font-semibold text-primary">{message}</p> : null}

      <div className="mt-5 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <SlidersHorizontal className="size-3.5" />
          Changes apply workspace-wide and are audited.
        </span>
        <button type="button" disabled={pending} onClick={save} className={cn(primaryPillClass, "h-11 px-5 text-sm")}>
          {pending ? "Saving…" : "Save workspace settings"}
        </button>
      </div>
    </Surface>
  );
}

