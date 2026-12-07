"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRightLeft, CalendarClock, CalendarDays, Check, Clock3, Edit3, LocateFixed, MapPin, MessageCircle, Phone, Plus, UserCheck, UserRound } from "lucide-react";
import { chipClass, primaryPillClass, softPillClass, toneChipClasses } from "@/components/shared/pill";
import { Surface, SurfaceHeader, SurfaceTitle } from "@/components/shared/surface";
import { cn } from "@/lib/utils";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useRolePreview } from "@/components/shared/role-preview";
import { hasPermission } from "@/lib/permissions";
import type { Lead } from "@/features/clients/fixtures/leads.fixture";
import { callOutcomeTone, followUpPriorityTone, FollowUpStatus, FollowUpType, leadSourceTone, pipelineStageTone, visitOutcomeTone } from "@/entities/enums";
import type { FollowUpItem } from "@/services/follow-ups.service";
import type { VisitHistoryItem } from "@/services/visits.service";
import {
  CompleteFollowUpDialog,
  ScheduleFollowUpDialog,
  SnoozeFollowUpDialog,
  type AssignableUser,
} from "@/features/follow-ups/components/follow-up-dialogs";
import {
  ActivityTimelineCard,
  ClinicEnrichmentCard,
  EditCallDialog,
  OutreachTemplatesDialog,
  type SuiteActivity,
  type SuiteCadence,
  type SuiteEnrichment,
  type SuiteTemplate,
} from "./client-suite-panels";
import { QuickLogCall } from "./quick-log-call";
import { QuickLogVisit } from "@/features/visits/components/quick-log-visit";

type CallHistoryItem = { id: string; outcome: string; stage: string; note: string; date: string; calledAt?: string; value: string | null; rep: string };
type AssignmentEvent = { from: string; to: string; by: string; date: string };

const stageClass = (stage: string) => toneChipClasses[pipelineStageTone(stage)];
const outcomeClass = (outcome: string) => toneChipClasses[callOutcomeTone(outcome)];
const visitClass = (outcome: string) => toneChipClasses[visitOutcomeTone(outcome)];

