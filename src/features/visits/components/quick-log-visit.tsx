"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Check, ChevronDown, LocateFixed, MapPin, ShieldCheck } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { primaryPillClass, softPillClass } from "@/components/shared/pill";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { cn } from "@/lib/utils";
import type { Lead } from "@/features/clients/fixtures/leads.fixture";
import { logVisitAction } from "@/actions/visits";
import {
  decisionMakerMetOutcomes,
  FollowUpPriority,
  FollowUpType,
  LossReason,
  PipelineStage,
  pipelineStageGroups,
  VisitOutcome,
  visitOutcomeGroups,
  VisitType,
} from "@/entities/enums";

const selectClass = "h-11 w-full appearance-none rounded-full border border-input bg-background px-4 pr-10 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";
const inputClass = "h-11 w-full rounded-full border border-input bg-background px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

const pipelineStageValues = new Set<string>(Object.values(PipelineStage));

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

type QuickLogVisitProps = {
  lead: Lead | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  completeFollowUpId?: number;
};

function VisitForm({ lead, completeFollowUpId, onComplete }: { lead: Lead; completeFollowUpId?: number; onComplete: () => void }) {
  const [visitType, setVisitType] = useState<VisitType>(VisitType.SCHEDULED_VISIT);
  const [outcome, setOutcome] = useState<VisitOutcome>(VisitOutcome.MET_INTERESTED);
  const [stage, setStage] = useState<PipelineStage>(pipelineStageValues.has(lead.stage) ? (lead.stage as PipelineStage) : PipelineStage.CONTACTED);
  const [contactPersonMet, setContactPersonMet] = useState(lead.name);
  const [decisionMakerMet, setDecisionMakerMet] = useState(true);
  const [dealValue, setDealValue] = useState("");
  const [lossReason, setLossReason] = useState("");
  const [locationAddress, setLocationAddress] = useState(lead.address ?? "");
  const [gpsCoords, setGpsCoords] = useState<{ lat: string; lng: string; accuracy: number } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [showFieldIntel, setShowFieldIntel] = useState(false);
  const [competitorObserved, setCompetitorObserved] = useState("");
  const [materialsLeft, setMaterialsLeft] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("");
  const [visitedAt, setVisitedAt] = useState(nowForDatetimeLocal());
  const [note, setNote] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [followUpTime, setFollowUpTime] = useState("");
  const [followUpType, setFollowUpType] = useState<FollowUpType>(FollowUpType.ON_SITE_VISIT);
  const [followUpPriority, setFollowUpPriority] = useState<FollowUpPriority>(FollowUpPriority.NORMAL);
  const [followUpNote, setFollowUpNote] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const needsLossReason = stage === PipelineStage.CLOSED_LOST || stage === PipelineStage.UNQUALIFIED;
  const isWon = stage === PipelineStage.CLOSED_WON;

  const handleOutcomeChange = (next: VisitOutcome) => {
    setOutcome(next);
    setDecisionMakerMet(decisionMakerMetOutcomes.includes(next));
    if (next === VisitOutcome.CONVERTED_SALE) setStage(PipelineStage.CLOSED_WON);
    else if (next === VisitOutcome.MET_DEMO_GIVEN && stage === PipelineStage.NEW_LEAD) setStage(PipelineStage.DEMO_COMPLETED);
    else if (next === VisitOutcome.MET_PROPOSAL_HANDED) setStage(PipelineStage.PROPOSAL_SENT);
  };

  const captureGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError("GPS is unavailable in this browser.");
      return;
    }
    setGpsError(null);
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({
          lat: pos.coords.latitude.toFixed(7),
          lng: pos.coords.longitude.toFixed(7),
          accuracy: Math.round(pos.coords.accuracy),
        });
        setGpsLoading(false);
      },
      () => {
        setGpsError("Location permission denied or unavailable.");
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  };

  const submit = () => {
    setError(null);
    if (needsLossReason && !lossReason) {
      setError("Select a loss reason when marking a lead Closed Lost or Unqualified.");
      return;
    }
    if (isWon && !dealValue.trim()) {
      setError("Enter the deal value when marking a visit Closed Won.");
      return;
    }
    startTransition(async () => {
      const result = await logVisitAction({
        clientCode: lead.id,
        visitType,
        outcome,
        outcomeNote: note,
        pipelineStageAfter: stage,
        dealValue: isWon && dealValue.trim() ? dealValue.trim() : undefined,
        contactPersonMet: contactPersonMet.trim() || undefined,
        decisionMakerMet,
        competitorObserved: competitorObserved.trim() || undefined,
        materialsLeft: materialsLeft.trim() || undefined,
        locationAddress: locationAddress.trim() || undefined,
        checkInLat: gpsCoords?.lat,
        checkInLng: gpsCoords?.lng,
        checkInAccuracyMeters: gpsCoords?.accuracy,
        durationMinutes: durationMinutes.trim() ? Number(durationMinutes) : undefined,
        nextFollowUpDate: followUp || undefined,
        nextFollowUpTime: followUp && followUpTime ? followUpTime : undefined,
        nextFollowUpType: followUp ? followUpType : undefined,
        nextFollowUpPriority: followUp ? followUpPriority : undefined,
        nextFollowUpNote: followUp && followUpNote.trim() ? followUpNote.trim() : undefined,
        completeFollowUpId,
        lossReason: needsLossReason && lossReason ? (lossReason as LossReason) : undefined,
        visitedAt: visitedAt || undefined,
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
      <div className="space-y-5 py-6 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-success/12 text-success">
          <Check className="size-7" strokeWidth={2.25} />
        </span>
        <div>
          <p className="text-lg font-bold tracking-tight">Visit logged</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {lead.name} · {outcome} · Stage is now {stage}
          </p>
        </div>
        <button type="button" onClick={onComplete} className={cn(primaryPillClass, "h-12 w-full text-sm")}>
          Done
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-muted/60 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <MapPin className="size-4 shrink-0 text-primary" strokeWidth={1.75} />
          <span className="truncate text-xs font-semibold">
            {gpsCoords ? `GPS checked in (±${gpsCoords.accuracy}m)` : "Optional location check-in"}
          </span>
        </div>
        <button
          type="button"
          onClick={captureGps}
          disabled={gpsLoading}
          className={cn(softPillClass, "h-9 px-3 text-xs")}
        >
          <LocateFixed className="size-3.5" strokeWidth={1.75} />
          {gpsLoading ? "Locating..." : gpsCoords ? "Refresh GPS" : "Check in GPS"}
        </button>
      </div>
      {gpsError ? <p className="text-xs text-muted-foreground">{gpsError}</p> : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-muted-foreground">Visit type</span>
          <div className="relative">
            <select value={visitType} onChange={(e) => setVisitType(e.target.value as VisitType)} className={selectClass}>
              {Object.values(VisitType).map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
          </div>
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-muted-foreground">Visit date & time</span>
          <input type="datetime-local" value={visitedAt} onChange={(e) => setVisitedAt(e.target.value)} className={inputClass} />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-muted-foreground">Person met</span>
          <input
            value={contactPersonMet}
            onChange={(e) => setContactPersonMet(e.target.value)}
            placeholder="e.g. Dr. Abebe · Medical Director"
            className={inputClass}
          />
        </label>

        <div className="flex items-center justify-between rounded-2xl border border-border px-4 py-2.5 sm:mt-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary" strokeWidth={1.75} />
            <span className="text-sm font-medium">Decision maker met</span>
          </div>
          <Switch checked={decisionMakerMet} onCheckedChange={setDecisionMakerMet} aria-label="Decision maker met" />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-muted-foreground">Visit outcome</span>
          <div className="relative">
            <select value={outcome} onChange={(e) => handleOutcomeChange(e.target.value as VisitOutcome)} className={selectClass}>
              {visitOutcomeGroups.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.outcomes.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
          </div>
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-muted-foreground">Pipeline stage after</span>
          <div className="relative">
            <select value={stage} onChange={(e) => setStage(e.target.value as PipelineStage)} className={selectClass}>
              {pipelineStageGroups.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.stages.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
          </div>
        </label>
      </div>

      {isWon ? (
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-muted-foreground">Deal value (USD / ETB)</span>
          <input type="number" min="0" step="0.01" value={dealValue} onChange={(e) => setDealValue(e.target.value)} placeholder="e.g. 4200" className={inputClass} />
        </label>
      ) : null}

      {needsLossReason ? (
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-muted-foreground">Loss reason</span>
          <div className="relative">
            <select value={lossReason} onChange={(e) => setLossReason(e.target.value)} className={selectClass}>
              <option value="">Select reason</option>
              {Object.values(LossReason).map((reason) => (
                <option key={reason} value={reason}>{reason}</option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
          </div>
        </label>
      ) : null}

      <label className="block space-y-1.5">
        <span className="text-xs font-semibold text-muted-foreground">Visit report note</span>
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          placeholder="Summarize what was discussed on-site, clinic interest, and blockers..."
          className="rounded-2xl"
        />
      </label>

      <div>
        <button
          type="button"
          onClick={() => setShowFieldIntel((v) => !v)}
          className="inline-flex h-9 items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
        >
          {showFieldIntel ? "Hide field details" : "Add clinic address, competitor & materials"}
        </button>
        {showFieldIntel ? (
          <div className="mt-2 grid gap-3 rounded-2xl border border-border p-3.5 sm:grid-cols-2">
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-semibold text-muted-foreground">Clinic address / landmark</span>
              <input value={locationAddress} onChange={(e) => setLocationAddress(e.target.value)} placeholder="Bole Medhanialem, near ..." className={inputClass} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-muted-foreground">Competitor / system observed</span>
              <input value={competitorObserved} onChange={(e) => setCompetitorObserved(e.target.value)} placeholder="Paper cards, Excel, etc." className={inputClass} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-muted-foreground">Materials left</span>
              <input value={materialsLeft} onChange={(e) => setMaterialsLeft(e.target.value)} placeholder="Brochure, price sheet" className={inputClass} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-muted-foreground">Duration (minutes)</span>
              <input type="number" min="1" value={durationMinutes} onChange={(e) => setDurationMinutes(e.target.value)} placeholder="25" className={inputClass} />
            </label>
          </div>
        ) : null}
      </div>

      <div className="space-y-2 rounded-2xl border border-border p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <CalendarDays className="size-3.5" strokeWidth={1.75} />
            Next follow-up (optional)
          </span>
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: "Tomorrow", days: 1 },
              { label: "+3 days", days: 3 },
              { label: "Next week", days: 7 },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setFollowUp(daysFromNow(preset.days))}
                className="h-7 rounded-full bg-accent px-2.5 text-[11px] font-semibold text-accent-foreground hover:bg-primary hover:text-primary-foreground"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <input type="date" value={followUp} onChange={(e) => setFollowUp(e.target.value)} className={inputClass} aria-label="Next follow-up date" />
          <input type="time" value={followUpTime} onChange={(e) => setFollowUpTime(e.target.value)} className={inputClass} aria-label="Next follow-up time" />
          <div className="relative">
            <select value={followUpType} onChange={(e) => setFollowUpType(e.target.value as FollowUpType)} className={selectClass} aria-label="Follow-up type">
              {Object.values(FollowUpType).map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
          </div>
        </div>
        {followUp ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="relative">
              <select value={followUpPriority} onChange={(e) => setFollowUpPriority(e.target.value as FollowUpPriority)} className={selectClass} aria-label="Follow-up priority">
                {Object.values(FollowUpPriority).map((priority) => (
                  <option key={priority} value={priority}>{priority} priority</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
            </div>
            <input value={followUpNote} onChange={(e) => setFollowUpNote(e.target.value)} placeholder="Follow-up note..." className={inputClass} />
          </div>
        ) : null}
      </div>

      {error ? <p className="rounded-2xl bg-destructive/10 px-4 py-2.5 text-sm font-medium text-destructive">{error}</p> : null}

      <button type="button" onClick={submit} disabled={pending} className={cn(primaryPillClass, "h-12 w-full text-sm disabled:opacity-50")}>
        {pending ? "Saving visit..." : "Save visit report"}
      </button>
    </div>
  );
}

export function QuickLogVisit({ lead, open, onOpenChange, completeFollowUpId }: QuickLogVisitProps) {
  if (!lead) return null;

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Log visit · ${lead.name}`}
      description={`${lead.business} · ${lead.phone}`}
    >
      <VisitForm key={`${lead.id}-${completeFollowUpId ?? "new"}`} lead={lead} completeFollowUpId={completeFollowUpId} onComplete={() => onOpenChange(false)} />
    </ResponsiveDialog>
  );
}
