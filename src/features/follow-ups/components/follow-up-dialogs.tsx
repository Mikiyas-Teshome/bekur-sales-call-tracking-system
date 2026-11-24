"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { primaryPillClass, softPillClass } from "@/components/shared/pill";
import { cn } from "@/lib/utils";
import { FollowUpPriority, FollowUpType } from "@/entities/enums";
import { addDaysToYmd, todayInWorkspace } from "@/lib/follow-up-time";
import {
  bulkReassignFollowUpsAction,
  bulkRescheduleFollowUpsAction,
  completeFollowUpAction,
  createFollowUpAction,
  snoozeFollowUpAction,
  updateFollowUpAction,
} from "@/actions/follow-ups";
import type { FollowUpItem } from "@/services/follow-ups.service";

const inputClass = "mt-2 h-11 w-full rounded-full border border-input bg-background px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";
const selectClass = "h-11 w-full appearance-none rounded-full border border-input bg-background px-4 pr-10 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

export type SelectableClient = { code: string; name: string; business: string; phone: string };
export type AssignableUser = { id: number; code: string; name: string };

function nextMondayYmd() {
  const today = todayInWorkspace();
  const date = new Date(`${today}T00:00:00Z`);
  const day = date.getUTCDay();
  const offset = day === 0 ? 1 : 8 - day;
  return addDaysToYmd(today, offset);
}

