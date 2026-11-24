"use client";

import Link from "next/link";
import { CalendarDays, Clock3, Download, MessageCircle, PhoneCall, Plus } from "lucide-react";
import { Surface, SurfaceHeader, SurfaceTitle } from "@/components/shared/surface";
import { chipClass, primaryPillClass, softPillClass, toneChipClasses } from "@/components/shared/pill";
import { cn } from "@/lib/utils";
import { buildFollowUpIcs, todayInWorkspace } from "@/lib/follow-up-time";
import { followUpPriorityTone } from "@/entities/enums";
import type { FollowUpItem } from "@/services/follow-ups.service";

function formatDayHeading(ymd: string, today: string) {
  if (ymd === today) return "Today";
  const date = new Date(`${ymd}T00:00:00Z`);
  return date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
}

function downloadIcs(item: FollowUpItem) {
  const ics = buildFollowUpIcs({
    id: item.id,
    clientName: item.clientName,
    businessName: item.clientBusiness,
    phone: item.clientPhone,
    type: item.type,
    dueAt: item.dueAt,
    note: item.note,
  });
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `followup-${item.clientCode}-${item.dueDate}.ics`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function FollowUpAgenda({
  items,
  onLogCall,
  onSnooze,
}: {
  items: FollowUpItem[];
  onLogCall: (item: FollowUpItem) => void;
  onSnooze: (item: FollowUpItem) => void;
}) {
  const today = todayInWorkspace();
  const grouped = new Map<string, FollowUpItem[]>();
  for (const item of items) {
    const list = grouped.get(item.dueDate) ?? [];
    list.push(item);
    grouped.set(item.dueDate, list);
  }
  const sortedDates = Array.from(grouped.keys()).sort();

  if (sortedDates.length === 0) {
    return (
      <Surface className="py-12 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-accent text-primary">
          <CalendarDays className="size-5" />
        </span>
        <p className="mt-3 text-base font-bold">No scheduled follow-ups in this 14-day window</p>
        <p className="mt-1 text-sm text-muted-foreground">Schedule a callback, demo, or check-in to build your agenda.</p>
      </Surface>
    );
  }

  return (
    <div className="space-y-4">
      {sortedDates.map((date) => {
        const dayItems = grouped.get(date) ?? [];
        const isOverdueDay = date < today;
        return (
          <Surface key={date}>
            <SurfaceHeader>
              <div>
                <SurfaceTitle>{formatDayHeading(date, today)}</SurfaceTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {date} · {dayItems.length} scheduled
                </p>
              </div>
              {isOverdueDay ? <span className={cn(chipClass, toneChipClasses.destructive)}>Overdue</span> : date === today ? <span className={cn(chipClass, toneChipClasses.warning)}>Today</span> : null}
            </SurfaceHeader>

            <div className="mt-4 divide-y divide-border">
              {dayItems.map((item) => {
                const digits = item.clientPhone.replaceAll(/\D/g, "");
                return (
                  <div key={item.id} className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-xs font-bold text-primary">
                        {item.dueTimeLabel ? item.dueTimeLabel.replace(" ", "\n").split("\n")[0] : item.clientInitials}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={`/leads/${item.clientCode}`} className="truncate text-sm font-bold hover:text-primary">
                            {item.clientName}
                          </Link>
                          <span className={cn(chipClass, "h-6 px-2 text-[11px]", toneChipClasses[followUpPriorityTone(item.priority)])}>{item.type}</span>
                          {item.dueTimeLabel ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                              <Clock3 className="size-3.5" />
                              {item.dueTimeLabel}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {item.clientBusiness} · {item.assignedToName}
                        </p>
                        {item.note ? <p className="mt-1 line-clamp-2 text-xs text-foreground/85">{item.note}</p> : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <a href={`tel:${digits}`} aria-label={`Call ${item.clientName}`} className={cn(softPillClass, "size-10 p-0")}>
                        <PhoneCall className="size-4" />
                      </a>
                      <a href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${item.clientName}`} className={cn(softPillClass, "size-10 p-0")}>
                        <MessageCircle className="size-4" />
                      </a>
                      <button type="button" onClick={() => downloadIcs(item)} aria-label="Export to calendar" className={cn(softPillClass, "size-10 p-0")}>
                        <Download className="size-4" />
                      </button>
                      <button type="button" onClick={() => onSnooze(item)} className={cn(softPillClass, "h-10 px-3 text-xs")}>
                        Snooze
                      </button>
                      <button type="button" onClick={() => onLogCall(item)} className={cn(primaryPillClass, "h-10 px-4 text-xs")}>
                        <Plus className="size-3.5" />
                        Log call
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Surface>
        );
      })}
    </div>
  );
}

