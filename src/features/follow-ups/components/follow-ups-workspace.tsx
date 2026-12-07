"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  CalendarDays,
  Check,
  Clock3,
  Download,
  ListChecks,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  PhoneCall,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  UserRoundCheck,
} from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Surface } from "@/components/shared/surface";
import { FilterMenu } from "@/components/shared/filter-menu";
import { PaginationControls } from "@/components/shared/pagination-controls";
import { chipClass, primaryPillClass, softPillClass, toneChipClasses } from "@/components/shared/pill";
import { QuickLogCall } from "@/features/clients/components/quick-log-call";
import { QuickLogVisit } from "@/features/visits/components/quick-log-visit";
import { useRolePreview } from "@/components/shared/role-preview";
import { hasPermission } from "@/lib/permissions";
import { useSearchParamsUpdater } from "@/lib/use-search-params-updater";
import { cn } from "@/lib/utils";
import type { Paginated } from "@/lib/pagination";
import { FollowUpPriority, FollowUpStatus, FollowUpType, followUpPriorityTone, pipelineStageTone } from "@/entities/enums";
import { cancelFollowUpAction } from "@/actions/follow-ups";
import type { FollowUpBucket, FollowUpItem, FollowUpSummary } from "@/services/follow-ups.service";
import type { Lead } from "@/features/clients/fixtures/leads.fixture";
import {
  BulkReassignFollowUpsDialog,
  BulkRescheduleFollowUpsDialog,
  CompleteFollowUpDialog,
  ScheduleFollowUpDialog,
  SnoozeFollowUpDialog,
  type AssignableUser,
  type SelectableClient,
} from "./follow-up-dialogs";
import { FollowUpAgenda } from "./follow-up-agenda";
import { FollowUpFocusMode } from "./follow-up-focus-mode";

const bucketTabs: { id: FollowUpBucket; label: string }[] = [
  { id: "overdue", label: "Overdue" },
  { id: "today", label: "Today & Overdue" },
  { id: "tomorrow", label: "Tomorrow" },
  { id: "week", label: "This Week" },
  { id: "upcoming", label: "Upcoming" },
  { id: "completed", label: "Completed" },
  { id: "all", label: "All" },
];

function itemToLead(item: FollowUpItem): Lead {
  return {
    id: item.clientCode,
    initials: item.clientInitials,
    name: item.clientName,
    business: item.clientBusiness,
    phone: item.clientPhone,
    campaign: item.campaignName,
    project: item.projectName,
    stage: item.clientStage as Lead["stage"],
    assignee: item.assignedToName,
    lastCall: item.lastCallOutcome ?? "—",
    nextFollowUp: item.dueBadge,
    callCount: 0,
    attention: item.isOverdue ? "overdue" : item.isToday ? "today" : "clear",
  };
}

