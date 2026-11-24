"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, CalendarDays, Check, ChevronDown, Pause, PhoneCall, Play, RotateCcw } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { primaryPillClass, softPillClass } from "@/components/shared/pill";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { cn } from "@/lib/utils";
import type { Lead } from "@/features/clients/fixtures/leads.fixture";
import { logCallAction } from "@/actions/calls";
import { CallDirection, CallOutcome, FollowUpPriority, FollowUpType, LossReason, PipelineStage, callOutcomeGroups, pipelineStageGroups } from "@/entities/enums";

const selectClass = "h-11 w-full appearance-none rounded-full border border-input bg-background px-4 pr-10 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

const pipelineStageValues = new Set<string>(Object.values(PipelineStage));

const builtInPlaybooks = [
  {
    title: "Too expensive / budget concern",
    script: "Frame ROI: clinics typically recover the monthly fee in week 1 by stopping billing leakage, speeding up patient intake, and replacing manual card-room overhead. Offer the starter or quarterly plan.",
  },
  {
    title: "Already using paper or Excel",
    script: "Ask: 'How long does it take to pull a returning patient's history or end-of-day revenue across departments?' Offer a 10-minute side-by-side demo.",
  },
  {
    title: "Need to ask the clinic owner",
    script: "Offer a brief 15-minute walkthrough with both the contact and owner so they don't have to explain the modules alone. Propose tomorrow at 10 AM or 3 PM.",
  },
];

