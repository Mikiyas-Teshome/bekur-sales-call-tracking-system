"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, Clock3, MessageCircle, PhoneCall, Play, SkipForward } from "lucide-react";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { chipClass, primaryPillClass, softPillClass, toneChipClasses } from "@/components/shared/pill";
import { cn } from "@/lib/utils";
import { followUpPriorityTone, pipelineStageTone } from "@/entities/enums";
import type { FollowUpItem } from "@/services/follow-ups.service";

export function FollowUpFocusMode({
  open,
  onOpenChange,
  queue,
  onLogCall,
  onSnooze,
  onComplete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  queue: FollowUpItem[];
  onLogCall: (item: FollowUpItem) => void;
  onSnooze: (item: FollowUpItem) => void;
  onComplete: (item: FollowUpItem) => void;
}) {
  const [index, setIndex] = useState(0);
  const safeIndex = Math.min(index, Math.max(queue.length - 1, 0));
  const current = queue[safeIndex] ?? null;

  const advance = () => {
    if (safeIndex + 1 < queue.length) {
      setIndex(safeIndex + 1);
    } else {
      setIndex(0);
    }
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) setIndex(0);
        onOpenChange(nextOpen);
      }}
      title="Focus follow-up session"
      description={queue.length > 0 ? `Item ${safeIndex + 1} of ${queue.length} · Work through overdue and due-today follow-ups without switching screens.` : "Your follow-up queue is clear."}
    >
      <div className="space-y-5 px-5 pb-5">
        {!current ? (
          <div className="grid min-h-56 place-items-center text-center">
            <div>
              <span className="mx-auto grid size-14 place-items-center rounded-full bg-success/12 text-success">
                <Check className="size-6" />
              </span>
              <p className="mt-4 text-lg font-bold">Queue complete!</p>
              <p className="mt-1 text-sm text-muted-foreground">Every overdue and due-today follow-up has been handled.</p>
              <button type="button" onClick={() => onOpenChange(false)} className={cn(primaryPillClass, "mt-5 h-11 px-5 text-sm")}>
                Back to Follow-ups
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.round(((safeIndex + 1) / queue.length) * 100)}%` }} />
            </div>

            <div className="rounded-2xl bg-muted p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-primary">{current.clientInitials}</span>
                  <div className="min-w-0">
                    <Link href={`/leads/${current.clientCode}`} className="truncate text-base font-bold hover:text-primary">
                      {current.clientName}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">
                      {current.clientBusiness} · {current.clientPhone}
                    </p>
                  </div>
                </div>
                <span className={cn(chipClass, toneChipClasses[current.dueTone])}>{current.dueBadge}</span>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <span className={cn(chipClass, toneChipClasses[pipelineStageTone(current.clientStage)])}>{current.clientStage}</span>
                <span className={cn(chipClass, toneChipClasses[followUpPriorityTone(current.priority)])}>
                  {current.type} · {current.priority}
                </span>
                {current.snoozeCount > 0 ? <span className={cn(chipClass, toneChipClasses.warning)}>Snoozed {current.snoozeCount}×</span> : null}
              </div>

              {current.note ? (
                <div className="mt-3 rounded-xl bg-background p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Follow-up objective</p>
                  <p className="mt-1 text-sm">{current.note}</p>
                </div>
              ) : null}

              {current.lastCallOutcome ? (
                <div className="mt-3 rounded-xl bg-background p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Last call · {current.lastCallOutcome}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{current.lastCallNote || "No note recorded."}</p>
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <a href={`tel:${current.clientPhone.replaceAll(/\D/g, "")}`} className={cn(primaryPillClass, "h-12 text-sm")}>
                <PhoneCall className="size-4" />
                Dial now
              </a>
              <a href={`https://wa.me/${current.clientPhone.replaceAll(/\D/g, "")}`} target="_blank" rel="noreferrer" className={cn(softPillClass, "h-12 text-sm")}>
                <MessageCircle className="size-4" />
                WhatsApp
              </a>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => onLogCall(current)}
                className={cn(primaryPillClass, "h-11 px-4 text-xs")}
              >
                <Play className="size-3.5" />
                Log call & complete
              </button>
              <button
                type="button"
                onClick={() => onSnooze(current)}
                className={cn(softPillClass, "h-11 px-4 text-xs")}
              >
                <Clock3 className="size-3.5" />
                Snooze
              </button>
              <button
                type="button"
                onClick={() => onComplete(current)}
                className={cn(softPillClass, "h-11 px-4 text-xs")}
              >
                <Check className="size-3.5" />
                Mark done
              </button>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-muted-foreground">
                {current.campaignName} · {current.projectName}
              </span>
              <button type="button" onClick={advance} className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground">
                <SkipForward className="size-3.5" />
                Skip to next
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </>
        )}
      </div>
    </ResponsiveDialog>
  );
}