export function FollowUpsWorkspace({
  result,
  summary,
  agendaItems,
  focusQueue,
  reps,
  clients,
  filters,
}: {
  result: Paginated<FollowUpItem>;
  summary: FollowUpSummary;
  agendaItems: FollowUpItem[];
  focusQueue: FollowUpItem[];
  reps: AssignableUser[];
  clients: SelectableClient[];
  filters: {
    bucket: FollowUpBucket;
    type: string;
    priority: string;
    assignee: string;
    search: string;
  };
}) {
  const { effectivePermissions } = useRolePreview();
  const canViewTeam = hasPermission(effectivePermissions, "followups:view_team");
  const canManage = hasPermission(effectivePermissions, "followups:manage");
  const canReassign = hasPermission(effectivePermissions, "followups:reassign");
  const canExport = hasPermission(effectivePermissions, "reports:export");

  const updateParams = useSearchParamsUpdater();
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [viewMode, setViewMode] = useState<"queue" | "agenda">("queue");
  const [searchInput, setSearchInput] = useState(filters.search);
  const [showFilters, setShowFilters] = useState(filters.type !== "All types" || filters.priority !== "All priorities" || filters.assignee !== "All reps");

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FollowUpItem | null>(null);
  const [snoozingItem, setSnoozingItem] = useState<FollowUpItem | null>(null);
  const [completingItem, setCompletingItem] = useState<FollowUpItem | null>(null);
  const [loggingCallItem, setLoggingCallItem] = useState<FollowUpItem | null>(null);
  const [loggingVisitItem, setLoggingVisitItem] = useState<FollowUpItem | null>(null);
  const openActivityForFollowUp = (item: FollowUpItem) => {
    if (item.type === FollowUpType.ON_SITE_VISIT) setLoggingVisitItem(item);
    else setLoggingCallItem(item);
  };
  const [focusOpen, setFocusOpen] = useState(false);

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkReassignOpen, setBulkReassignOpen] = useState(false);
  const [bulkRescheduleOpen, setBulkRescheduleOpen] = useState(false);

  const typeOptions = ["All types", ...Object.values(FollowUpType)];
  const priorityOptions = ["All priorities", ...Object.values(FollowUpPriority)];
  const repOptions = ["All reps", ...reps.map((r) => r.name)];
  const selectedRepLabel = reps.find((r) => r.code === filters.assignee)?.name ?? "All reps";

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    const openIds = result.items.filter((item) => item.status !== FollowUpStatus.COMPLETED && item.status !== FollowUpStatus.CANCELLED).map((item) => item.id);
    if (selectedIds.length === openIds.length && openIds.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(openIds);
    }
  };

  const handleCancel = (item: FollowUpItem) => {
    startTransition(async () => {
      await cancelFollowUpAction({ followUpId: item.id });
      router.refresh();
    });
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <Surface tone="primary">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-white/75">Follow-up execution hub</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              {summary.overdue + summary.dueToday} action{summary.overdue + summary.dueToday === 1 ? "" : "s"} due now
            </h2>
            <p className="mt-1 text-sm text-white/80">
              {summary.overdue} overdue · {summary.dueToday} due today · {summary.complianceRate}% on-time compliance this week
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {focusQueue.length > 0 ? (
              <button type="button" onClick={() => setFocusOpen(true)} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-primary-deep shadow-float transition-transform active:scale-[0.98]">
                <Play className="size-4" />
                Start Focus Session ({focusQueue.length})
              </button>
            ) : null}
            {canManage ? (
              <button type="button" onClick={() => { setEditingItem(null); setScheduleOpen(true); }} className="inline-flex h-11 items-center gap-2 rounded-full bg-white/18 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/25">
                <Plus className="size-4" />
                Schedule follow-up
              </button>
            ) : null}
            {canExport ? (
              <button
                type="button"
                onClick={() => {
                  const link = document.createElement("a");
                  link.href = "/api/exports/follow-ups";
                  link.download = "bekur-follow-ups.csv";
                  link.click();
                }}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-white/15 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/25"
              >
                <Download className="size-3.5" />
                Export CSV
              </button>
            ) : null}
          </div>
        </div>
      </Surface>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-5">
        <Surface>
          <p className="text-xs font-semibold text-muted-foreground">Overdue</p>
          <p className={cn("mt-3 text-[32px] leading-none font-bold tracking-tight", summary.overdue > 0 ? "text-destructive" : "text-foreground")}>{summary.overdue}</p>
          <p className="mt-2 text-xs text-muted-foreground">Needs immediate attention</p>
        </Surface>
        <Surface>
          <p className="text-xs font-semibold text-muted-foreground">Due today</p>
          <p className={cn("mt-3 text-[32px] leading-none font-bold tracking-tight", summary.dueToday > 0 ? "text-warning" : "text-foreground")}>{summary.dueToday}</p>
          <p className="mt-2 text-xs text-muted-foreground">Scheduled for today</p>
        </Surface>
        <Surface>
          <p className="text-xs font-semibold text-muted-foreground">Next 7 days</p>
          <p className="mt-3 text-[32px] leading-none font-bold tracking-tight">{summary.upcomingWeek}</p>
          <p className="mt-2 text-xs text-muted-foreground">{summary.totalOpen} total open</p>
        </Surface>
        <Surface>
          <p className="text-xs font-semibold text-muted-foreground">On-time compliance</p>
          <p className="mt-3 text-[32px] leading-none font-bold tracking-tight text-success">{summary.complianceRate}%</p>
          <p className="mt-2 text-xs text-muted-foreground">{summary.completedThisWeek} completed this week</p>
        </Surface>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 overflow-x-auto rounded-full bg-muted p-1 scrollbar-none">
          <div className="flex min-w-max gap-1">
            {bucketTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={filters.bucket === tab.id}
                onClick={() => {
                  setViewMode("queue");
                  updateParams({ bucket: tab.id, page: null });
                }}
                className={cn(
                  "h-9 rounded-full px-3.5 text-xs font-semibold transition-colors",
                  viewMode === "queue" && filters.bucket === tab.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1 self-start rounded-full bg-muted p-1 sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode("queue")}
            className={cn("inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors", viewMode === "queue" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
          >
            <ListChecks className="size-3.5" />
            Queue
          </button>
          <button
            type="button"
            onClick={() => setViewMode("agenda")}
            className={cn("inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors", viewMode === "agenda" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
          >
            <CalendarDays className="size-3.5" />
            Agenda
          </button>
        </div>
      </div>

      {viewMode === "agenda" ? (
        <FollowUpAgenda
          items={agendaItems}
          onLogCall={openActivityForFollowUp}
          onSnooze={(item) => setSnoozingItem(item)}
        />
      ) : (
        <Surface>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                updateParams({ search: searchInput.trim() || null, page: null });
              }}
              className="flex flex-1 items-center gap-2"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  aria-label="Search follow-ups"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search lead, clinic, phone, or follow-up note…"
                  className="h-11 w-full rounded-full border border-input bg-background pr-4 pl-10 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                />
              </div>
              <button type="submit" className={cn(softPillClass, "h-11 px-4 text-xs")}>
                Search
              </button>
              <button type="button" onClick={() => setShowFilters((v) => !v)} className={cn(softPillClass, "h-11 px-4 text-xs")}>
                <SlidersHorizontal className="size-3.5" />
                Filters
              </button>
            </form>
          </div>

          {showFilters ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <FilterMenu label="Type" value={filters.type} options={typeOptions} onChange={(value) => updateParams({ type: value === "All types" ? null : value, page: null })} />
              <FilterMenu label="Priority" value={filters.priority} options={priorityOptions} onChange={(value) => updateParams({ priority: value === "All priorities" ? null : value, page: null })} />
              {canViewTeam ? (
                <FilterMenu
                  label="Rep"
                  value={selectedRepLabel}
                  options={repOptions}
                  onChange={(value) => {
                    const matched = reps.find((r) => r.name === value);
                    updateParams({ assignee: matched ? matched.code : null, page: null });
                  }}
                />
              ) : null}
            </div>
          ) : null}

          {canReassign && selectedIds.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-accent px-4 py-3">
              <span className="text-sm font-bold text-accent-foreground">{selectedIds.length} selected</span>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setBulkRescheduleOpen(true)} className={cn(softPillClass, "h-9 bg-background px-3.5 text-xs")}>
                  <Clock3 className="size-3.5" />
                  Reschedule
                </button>
                <button type="button" onClick={() => setBulkReassignOpen(true)} className={cn(primaryPillClass, "h-9 px-3.5 text-xs")}>
                  <UserRoundCheck className="size-3.5" />
                  Reassign
                </button>
                <button type="button" onClick={() => setSelectedIds([])} className="px-2 text-xs font-semibold text-muted-foreground hover:text-foreground">
                  Clear
                </button>
              </div>
            </div>
          ) : null}

          {result.items.length === 0 ? (
            <div className="py-12 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-full bg-accent text-primary">
                <CalendarClock className="size-5" />
              </span>
              <p className="mt-3 text-base font-bold">No follow-ups in this view</p>
              <p className="mt-1 text-sm text-muted-foreground">Try another time bucket or schedule a new follow-up.</p>
            </div>
          ) : (
            <>
              <div className="mt-5 hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-semibold text-muted-foreground">
                      {canReassign ? (
                        <th className="w-10 pb-3">
                          <input type="checkbox" aria-label="Select all follow-ups" checked={selectedIds.length > 0} onChange={toggleSelectAll} className="size-4 rounded accent-primary" />
                        </th>
                      ) : null}
                      <th className="pb-3">Lead</th>
                      <th className="pb-3">Type & Priority</th>
                      <th className="pb-3">Due</th>
                      <th className="pb-3">Objective</th>
                      {canViewTeam ? <th className="pb-3">Assignee</th> : null}
                      <th className="pb-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {result.items.map((item) => {
                      const isOpen = item.status === FollowUpStatus.PENDING || item.status === FollowUpStatus.SNOOZED;
                      const digits = item.clientPhone.replaceAll(/\D/g, "");
                      return (
                        <tr key={item.id} className="align-middle">
                          {canReassign ? (
                            <td className="py-3.5">
                              {isOpen ? (
                                <input type="checkbox" aria-label={`Select ${item.clientName}`} checked={selectedIds.includes(item.id)} onChange={() => toggleSelect(item.id)} className="size-4 rounded accent-primary" />
                              ) : null}
                            </td>
                          ) : null}
                          <td className="py-3.5 pr-3">
                            <div className="flex items-center gap-3">
                              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-xs font-bold text-primary">{item.clientInitials}</span>
                              <div className="min-w-0">
                                <Link href={`/leads/${item.clientCode}`} className="block truncate font-bold hover:text-primary">
                                  {item.clientName}
                                </Link>
                                <p className="truncate text-xs text-muted-foreground">
                                  {item.clientBusiness} · {item.clientPhone}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 pr-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={cn(chipClass, toneChipClasses[followUpPriorityTone(item.priority)])}>{item.type}</span>
                              <span className={cn(chipClass, toneChipClasses[pipelineStageTone(item.clientStage)])}>{item.clientStage}</span>
                            </div>
                          </td>
                          <td className="py-3.5 pr-3 whitespace-nowrap">
                            <span className={cn(chipClass, toneChipClasses[item.dueTone])}>{item.dueBadge}</span>
                            {item.snoozeCount > 0 ? <p className="mt-1 text-[11px] font-medium text-warning">Snoozed {item.snoozeCount}×</p> : null}
                          </td>
                          <td className="max-w-xs py-3.5 pr-3">
                            <p className="line-clamp-2 text-xs text-foreground/90">{item.note || item.completionNote || "—"}</p>
                          </td>
                          {canViewTeam ? <td className="py-3.5 pr-3 text-xs font-medium text-muted-foreground">{item.assignedToName}</td> : null}
                          <td className="py-3.5 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <a href={`tel:${digits}`} aria-label={`Call ${item.clientName}`} className={cn(softPillClass, "size-10 p-0")}>
                                <PhoneCall className="size-4" />
                              </a>
                              <a href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${item.clientName}`} className={cn(softPillClass, "size-10 p-0")}>
                                <MessageCircle className="size-4" />
                              </a>
                              {isOpen && canManage ? (
                                <button type="button" onClick={() => openActivityForFollowUp(item)} className={cn(primaryPillClass, "h-10 px-3.5 text-xs")}>
                                  {item.type === FollowUpType.ON_SITE_VISIT ? "Log visit" : "Log call"}
                                </button>
                              ) : null}
                              {isOpen && canManage ? (
                                <DropdownMenu>
                                  <DropdownMenuTrigger aria-label="More actions" className={cn(softPillClass, "size-10 p-0")}>
                                    <MoreHorizontal className="size-4" />
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" className="w-48 rounded-2xl">
                                    <DropdownMenuGroup>
                                      <DropdownMenuLabel>Follow-up actions</DropdownMenuLabel>
                                      <DropdownMenuItem onClick={() => setSnoozingItem(item)}>
                                        <Clock3 className="mr-2 size-4" />
                                        Snooze / reschedule
                                      </DropdownMenuItem>
                                      <DropdownMenuItem onClick={() => setCompletingItem(item)}>
                                        <Check className="mr-2 size-4" />
                                        Mark done
                                      </DropdownMenuItem>
                                      <DropdownMenuItem onClick={() => { setEditingItem(item); setScheduleOpen(true); }}>
                                        <Pencil className="mr-2 size-4" />
                                        Edit details
                                      </DropdownMenuItem>
                                      <DropdownMenuItem onClick={() => handleCancel(item)} className="text-destructive">
                                        <Trash2 className="mr-2 size-4" />
                                        Cancel follow-up
                                      </DropdownMenuItem>
                                    </DropdownMenuGroup>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 space-y-3 md:hidden">
                {result.items.map((item) => {
                  const isOpen = item.status === FollowUpStatus.PENDING || item.status === FollowUpStatus.SNOOZED;
                  const digits = item.clientPhone.replaceAll(/\D/g, "");
                  return (
                    <div key={item.id} className="rounded-2xl border border-border p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-3">
                          {canReassign && isOpen ? (
                            <input type="checkbox" aria-label={`Select ${item.clientName}`} checked={selectedIds.includes(item.id)} onChange={() => toggleSelect(item.id)} className="size-4 rounded accent-primary" />
                          ) : null}
                          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-xs font-bold text-primary">{item.clientInitials}</span>
                          <div className="min-w-0">
                            <Link href={`/leads/${item.clientCode}`} className="block truncate text-sm font-bold">
                              {item.clientName}
                            </Link>
                            <p className="truncate text-xs text-muted-foreground">{item.clientBusiness}</p>
                          </div>
                        </div>
                        <span className={cn(chipClass, toneChipClasses[item.dueTone])}>{item.dueBadge}</span>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <span className={cn(chipClass, toneChipClasses[followUpPriorityTone(item.priority)])}>{item.type}</span>
                        <span className={cn(chipClass, toneChipClasses[pipelineStageTone(item.clientStage)])}>{item.clientStage}</span>
                        {item.snoozeCount > 0 ? <span className={cn(chipClass, toneChipClasses.warning)}>Snoozed {item.snoozeCount}×</span> : null}
                      </div>

                      {item.note ? <p className="mt-2.5 text-xs text-muted-foreground">{item.note}</p> : null}

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <a href={`tel:${digits}`} className={cn(softPillClass, "size-11 p-0")} aria-label={`Call ${item.clientName}`}>
                          <PhoneCall className="size-4" />
                        </a>
                        <a href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer" className={cn(softPillClass, "size-11 p-0")} aria-label={`WhatsApp ${item.clientName}`}>
                          <MessageCircle className="size-4" />
                        </a>
                        {isOpen && canManage ? (
                          <>
                            <button type="button" onClick={() => openActivityForFollowUp(item)} className={cn(primaryPillClass, "h-11 flex-1 px-4 text-xs")}>
                              {item.type === FollowUpType.ON_SITE_VISIT ? "Log visit" : "Log call"}
                            </button>
                            <button type="button" onClick={() => setSnoozingItem(item)} className={cn(softPillClass, "h-11 px-3.5 text-xs")}>
                              Snooze
                            </button>
                            <button type="button" onClick={() => setCompletingItem(item)} aria-label="Mark done" className={cn(softPillClass, "size-11 p-0")}>
                              <Check className="size-4" />
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5">
                <PaginationControls page={result.page} totalPages={result.totalPages} total={result.total} pageSize={result.pageSize} />
              </div>
            </>
          )}
        </Surface>
      )}

      <ScheduleFollowUpDialog
        key={editingItem ? `edit-${editingItem.id}` : "new-fu"}
        open={scheduleOpen}
        onOpenChange={(open) => {
          setScheduleOpen(open);
          if (!open) setEditingItem(null);
        }}
        clients={clients}
        reps={reps}
        canReassign={canReassign}
        editing={editingItem}
      />

      <SnoozeFollowUpDialog key={snoozingItem ? `snooze-${snoozingItem.id}` : "snooze-none"} item={snoozingItem} open={Boolean(snoozingItem)} onOpenChange={(open) => !open && setSnoozingItem(null)} />

      <CompleteFollowUpDialog key={completingItem ? `complete-${completingItem.id}` : "complete-none"} item={completingItem} open={Boolean(completingItem)} onOpenChange={(open) => !open && setCompletingItem(null)} />

      <BulkReassignFollowUpsDialog open={bulkReassignOpen} onOpenChange={setBulkReassignOpen} selectedIds={selectedIds} reps={reps} onDone={() => setSelectedIds([])} />

      <BulkRescheduleFollowUpsDialog open={bulkRescheduleOpen} onOpenChange={setBulkRescheduleOpen} selectedIds={selectedIds} onDone={() => setSelectedIds([])} />

      <FollowUpFocusMode
        open={focusOpen}
        onOpenChange={setFocusOpen}
        queue={focusQueue}
        onLogCall={(item) => setLoggingCallItem(item)}
        onSnooze={(item) => setSnoozingItem(item)}
        onComplete={(item) => setCompletingItem(item)}
      />

      <QuickLogCall
        lead={loggingCallItem ? itemToLead(loggingCallItem) : null}
        completeFollowUpId={loggingCallItem?.id}
        open={Boolean(loggingCallItem)}
        onOpenChange={(open) => !open && setLoggingCallItem(null)}
      />

      <QuickLogVisit
        lead={loggingVisitItem ? itemToLead(loggingVisitItem) : null}
        completeFollowUpId={loggingVisitItem?.id}
        open={Boolean(loggingVisitItem)}
        onOpenChange={(open) => !open && setLoggingVisitItem(null)}
      />
    </div>
  );
}