function daysFromNow(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function nowForDatetimeLocal() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function formatTimer(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

type QuickLogCallProps = {
  lead: Lead | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  completeFollowUpId?: number;
};

function CallForm({ lead, completeFollowUpId, onComplete }: { lead: Lead; completeFollowUpId?: number; onComplete: () => void }) {
  const [outcome, setOutcome] = useState<CallOutcome>(CallOutcome.ANSWERED_INTERESTED);
  const [stage, setStage] = useState<PipelineStage>(pipelineStageValues.has(lead.stage) ? (lead.stage as PipelineStage) : PipelineStage.ATTEMPTED_CONTACT);
  const [direction, setDirection] = useState<CallDirection>(CallDirection.OUTBOUND);
  const [lossReason, setLossReason] = useState<string>("");
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [showPlaybooks, setShowPlaybooks] = useState(false);

  const [followUp, setFollowUp] = useState("");
  const [followUpTime, setFollowUpTime] = useState("");
  const [followUpType, setFollowUpType] = useState<FollowUpType>(FollowUpType.CALL);
  const [followUpPriority, setFollowUpPriority] = useState<FollowUpPriority>(FollowUpPriority.NORMAL);
  const [followUpNote, setFollowUpNote] = useState("");
  const [calledAt, setCalledAt] = useState(nowForDatetimeLocal());
  const [note, setNote] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const needsLossReason = stage === PipelineStage.CLOSED_LOST || stage === PipelineStage.UNQUALIFIED;

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => setDurationSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const submit = () => {
    setError(null);
    if (needsLossReason && !lossReason) {
      setError("Select a loss reason when marking a lead Closed Lost or Unqualified.");
      return;
    }
    setTimerRunning(false);
    startTransition(async () => {
      const result = await logCallAction({
        clientCode: lead.id,
        outcome,
        outcomeNote: note,
        pipelineStageAfter: stage,
        nextFollowUpDate: followUp || undefined,
        nextFollowUpTime: followUp && followUpTime ? followUpTime : undefined,
        nextFollowUpType: followUp ? followUpType : undefined,
        nextFollowUpPriority: followUp ? followUpPriority : undefined,
        nextFollowUpNote: followUp && followUpNote.trim() ? followUpNote.trim() : undefined,
        completeFollowUpId,
        durationSeconds: durationSeconds > 0 ? durationSeconds : undefined,
        direction,
        lossReason: needsLossReason && lossReason ? (lossReason as LossReason) : undefined,
        calledAt: calledAt || undefined,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSubmitted(true);
      router.refresh();
    });
  };

  if (submitted) {
    return (
      <div className="grid min-h-80 place-items-center px-5 pb-5 text-center">
        <div>
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-success/12 text-success">
            <Check className="size-6" strokeWidth={2.25} />
          </span>
          <h3 className="mt-4 text-xl font-bold tracking-tight">Call logged</h3>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{lead.name}&apos;s timeline and follow-up queue have been updated.</p>
          <button type="button" onClick={onComplete} className={cn(primaryPillClass, "mt-6 h-11 px-5 text-sm")}>
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 px-5 pb-5">
      <div className="flex items-center gap-3 rounded-2xl bg-muted p-3">
        <span className="grid size-10 place-items-center rounded-full bg-accent text-sm font-bold text-primary">{lead.initials}</span>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{lead.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {lead.business} · {lead.phone}
          </p>
        </div>
        <a href={`tel:${lead.phone.replaceAll(/\D/g, "")}`} aria-label={`Call ${lead.name}`} className={cn(softPillClass, "ml-auto size-10 shrink-0 p-0")}>
          <PhoneCall className="size-4" strokeWidth={1.75} />
        </a>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border p-2.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm font-bold tabular-nums">{formatTimer(durationSeconds)}</span>
          <button type="button" onClick={() => setTimerRunning((r) => !r)} className={cn(softPillClass, "h-8 px-3 text-xs")}>
            {timerRunning ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
            {timerRunning ? "Pause" : "Timer"}
          </button>
          {durationSeconds > 0 ? (
            <button type="button" onClick={() => { setTimerRunning(false); setDurationSeconds(0); }} aria-label="Reset timer" className={cn(softPillClass, "size-8 p-0")}>
              <RotateCcw className="size-3.5" />
            </button>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5">
          <div className="flex rounded-full bg-muted p-0.5 text-[11px] font-semibold">
            {[CallDirection.OUTBOUND, CallDirection.INBOUND].map((dir) => (
              <button key={dir} type="button" onClick={() => setDirection(dir)} className={cn("h-7 rounded-full px-2.5", direction === dir ? "bg-background text-foreground shadow-sm" : "text-muted-foreground")}>
                {dir}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setShowPlaybooks((v) => !v)} className={cn(softPillClass, "h-8 px-3 text-xs")}>
            <BookOpen className="size-3.5" />
            Scripts
          </button>
        </div>
      </div>

      {showPlaybooks ? (
        <div className="space-y-2 rounded-2xl bg-accent/50 p-3.5 text-xs">
          <p className="font-bold text-accent-foreground">Objection Handling Playbook</p>
          {builtInPlaybooks.map((pb) => (
            <div key={pb.title} className="rounded-xl bg-background p-2.5">
              <p className="font-bold text-foreground">{pb.title}</p>
              <p className="mt-1 leading-5 text-muted-foreground">{pb.script}</p>
            </div>
          ))}
        </div>
      ) : null}

      <fieldset>
        <label className="text-sm font-bold" htmlFor="outcome">
          Outcome
        </label>
        <div className="relative mt-2">
          <select id="outcome" value={outcome} onChange={(event) => setOutcome(event.target.value as CallOutcome)} className={selectClass}>
            {callOutcomeGroups.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.outcomes.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground" />
        </div>
      </fieldset>

      <fieldset>
        <label className="text-sm font-bold" htmlFor="note">
          Outcome note
        </label>
        <Textarea id="note" value={note} onChange={(event) => setNote(event.target.value)} className="mt-2 min-h-24 rounded-2xl bg-background" placeholder="What happened on the call?" />
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset>
          <label className="text-sm font-bold" htmlFor="called-at">
            Call time
          </label>
          <input
            id="called-at"
            type="datetime-local"
            value={calledAt}
            onChange={(event) => setCalledAt(event.target.value)}
            className="mt-2 h-11 w-full rounded-full border border-input bg-background px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          />
        </fieldset>
        <fieldset>
          <label className="text-sm font-bold" htmlFor="stage">
            Pipeline stage
          </label>
          <div className="relative mt-2">
            <select id="stage" value={stage} onChange={(event) => setStage(event.target.value as PipelineStage)} className={selectClass}>
              {pipelineStageGroups.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.stages.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground" />
          </div>
        </fieldset>

        {needsLossReason ? (
          <fieldset className="sm:col-span-2">
            <label className="text-sm font-bold text-destructive" htmlFor="loss-reason">
              Loss reason (required)
            </label>
            <div className="relative mt-2">
              <select id="loss-reason" value={lossReason} onChange={(e) => setLossReason(e.target.value)} className={selectClass}>
                <option value="">Select why this lead didn&apos;t convert…</option>
                {Object.values(LossReason).map((reason) => (
                  <option key={reason} value={reason}>
                    {reason}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </fieldset>
        ) : null}

        <fieldset>
          <label className="text-sm font-bold" htmlFor="follow-up">
            Next follow-up
          </label>
          <input id="follow-up" type="date" value={followUp} onChange={(event) => setFollowUp(event.target.value)} className="mt-2 h-11 w-full rounded-full border border-input bg-background px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50" />
        </fieldset>
        {followUp ? (
          <fieldset>
            <label className="text-sm font-bold" htmlFor="follow-up-time">
              Follow-up time (optional)
            </label>
            <input id="follow-up-time" type="time" value={followUpTime} onChange={(event) => setFollowUpTime(event.target.value)} className="mt-2 h-11 w-full rounded-full border border-input bg-background px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50" />
          </fieldset>
        ) : null}
      </div>

      {followUp ? (
        <div className="grid gap-4 rounded-2xl bg-muted/65 p-3.5 sm:grid-cols-2">
          <fieldset>
            <label className="text-xs font-bold text-muted-foreground" htmlFor="follow-up-type">
              Follow-up type
            </label>
            <div className="relative mt-1.5">
              <select id="follow-up-type" value={followUpType} onChange={(e) => setFollowUpType(e.target.value as FollowUpType)} className={selectClass}>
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
            <label className="text-xs font-bold text-muted-foreground" htmlFor="follow-up-priority">
              Priority
            </label>
            <div className="relative mt-1.5">
              <select id="follow-up-priority" value={followUpPriority} onChange={(e) => setFollowUpPriority(e.target.value as FollowUpPriority)} className={selectClass}>
                {Object.values(FollowUpPriority).map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </fieldset>
          <fieldset className="sm:col-span-2">
            <label className="text-xs font-bold text-muted-foreground" htmlFor="follow-up-note">
              Next step note (optional)
            </label>
            <input
              id="follow-up-note"
              value={followUpNote}
              onChange={(e) => setFollowUpNote(e.target.value)}
              placeholder="e.g., Confirm demo attendance"
              className="mt-1.5 h-11 w-full rounded-full border border-input bg-background px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            />
          </fieldset>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setFollowUp(daysFromNow(1))} className={cn(softPillClass, "h-8 px-3 text-xs")}>
          Tomorrow
        </button>
        <button type="button" onClick={() => setFollowUp(daysFromNow(3))} className={cn(softPillClass, "h-8 px-3 text-xs")}>
          +3 days
        </button>
        <button type="button" onClick={() => setFollowUp(daysFromNow(7))} className={cn(softPillClass, "h-8 px-3 text-xs")}>
          +1 week
        </button>
        <span className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground">
          <CalendarDays className="size-4" />
          Follow-up reminder
        </span>
      </div>

      {error ? <p className="text-sm font-semibold text-destructive">{error}</p> : null}

      <button
        type="button"
        disabled={pending || note.trim().length === 0 || (needsLossReason && !lossReason)}
        onClick={submit}
        className={cn(primaryPillClass, "h-12 w-full text-sm disabled:pointer-events-none disabled:opacity-50")}
      >
        {pending ? "Saving…" : "Save call"}
      </button>
    </div>
  );
}

export function QuickLogCall({ lead, open, onOpenChange, completeFollowUpId }: QuickLogCallProps) {
  if (!lead) return null;

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title="Log a call" description="Capture the outcome while the conversation is fresh.">
      <CallForm key={`${lead.id}-${completeFollowUpId ?? "none"}`} lead={lead} completeFollowUpId={completeFollowUpId} onComplete={() => onOpenChange(false)} />
    </ResponsiveDialog>
  );
}
