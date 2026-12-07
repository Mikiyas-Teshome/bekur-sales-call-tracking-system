"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Building2, Check, ChevronDown, LocateFixed, MapPin, Search, ShieldCheck } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { primaryPillClass, softPillClass } from "@/components/shared/pill";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { cn } from "@/lib/utils";
import type { Lead } from "@/features/clients/fixtures/leads.fixture";
import { logWalkInVisitAction, searchLeadsForVisitAction } from "@/actions/visits";
import {
  ClinicType,
  decisionMakerMetOutcomes,
  FollowUpType,
  LeadSource,
  PipelineStage,
  pipelineStageGroups,
  VisitOutcome,
  visitOutcomeGroups,
  VisitType,
} from "@/entities/enums";
import { QuickLogVisit } from "./quick-log-visit";

const selectClass = "h-11 w-full appearance-none rounded-full border border-input bg-background px-4 pr-10 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";
const inputClass = "h-11 w-full rounded-full border border-input bg-background px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

const fieldSources: LeadSource[] = [LeadSource.FIELD_WALK_IN, LeadSource.FIELD_REFERRAL, LeadSource.EVENT_EXPO, LeadSource.PARTNER];

export type ProjectOption = { code: string; name: string };

export function LogWalkInDialog({
  open,
  onOpenChange,
  projectOptions = [],
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectOptions?: ProjectOption[];
}) {
  const [mode, setMode] = useState<"walkin" | "existing">("walkin");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Lead[]>([]);
  const [searching, startSearch] = useTransition();
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);

  const [businessName, setBusinessName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [leadSource, setLeadSource] = useState<LeadSource>(LeadSource.FIELD_WALK_IN);
  const [clinicType, setClinicType] = useState<string>("");
  const [projectCode, setProjectCode] = useState<string>(projectOptions[0]?.code ?? "");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [visitType, setVisitType] = useState<VisitType>(VisitType.COLD_WALK_IN);
  const [outcome, setOutcome] = useState<VisitOutcome>(VisitOutcome.MET_INTERESTED);
  const [stage, setStage] = useState<PipelineStage>(PipelineStage.CONTACTED);
  const [contactPersonMet, setContactPersonMet] = useState("");
  const [decisionMakerMet, setDecisionMakerMet] = useState(true);
  const [dealValue, setDealValue] = useState("");
  const [note, setNote] = useState("");
  const [nextFollowUpDate, setNextFollowUpDate] = useState("");
  const [gpsCoords, setGpsCoords] = useState<{ lat: string; lng: string; accuracy: number } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdCode, setCreatedCode] = useState<string | null>(null);
  const [pending, startSubmit] = useTransition();
  const router = useRouter();

  if (selectedLead) {
    return (
      <QuickLogVisit
        lead={selectedLead}
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setSelectedLead(null);
          onOpenChange(nextOpen);
        }}
      />
    );
  }

  const runSearch = (query: string) => {
    setSearchQuery(query);
    if (query.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    startSearch(async () => {
      const results = await searchLeadsForVisitAction(query);
      setSearchResults(results);
    });
  };

  const captureGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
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
      () => setGpsLoading(false),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const submitWalkIn = () => {
    setError(null);
    if (stage === PipelineStage.CLOSED_WON && !dealValue.trim()) {
      setError("Enter the deal value when marking Closed Won.");
      return;
    }
    startSubmit(async () => {
      const result = await logWalkInVisitAction({
        displayName,
        phone,
        businessName: businessName || undefined,
        leadSource,
        projectCode: projectCode || undefined,
        clinicType: clinicType ? (clinicType as ClinicType) : undefined,
        city: city || undefined,
        address: address || undefined,
        visitType,
        outcome,
        outcomeNote: note,
        pipelineStageAfter: stage,
        dealValue: stage === PipelineStage.CLOSED_WON ? dealValue.trim() : undefined,
        contactPersonMet: contactPersonMet.trim() || displayName.trim(),
        decisionMakerMet,
        locationAddress: address || undefined,
        checkInLat: gpsCoords?.lat,
        checkInLng: gpsCoords?.lng,
        checkInAccuracyMeters: gpsCoords?.accuracy,
        nextFollowUpDate: nextFollowUpDate || undefined,
        nextFollowUpType: nextFollowUpDate ? FollowUpType.ON_SITE_VISIT : undefined,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCreatedCode(result.clientCode);
      router.refresh();
    });
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setCreatedCode(null);
        onOpenChange(next);
      }}
      title="Log field visit"
      description="Create a walk-in clinic lead or pick an existing lead."
    >
      {createdCode ? (
        <div className="space-y-5 py-6 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-success/12 text-success">
            <Check className="size-7" strokeWidth={2.25} />
          </span>
          <div>
            <p className="text-lg font-bold tracking-tight">Walk-in lead & visit saved</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Created {createdCode} · {businessName || displayName}
            </p>
          </div>
          <button type="button" onClick={() => onOpenChange(false)} className={cn(primaryPillClass, "h-12 w-full text-sm")}>
            Done
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 rounded-full bg-muted p-1">
            <button
              type="button"
              onClick={() => setMode("walkin")}
              className={cn(
                "h-9 rounded-full text-xs font-semibold transition-colors",
                mode === "walkin" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground",
              )}
            >
              New walk-in clinic
            </button>
            <button
              type="button"
              onClick={() => setMode("existing")}
              className={cn(
                "h-9 rounded-full text-xs font-semibold transition-colors",
                mode === "existing" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground",
              )}
            >
              Existing lead
            </button>
          </div>

          {mode === "existing" ? (
            <div className="space-y-3">
              <label className="relative block">
                <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
                <input
                  value={searchQuery}
                  onChange={(e) => runSearch(e.target.value)}
                  placeholder="Search clinic, contact name, phone, or CL-code..."
                  className="h-11 w-full rounded-full border border-input bg-background pr-4 pl-10 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                />
              </label>
              <div className="max-h-72 space-y-1.5 overflow-y-auto">
                {searching ? <p className="px-2 py-4 text-center text-xs text-muted-foreground">Searching leads...</p> : null}
                {!searching && searchQuery.trim().length >= 2 && searchResults.length === 0 ? (
                  <p className="px-2 py-4 text-center text-xs text-muted-foreground">No matching leads found. Switch to &ldquo;New walk-in clinic&rdquo; to add one.</p>
                ) : null}
                {searchResults.map((lead) => (
                  <button
                    key={lead.id}
                    type="button"
                    onClick={() => setSelectedLead(lead)}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl border border-border px-3.5 py-2.5 text-left hover:bg-muted/70"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">{lead.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{lead.business} · {lead.phone}</p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-primary">Select</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-muted/60 px-3.5 py-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <MapPin className="size-4 text-primary" strokeWidth={1.75} />
                  <span>{gpsCoords ? `GPS captured (±${gpsCoords.accuracy}m)` : "Capture clinic GPS location"}</span>
                </div>
                <button type="button" onClick={captureGps} disabled={gpsLoading} className={cn(softPillClass, "h-9 px-3 text-xs")}>
                  <LocateFixed className="size-3.5" strokeWidth={1.75} />
                  {gpsLoading ? "Locating..." : gpsCoords ? "Refresh GPS" : "Check in GPS"}
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-muted-foreground">Clinic / business name</span>
                  <div className="relative">
                    <Building2 className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
                    <input value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="Selam Dental Clinic" className="h-11 w-full rounded-full border border-input bg-background pr-4 pl-10 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50" />
                  </div>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-muted-foreground">Contact person *</span>
                  <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Dr. Dawit Kebede" className={inputClass} />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-muted-foreground">Phone number *</span>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+251 91 234 5678" className={inputClass} />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-muted-foreground">Lead source</span>
                  <div className="relative">
                    <select value={leadSource} onChange={(e) => setLeadSource(e.target.value as LeadSource)} className={selectClass}>
                      {fieldSources.map((src) => (
                        <option key={src} value={src}>{src}</option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
                  </div>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-muted-foreground">Clinic type</span>
                  <div className="relative">
                    <select value={clinicType} onChange={(e) => setClinicType(e.target.value)} className={selectClass}>
                      <option value="">Optional</option>
                      {Object.values(ClinicType).map((type) => (
                        <option key={type} value={type}>{type}</option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
                  </div>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-muted-foreground">City / area</span>
                  <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Addis Ababa" className={inputClass} />
                </label>
                {projectOptions.length ? (
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-muted-foreground">Project / territory</span>
                    <div className="relative">
                      <select value={projectCode} onChange={(e) => setProjectCode(e.target.value)} className={selectClass}>
                        <option value="">None</option>
                        {projectOptions.map((project) => (
                          <option key={project.code} value={project.code}>{project.name}</option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
                    </div>
                  </label>
                ) : null}
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-muted-foreground">Street address / landmark</span>
                <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Bole Atlas, next to ..." className={inputClass} />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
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
                <div className="flex items-center justify-between rounded-2xl border border-border px-4 py-2 sm:mt-5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="size-4 text-primary" strokeWidth={1.75} />
                    <span className="text-sm font-medium">Decision maker met</span>
                  </div>
                  <Switch checked={decisionMakerMet} onCheckedChange={setDecisionMakerMet} aria-label="Decision maker met" />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-muted-foreground">Visit outcome</span>
                  <div className="relative">
                    <select
                      value={outcome}
                      onChange={(e) => {
                        const next = e.target.value as VisitOutcome;
                        setOutcome(next);
                        setDecisionMakerMet(decisionMakerMetOutcomes.includes(next));
                      }}
                      className={selectClass}
                    >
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
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-muted-foreground">Pipeline stage</span>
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

              {stage === PipelineStage.CLOSED_WON ? (
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-muted-foreground">Deal value</span>
                  <input type="number" min="0" step="0.01" value={dealValue} onChange={(e) => setDealValue(e.target.value)} placeholder="e.g. 4200" className={inputClass} />
                </label>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-muted-foreground">Person met (if different)</span>
                  <input value={contactPersonMet} onChange={(e) => setContactPersonMet(e.target.value)} placeholder="Receptionist / Owner" className={inputClass} />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-muted-foreground">Next follow-up date</span>
                  <input type="date" value={nextFollowUpDate} onChange={(e) => setNextFollowUpDate(e.target.value)} className={inputClass} />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-muted-foreground">Visit report note *</span>
                <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="What happened during the walk-in visit?" className="rounded-2xl" />
              </label>

              {error ? <p className="rounded-2xl bg-destructive/10 px-4 py-2.5 text-sm font-medium text-destructive">{error}</p> : null}

              <button type="button" onClick={submitWalkIn} disabled={pending} className={cn(primaryPillClass, "h-12 w-full text-sm disabled:opacity-50")}>
                {pending ? "Saving..." : "Save walk-in & visit"}
              </button>
            </div>
          )}
        </div>
      )}
    </ResponsiveDialog>
  );
}