export function ScheduleFollowUpDialog({
  open,
  onOpenChange,
  clients,
  reps,
  canReassign,
  fixedClientCode,
  editing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clients?: SelectableClient[];
  reps: AssignableUser[];
  canReassign: boolean;
  fixedClientCode?: string;
  editing?: FollowUpItem | null;
}) {
  const today = todayInWorkspace();
  const [clientCode, setClientCode] = useState(editing?.clientCode ?? fixedClientCode ?? clients?.[0]?.code ?? "");
  const [type, setType] = useState<FollowUpType>(editing?.type ?? FollowUpType.CALL);
  const [priority, setPriority] = useState<FollowUpPriority>(editing?.priority ?? FollowUpPriority.NORMAL);
  const [dueDate, setDueDate] = useState(editing?.dueDate ?? addDaysToYmd(today, 1));
  const [dueTime, setDueTime] = useState(editing?.dueTime ?? "");
  const [assignedToUserId, setAssignedToUserId] = useState<string>(editing ? String(editing.assignedToUserId) : "");
  const [note, setNote] = useState(editing?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const result = editing
        ? await updateFollowUpAction({
            followUpId: editing.id,
            type,
            priority,
            dueDate,
            dueTime: dueTime || null,
            note: note || null,
            assignedToUserId: canReassign && assignedToUserId ? Number(assignedToUserId) : undefined,
          })
        : await createFollowUpAction({
            clientCode: fixedClientCode ?? clientCode,
            type,
            priority,
            dueDate,
            dueTime: dueTime || null,
            note: note || null,
            assignedToUserId: canReassign && assignedToUserId ? Number(assignedToUserId) : undefined,
          });

      if (!result.ok) {
        setError(result.error);
        return;
      }
      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "Edit follow-up" : "Schedule follow-up"}
      description={editing ? `Update schedule for ${editing.clientName}.` : "Set a date, optional callback time, and goal."}
    >
      <div className="space-y-4 px-5 pb-5">
        {!editing && !fixedClientCode && clients ? (
          <fieldset>
            <label className="text-sm font-bold" htmlFor="fu-client">
              Lead
            </label>
            <div className="relative mt-2">
              <select id="fu-client" value={clientCode} onChange={(e) => setClientCode(e.target.value)} className={selectClass}>
                {clients.map((client) => (
                  <option key={client.code} value={client.code}>
                    {client.name} · {client.business} ({client.phone})
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </fieldset>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <fieldset>
            <label className="text-sm font-bold" htmlFor="fu-type">
              Type
            </label>
            <div className="relative mt-2">
              <select id="fu-type" value={type} onChange={(e) => setType(e.target.value as FollowUpType)} className={selectClass}>
                {Object.values(FollowUpType).map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </fieldset>

          <fieldset>
            <label className="text-sm font-bold" htmlFor="fu-priority">
              Priority
            </label>
            <div className="relative mt-2">
              <select id="fu-priority" value={priority} onChange={(e) => setPriority(e.target.value as FollowUpPriority)} className={selectClass}>
                {Object.values(FollowUpPriority).map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </fieldset>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <fieldset>
            <label className="text-sm font-bold" htmlFor="fu-date">
              Due date
            </label>
            <input id="fu-date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputClass} />
          </fieldset>

          <fieldset>
            <label className="text-sm font-bold" htmlFor="fu-time">
              Time (optional)
            </label>
            <input id="fu-time" type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} className={inputClass} />
          </fieldset>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { setDueDate(today); setDueTime("14:00"); }} className={cn(softPillClass, "h-8 px-3 text-xs")}>
            Today 2:00 PM
          </button>
          <button type="button" onClick={() => { setDueDate(addDaysToYmd(today, 1)); setDueTime("10:00"); }} className={cn(softPillClass, "h-8 px-3 text-xs")}>
            Tomorrow 10:00 AM
          </button>
          <button type="button" onClick={() => { setDueDate(addDaysToYmd(today, 3)); setDueTime(""); }} className={cn(softPillClass, "h-8 px-3 text-xs")}>
            +3 days
          </button>
          <button type="button" onClick={() => { setDueDate(nextMondayYmd()); setDueTime("09:30"); }} className={cn(softPillClass, "h-8 px-3 text-xs")}>
            Next Monday
          </button>
        </div>

        {canReassign && reps.length > 0 ? (
          <fieldset>
            <label className="text-sm font-bold" htmlFor="fu-assignee">
              Assignee
            </label>
            <div className="relative mt-2">
              <select id="fu-assignee" value={assignedToUserId} onChange={(e) => setAssignedToUserId(e.target.value)} className={selectClass}>
                <option value="">Assign to me</option>
                {reps.map((rep) => (
                  <option key={rep.id} value={rep.id}>
                    {rep.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </fieldset>
        ) : null}

        <fieldset>
          <label className="text-sm font-bold" htmlFor="fu-note">
            Objective / note
          </label>
          <Textarea id="fu-note" value={note} onChange={(e) => setNote(e.target.value)} className="mt-2 min-h-20 rounded-2xl bg-background" placeholder="What needs to happen on this follow-up?" />
        </fieldset>

        {error ? <p className="text-sm font-semibold text-destructive">{error}</p> : null}

        <button type="button" disabled={pending || !dueDate || (!editing && !fixedClientCode && !clientCode)} onClick={submit} className={cn(primaryPillClass, "h-12 w-full text-sm disabled:pointer-events-none disabled:opacity-50")}>
          {pending ? "Saving…" : editing ? "Save changes" : "Schedule follow-up"}
        </button>
      </div>
    </ResponsiveDialog>
  );
}

export function SnoozeFollowUpDialog({
  item,
  open,
  onOpenChange,
  onSuccess,
}: {
  item: FollowUpItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}) {
  const today = todayInWorkspace();
  const [dueDate, setDueDate] = useState(addDaysToYmd(today, 1));
  const [dueTime, setDueTime] = useState(item?.dueTime ?? "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  if (!item) return null;

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const result = await snoozeFollowUpAction({
        followUpId: item.id,
        dueDate,
        dueTime: dueTime || null,
        reason: reason || null,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onOpenChange(false);
      onSuccess?.();
      router.refresh();
    });
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title="Snooze follow-up" description={`Reschedule ${item.clientName} (${item.snoozeCount} prior snooze${item.snoozeCount === 1 ? "" : "s"}).`}>
      <div className="space-y-4 px-5 pb-5">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setDueDate(addDaysToYmd(today, 1))} className={cn(softPillClass, "h-8 px-3 text-xs")}>
            Tomorrow
          </button>
          <button type="button" onClick={() => setDueDate(addDaysToYmd(today, 3))} className={cn(softPillClass, "h-8 px-3 text-xs")}>
            +3 days
          </button>
          <button type="button" onClick={() => setDueDate(addDaysToYmd(today, 7))} className={cn(softPillClass, "h-8 px-3 text-xs")}>
            +1 week
          </button>
          <button type="button" onClick={() => setDueDate(nextMondayYmd())} className={cn(softPillClass, "h-8 px-3 text-xs")}>
            Next Monday
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <fieldset>
            <label className="text-sm font-bold" htmlFor="snooze-date">
              New due date
            </label>
            <input id="snooze-date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputClass} />
          </fieldset>
          <fieldset>
            <label className="text-sm font-bold" htmlFor="snooze-time">
              Time (optional)
            </label>
            <input id="snooze-time" type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} className={inputClass} />
          </fieldset>
        </div>

        <fieldset>
          <label className="text-sm font-bold" htmlFor="snooze-reason">
            Reason (optional)
          </label>
          <input id="snooze-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g., Clinic manager asked to call Thursday" className={inputClass} />
        </fieldset>

        {error ? <p className="text-sm font-semibold text-destructive">{error}</p> : null}

        <button type="button" disabled={pending || !dueDate} onClick={submit} className={cn(primaryPillClass, "h-12 w-full text-sm disabled:pointer-events-none disabled:opacity-50")}>
          {pending ? "Snoozing…" : "Confirm snooze"}
        </button>
      </div>
    </ResponsiveDialog>
  );
}

export function CompleteFollowUpDialog({
  item,
  open,
  onOpenChange,
  onSuccess,
}: {
  item: FollowUpItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}) {
  const [completionNote, setCompletionNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  if (!item) return null;

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const result = await completeFollowUpAction({
        followUpId: item.id,
        completionNote: completionNote || null,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onOpenChange(false);
      onSuccess?.();
      router.refresh();
    });
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title="Mark follow-up done" description={`Close this ${item.type.toLowerCase()} follow-up for ${item.clientName} without logging a call.`}>
      <div className="space-y-4 px-5 pb-5">
        <fieldset>
          <label className="text-sm font-bold" htmlFor="complete-note">
            Completion note (optional)
          </label>
          <Textarea id="complete-note" value={completionNote} onChange={(e) => setCompletionNote(e.target.value)} className="mt-2 min-h-20 rounded-2xl bg-background" placeholder="e.g., Sent pricing PDF on WhatsApp" />
        </fieldset>
        {error ? <p className="text-sm font-semibold text-destructive">{error}</p> : null}
        <button type="button" disabled={pending} onClick={submit} className={cn(primaryPillClass, "h-12 w-full text-sm disabled:pointer-events-none disabled:opacity-50")}>
          {pending ? "Completing…" : "Mark as completed"}
        </button>
      </div>
    </ResponsiveDialog>
  );
}

export function BulkReassignFollowUpsDialog({
  open,
  onOpenChange,
  selectedIds,
  reps,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedIds: number[];
  reps: AssignableUser[];
  onDone: () => void;
}) {
  const [toUserId, setToUserId] = useState(reps[0] ? String(reps[0].id) : "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const result = await bulkReassignFollowUpsAction({ followUpIds: selectedIds, toUserId: Number(toUserId) });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onOpenChange(false);
      onDone();
      router.refresh();
    });
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title="Reassign follow-ups" description={`Move ${selectedIds.length} selected follow-up${selectedIds.length === 1 ? "" : "s"} to another teammate.`}>
      <div className="space-y-4 px-5 pb-5">
        <fieldset>
          <label className="text-sm font-bold" htmlFor="bulk-rep">
            New assignee
          </label>
          <div className="relative mt-2">
            <select id="bulk-rep" value={toUserId} onChange={(e) => setToUserId(e.target.value)} className={selectClass}>
              {reps.map((rep) => (
                <option key={rep.id} value={rep.id}>
                  {rep.name}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground" />
          </div>
        </fieldset>
        {error ? <p className="text-sm font-semibold text-destructive">{error}</p> : null}
        <button type="button" disabled={pending || !toUserId} onClick={submit} className={cn(primaryPillClass, "h-12 w-full text-sm disabled:pointer-events-none disabled:opacity-50")}>
          {pending ? "Reassigning…" : `Reassign ${selectedIds.length} follow-up${selectedIds.length === 1 ? "" : "s"}`}
        </button>
      </div>
    </ResponsiveDialog>
  );
}

export function BulkRescheduleFollowUpsDialog({
  open,
  onOpenChange,
  selectedIds,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedIds: number[];
  onDone: () => void;
}) {
  const today = todayInWorkspace();
  const [dueDate, setDueDate] = useState(addDaysToYmd(today, 1));
  const [dueTime, setDueTime] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const result = await bulkRescheduleFollowUpsAction({ followUpIds: selectedIds, dueDate, dueTime: dueTime || null });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onOpenChange(false);
      onDone();
      router.refresh();
    });
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title="Reschedule follow-ups" description={`Move ${selectedIds.length} selected follow-up${selectedIds.length === 1 ? "" : "s"} to a new date.`}>
      <div className="space-y-4 px-5 pb-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <fieldset>
            <label className="text-sm font-bold" htmlFor="bulk-date">
              New date
            </label>
            <input id="bulk-date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputClass} />
          </fieldset>
          <fieldset>
            <label className="text-sm font-bold" htmlFor="bulk-time">
              Time (optional)
            </label>
            <input id="bulk-time" type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} className={inputClass} />
          </fieldset>
        </div>
        {error ? <p className="text-sm font-semibold text-destructive">{error}</p> : null}
        <button type="button" disabled={pending || !dueDate} onClick={submit} className={cn(primaryPillClass, "h-12 w-full text-sm disabled:pointer-events-none disabled:opacity-50")}>
          {pending ? "Rescheduling…" : `Reschedule ${selectedIds.length} follow-up${selectedIds.length === 1 ? "" : "s"}`}
        </button>
      </div>
    </ResponsiveDialog>
  );
}