export function ClientDetail({
  lead,
  callHistory,
  visitHistory = [],
  assignmentHistory,
  followUps,
  reps,
  activities = [],
  templates = [],
  cadences = [],
  tags = [],
  enrichment,
  firstContactDate,
}: {
  lead: Lead;
  callHistory: CallHistoryItem[];
  visitHistory?: VisitHistoryItem[];
  assignmentHistory: AssignmentEvent[];
  followUps: FollowUpItem[];
  reps: AssignableUser[];
  activities?: SuiteActivity[];
  templates?: SuiteTemplate[];
  cadences?: SuiteCadence[];
  tags?: { id: number; name: string }[];
  enrichment?: SuiteEnrichment;
  firstContactDate: string;
}) {
  const currentUser = useCurrentUser();
  const { effectivePermissions } = useRolePreview();
  const canManageFollowUps = hasPermission(effectivePermissions, "followups:manage");
  const canReassignFollowUps = hasPermission(effectivePermissions, "followups:reassign");
  const canEditCalls = hasPermission(effectivePermissions, "calls:edit");
  const canDeleteCalls = hasPermission(effectivePermissions, "calls:delete");
  const canLogVisits = hasPermission(effectivePermissions, "visits:log");
  const canMergeLeads = hasPermission(effectivePermissions, "leads:merge");

  const [logOpen, setLogOpen] = useState(false);
  const [visitOpen, setVisitOpen] = useState(false);
  const [completeFollowUpId, setCompleteFollowUpId] = useState<number | undefined>(undefined);
  const [historyTab, setHistoryTab] = useState<"all" | "calls" | "visits">("all");
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [outreachOpen, setOutreachOpen] = useState(false);
  const [editingCall, setEditingCall] = useState<CallHistoryItem | null>(null);
  const [snoozingItem, setSnoozingItem] = useState<FollowUpItem | null>(null);
  const [completingItem, setCompletingItem] = useState<FollowUpItem | null>(null);

  const openFollowUps = followUps.filter((item) => item.status === FollowUpStatus.PENDING || item.status === FollowUpStatus.SNOOZED);
  const pastFollowUps = followUps.filter((item) => item.status === FollowUpStatus.COMPLETED || item.status === FollowUpStatus.CANCELLED);

  return (
    <div className="mx-auto max-w-6xl space-y-4 lg:space-y-5">
      <Link href="/leads" className="inline-flex h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
        <ArrowLeft className="size-4" strokeWidth={1.75} />
        Back to leads
      </Link>

      <Surface>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-full bg-accent text-base font-bold text-primary">{lead.initials}</span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-bold tracking-tight">{lead.name}</h2>
                <span className={cn(chipClass, stageClass(lead.stage))}>{lead.stage}</span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{lead.business}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {lead.phone} · {lead.id}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={`tel:${lead.phone.replaceAll(/\D/g, "")}`} aria-label={`Call ${lead.name}`} className={cn(primaryPillClass, "grid size-11 place-items-center rounded-full p-0")}>
              <Phone className="size-5" strokeWidth={1.75} />
            </a>
            <button type="button" onClick={() => setOutreachOpen(true)} aria-label={`Outreach templates for ${lead.name}`} className={cn(softPillClass, "h-11 px-4 text-sm")}>
              <MessageCircle className="size-4" strokeWidth={1.75} />
              Message
            </button>
            {canManageFollowUps ? (
              <button type="button" onClick={() => setScheduleOpen(true)} className={cn(softPillClass, "h-11 px-4 text-sm")}>
                <CalendarClock className="size-4" strokeWidth={1.75} />
                Schedule
              </button>
            ) : null}
            {canLogVisits ? (
              <button
                type="button"
                onClick={() => {
                  setCompleteFollowUpId(openFollowUps.find((f) => f.type === FollowUpType.ON_SITE_VISIT)?.id ?? openFollowUps[0]?.id);
                  setVisitOpen(true);
                }}
                className={cn(softPillClass, "h-11 px-4 text-sm")}
              >
                <MapPin className="size-4" strokeWidth={1.75} />
                Log visit
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setCompleteFollowUpId(openFollowUps[0]?.id);
                setLogOpen(true);
              }}
              className={cn(primaryPillClass, "h-11 px-5 text-sm")}
            >
              <Plus className="size-4" strokeWidth={2.5} />
              Log call
            </button>
          </div>
        </div>
        <div className="mt-6 grid gap-3 border-t border-border pt-5 sm:grid-cols-2 lg:grid-cols-5">
          <ProfileMetric icon={UserRound} label="Assigned to" value={lead.assignee} />
          <ProfileMetric icon={CalendarDays} label="First contact" value={firstContactDate} />
          <ProfileMetric icon={Phone} label="Calls logged" value={`${lead.callCount} calls`} />
          <ProfileMetric icon={MapPin} label="Visits logged" value={`${visitHistory.length} visits`} />
          <ProfileMetric icon={CalendarDays} label="Next follow-up" value={lead.nextFollowUp} />
        </div>
      </Surface>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px] xl:gap-5">
        <div className="space-y-4 lg:space-y-5">
          <Surface>
            <SurfaceHeader>
              <div>
                <SurfaceTitle>Follow-ups</SurfaceTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  {openFollowUps.length} open · {pastFollowUps.length} completed or cancelled
                </p>
              </div>
              {canManageFollowUps ? (
                <button type="button" onClick={() => setScheduleOpen(true)} className={cn(softPillClass, "h-9 px-4 text-xs font-bold")}>
                  <Plus className="size-3.5" />
                  Schedule
                </button>
              ) : null}
            </SurfaceHeader>

            {followUps.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">No follow-ups scheduled for this lead yet.</p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {followUps.slice(0, 8).map((item) => {
                  const isOpen = item.status === FollowUpStatus.PENDING || item.status === FollowUpStatus.SNOOZED;
                  return (
                    <li key={item.id} className="rounded-2xl bg-muted/65 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={cn(chipClass, toneChipClasses[followUpPriorityTone(item.priority)])}>{item.type}</span>
                          <span className={cn(chipClass, toneChipClasses[item.dueTone])}>{item.dueBadge}</span>
                          {item.snoozeCount > 0 ? <span className={cn(chipClass, toneChipClasses.warning)}>Snoozed {item.snoozeCount}×</span> : null}
                        </div>
                        <span className="text-xs text-muted-foreground">{item.assignedToName}</span>
                      </div>
                      {item.note || item.completionNote ? <p className="mt-2 text-sm text-foreground/90">{item.note || item.completionNote}</p> : null}
                      {isOpen && canManageFollowUps ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setCompleteFollowUpId(item.id);
                              if (item.type === FollowUpType.ON_SITE_VISIT && canLogVisits) setVisitOpen(true);
                              else setLogOpen(true);
                            }}
                            className={cn(primaryPillClass, "h-9 px-3.5 text-xs")}
                          >
                            {item.type === FollowUpType.ON_SITE_VISIT ? "Log visit & complete" : "Log call & complete"}
                          </button>
                          <button type="button" onClick={() => setSnoozingItem(item)} className={cn(softPillClass, "h-9 px-3 text-xs")}>
                            <Clock3 className="size-3.5" />
                            Snooze
                          </button>
                          <button type="button" onClick={() => setCompletingItem(item)} className={cn(softPillClass, "h-9 px-3 text-xs")}>
                            <Check className="size-3.5" />
                            Mark done
                          </button>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Surface>

          <Surface>
            <SurfaceHeader className="flex-wrap gap-3">
              <div>
                <SurfaceTitle>Interaction history</SurfaceTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  {callHistory.length} calls · {visitHistory.length} field visits · newest first
                </p>
              </div>
              <div className="flex rounded-full bg-muted p-1">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "calls", label: `Calls (${callHistory.length})` },
                    { id: "visits", label: `Visits (${visitHistory.length})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setHistoryTab(tab.id)}
                    className={cn("h-8 rounded-full px-3 text-xs font-semibold transition-colors", historyTab === tab.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground")}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </SurfaceHeader>
            <ol className="mt-6 space-y-3">
              {[
                ...(historyTab === "visits" ? [] : callHistory.map((c) => ({ kind: "call" as const, sortAt: c.calledAt ?? c.date, call: c }))),
                ...(historyTab === "calls" ? [] : visitHistory.map((v) => ({ kind: "visit" as const, sortAt: v.visitedAt, visit: v }))),
              ]
                .sort((a, b) => (b.sortAt > a.sortAt ? 1 : -1))
                .map((entry) =>
                  entry.kind === "call" ? (
                    <li key={entry.call.id} className="rounded-2xl bg-muted/65 p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex size-7 items-center justify-center rounded-full bg-accent text-primary">
                          <Phone className="size-3.5" strokeWidth={1.75} />
                        </span>
                        <span className={cn(chipClass, outcomeClass(entry.call.outcome))}>{entry.call.outcome}</span>
                        <span className="text-xs font-semibold text-muted-foreground">{entry.call.stage}</span>
                        <span className="ml-auto text-xs text-muted-foreground">{entry.call.date}</span>
                      </div>
                      <p className="mt-3 text-sm leading-6 text-foreground">{entry.call.note}</p>
                      <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                        <span>{entry.call.rep}</span>
                        <div className="flex items-center gap-3">
                          {entry.call.value ? <span className="font-bold text-success">{entry.call.value}</span> : null}
                          {canEditCalls ? (
                            <button type="button" onClick={() => setEditingCall(entry.call)} aria-label={`Edit ${entry.call.outcome} call`} className="inline-flex items-center gap-1 font-semibold hover:text-foreground">
                              <Edit3 className="size-3.5" strokeWidth={1.75} />
                              Edit
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </li>
                  ) : (
                    <li key={entry.visit.id} className="rounded-2xl bg-muted/65 p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex size-7 items-center justify-center rounded-full bg-primary/12 text-primary">
                          <MapPin className="size-3.5" strokeWidth={1.75} />
                        </span>
                        <span className={cn(chipClass, visitClass(entry.visit.outcome))}>{entry.visit.outcome}</span>
                        <span className="text-xs font-semibold text-muted-foreground">{entry.visit.visitType} · {entry.visit.stage}</span>
                        <span className="ml-auto text-xs text-muted-foreground">{entry.visit.date}</span>
                      </div>
                      <p className="mt-3 text-sm leading-6 text-foreground">{entry.visit.note}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          {entry.visit.decisionMakerMet ? <UserCheck className="size-3.5 text-success" strokeWidth={2} /> : null}
                          Met: {entry.visit.contactPersonMet}
                        </span>
                        {entry.visit.locationAddress !== "—" ? (
                          <span className="inline-flex items-center gap-1">
                            {entry.visit.hasGps ? <LocateFixed className="size-3.5 text-success" strokeWidth={2} /> : <MapPin className="size-3.5" strokeWidth={1.75} />}
                            {entry.visit.locationAddress}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                        <span>{entry.visit.rep}</span>
                        {entry.visit.value ? <span className="font-bold text-success">{entry.visit.value}</span> : null}
                      </div>
                    </li>
                  ),
                )}
            </ol>
          </Surface>

          <ActivityTimelineCard clientCode={lead.id} activities={activities} />
        </div>

        <div className="space-y-4 lg:space-y-5">
          {enrichment ? <ClinicEnrichmentCard clientCode={lead.id} enrichment={enrichment} cadences={cadences} tags={tags} canMerge={canMergeLeads} /> : null}
          <Surface>
            <SurfaceTitle>Lead context</SurfaceTitle>
            <dl className="mt-5 space-y-4 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Lead source</dt>
                <dd className="mt-1">
                  <span className={cn(chipClass, toneChipClasses[leadSourceTone(lead.leadSource ?? "Campaign")])}>{lead.leadSource ?? "Campaign"}</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Campaign</dt>
                <dd className="mt-1 font-bold">{lead.campaign}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Project</dt>
                <dd className="mt-1 font-bold">{lead.project}</dd>
              </div>
              {lead.address || lead.landmark ? (
                <div>
                  <dt className="text-xs text-muted-foreground">Clinic address</dt>
                  <dd className="mt-1 font-medium">{lead.address ?? lead.landmark}</dd>
                  {lead.latitude && lead.longitude ? (
                    <a
                      href={`https://maps.google.com/?q=${lead.latitude},${lead.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      <LocateFixed className="size-3.5" strokeWidth={1.75} />
                      Open pinned location
                    </a>
                  ) : null}
                </div>
              ) : null}
              <div>
                <dt className="text-xs text-muted-foreground">Current stage</dt>
                <dd className="mt-1">
                  <span className={cn(chipClass, stageClass(lead.stage))}>{lead.stage}</span>
                </dd>
              </div>
            </dl>
          </Surface>

          <Surface>
            <SurfaceHeader>
              <SurfaceTitle>Assignment history</SurfaceTitle>
              <ArrowRightLeft className="size-4 text-muted-foreground" strokeWidth={1.75} />
            </SurfaceHeader>
            <ol className="mt-5 space-y-4">
              {assignmentHistory.map((event, index) => (
                <li key={`${event.date}-${index}`} className="flex gap-3">
                  <span className="mt-1 grid size-7 shrink-0 place-items-center rounded-full bg-accent text-primary">
                    <ArrowRightLeft className="size-3.5" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      {event.from} → {event.to}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      by {event.by} · {event.date}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Surface>
        </div>
      </div>

      <QuickLogCall
        lead={lead}
        completeFollowUpId={completeFollowUpId}
        open={logOpen}
        onOpenChange={(open) => {
          setLogOpen(open);
          if (!open) setCompleteFollowUpId(undefined);
        }}
      />

      <QuickLogVisit
        lead={lead}
        completeFollowUpId={completeFollowUpId}
        open={visitOpen}
        onOpenChange={(open) => {
          setVisitOpen(open);
          if (!open) setCompleteFollowUpId(undefined);
        }}
      />

      <ScheduleFollowUpDialog open={scheduleOpen} onOpenChange={setScheduleOpen} fixedClientCode={lead.id} reps={reps} canReassign={canReassignFollowUps} />

      <SnoozeFollowUpDialog key={snoozingItem ? `cd-snooze-${snoozingItem.id}` : "cd-snooze-none"} item={snoozingItem} open={Boolean(snoozingItem)} onOpenChange={(open) => !open && setSnoozingItem(null)} />

      <CompleteFollowUpDialog key={completingItem ? `cd-comp-${completingItem.id}` : "cd-comp-none"} item={completingItem} open={Boolean(completingItem)} onOpenChange={(open) => !open && setCompletingItem(null)} />

      <OutreachTemplatesDialog
        open={outreachOpen}
        onOpenChange={setOutreachOpen}
        clientCode={lead.id}
        clientName={lead.name}
        clinicName={lead.business}
        phone={lead.phone}
        email={enrichment?.email ?? null}
        repName={currentUser.name || "Sales Rep"}
        templates={templates}
      />

      <EditCallDialog
        key={editingCall ? `edit-${editingCall.id}` : "edit-call-none"}
        call={editingCall}
        clientCode={lead.id}
        open={Boolean(editingCall)}
        onOpenChange={(open) => !open && setEditingCall(null)}
        canDelete={canDeleteCalls}
      />
    </div>
  );
}

function ProfileMetric({ icon: Icon, label, value }: { icon: typeof UserRound; label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-primary">
        <Icon className="size-4" strokeWidth={1.75} />
      </span>
      <span className="min-w-0">
        <span className="block text-xs text-muted-foreground">{label}</span>
        <span className="mt-0.5 block truncate text-sm font-bold">{value}</span>
      </span>
    </div>
  );
}
