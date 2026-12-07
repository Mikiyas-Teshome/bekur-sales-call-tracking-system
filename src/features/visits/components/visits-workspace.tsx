"use client";

import Link from "next/link";
import { useState } from "react";
import { LocateFixed, MapPin, Plus, Search, SearchX, SlidersHorizontal, UserCheck, X } from "lucide-react";
import { FilterMenu } from "@/components/shared/filter-menu";
import { Surface, SurfaceHeader, SurfaceTitle } from "@/components/shared/surface";
import { PaginationControls } from "@/components/shared/pagination-controls";
import { chipClass, primaryPillClass, softPillClass, toneChipClasses } from "@/components/shared/pill";
import { useRolePreview } from "@/components/shared/role-preview";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { useSearchParamsUpdater } from "@/lib/use-search-params-updater";
import type { Paginated } from "@/lib/pagination";
import type { VisitLogRow, VisitSummaryStats } from "@/services/visits.service";
import { pipelineStageTone, visitOutcomeTone } from "@/entities/enums";
import { LogWalkInDialog, type ProjectOption } from "./log-walk-in-dialog";

type RepOption = { code: string; name: string };
type Filters = { search: string; outcome: string; visitType: string; rep: string };

const outcomeTone = (outcome: string) => toneChipClasses[visitOutcomeTone(outcome)];
const stageTone = (stage: string) => toneChipClasses[pipelineStageTone(stage)];

export function VisitsWorkspace({
  result,
  summary,
  repOptions,
  outcomeOptions,
  visitTypeOptions,
  projectOptions,
  filters,
}: {
  result: Paginated<VisitLogRow>;
  summary: VisitSummaryStats;
  repOptions: RepOption[];
  outcomeOptions: string[];
  visitTypeOptions: string[];
  projectOptions: ProjectOption[];
  filters: Filters;
}) {
  const visits = result.items;
  const { effectivePermissions } = useRolePreview();
  const canLogVisit = hasPermission(effectivePermissions, "visits:log");
  const updateParams = useSearchParamsUpdater();
  const [searchInput, setSearchInput] = useState(filters.search);
  const [trackedSearch, setTrackedSearch] = useState(filters.search);
  if (filters.search !== trackedSearch) {
    setTrackedSearch(filters.search);
    setSearchInput(filters.search);
  }
  const activeFilterCount =
    (filters.outcome && filters.outcome !== "All outcomes" ? 1 : 0) +
    (filters.visitType && filters.visitType !== "All types" ? 1 : 0) +
    (filters.rep && filters.rep !== "All reps" ? 1 : 0);
  const [filtersOpen, setFiltersOpen] = useState(activeFilterCount > 0);
  const [walkInOpen, setWalkInOpen] = useState(false);

  const statTiles = [
    { label: "Visits this week", value: String(summary.visitsThisWeek), detail: "Logged in-person clinic visits" },
    { label: "Decision-maker reach", value: `${summary.decisionMakerReachRate}%`, detail: "Met clinic owner or director" },
    { label: "On-site demos", value: String(summary.onSiteDemos), detail: "Live product demos this week" },
    { label: "Deals closed", value: String(summary.dealsClosed), detail: "Closed Won from field visits" },
  ];

  return (
    <div className="space-y-4 lg:space-y-5">
      <section className="flex flex-col gap-4 pt-2 sm:flex-row sm:items-end sm:justify-between lg:pt-0">
        <div>
          <p className="text-sm font-medium text-primary">Field sales</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight">Direct sales visits</h2>
          <p className="mt-1 text-sm text-muted-foreground">Track in-person clinic visits, walk-in leads, and on-site outcomes.</p>
        </div>
        {canLogVisit ? (
          <button type="button" onClick={() => setWalkInOpen(true)} className={cn(primaryPillClass, "h-11 px-5 text-sm")}>
            <Plus className="size-4" strokeWidth={2.5} />
            Log walk-in visit
          </button>
        ) : null}
      </section>

      <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-4">
        {statTiles.map((tile) => (
          <Surface key={tile.label} className="w-[78vw] shrink-0 snap-start sm:w-auto">
            <p className="text-xs font-semibold text-muted-foreground">{tile.label}</p>
            <p className="mt-2 text-[32px] leading-none font-bold tracking-tight">{tile.value}</p>
            <p className="mt-2 text-xs text-muted-foreground">{tile.detail}</p>
          </Surface>
        ))}
      </div>

      <Surface>
        <SurfaceHeader className="items-start">
          <div>
            <SurfaceTitle>All field visits</SurfaceTitle>
            <p className="mt-1 text-sm text-muted-foreground">{result.total} visits match your current view</p>
          </div>
          <button
            type="button"
            aria-label="Filters"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
            className={cn(softPillClass, "h-11 px-5 text-sm")}
          >
            <SlidersHorizontal className="size-4" strokeWidth={filtersOpen || activeFilterCount ? 2.25 : 1.75} />
            Filters
            {activeFilterCount ? (
              <span className="grid size-5 place-items-center rounded-full bg-primary text-[11px] text-primary-foreground">{activeFilterCount}</span>
            ) : null}
          </button>
        </SurfaceHeader>

        <form
          role="search"
          className="mt-5 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const value = searchInput.trim();
            if (value !== filters.search) updateParams({ search: value || null });
          }}
        >
          <label className="relative block min-w-0 flex-1">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
            <input
              aria-label="Search visits"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search clinic, person met, address, or visit note"
              className="h-11 w-full rounded-full border border-input bg-background pr-4 pl-10 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            />
          </label>
          <button type="submit" className={cn(primaryPillClass, "h-11 px-5 text-sm")}>
            <Search className="size-4" strokeWidth={2.25} />
            Search
          </button>
        </form>

        {filtersOpen ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <FilterMenu
              label="Visit type"
              value={filters.visitType}
              options={["All types", ...visitTypeOptions]}
              onChange={(value) => updateParams({ visitType: value === "All types" ? null : value })}
            />
            <FilterMenu
              label="Outcome"
              value={filters.outcome}
              options={["All outcomes", ...outcomeOptions]}
              onChange={(value) => updateParams({ outcome: value === "All outcomes" ? null : value })}
            />
            <FilterMenu
              label="Rep"
              value={repOptions.find((rep) => rep.code === filters.rep)?.name ?? "All reps"}
              options={["All reps", ...repOptions.map((rep) => rep.name)]}
              onChange={(value) => updateParams({ rep: value === "All reps" ? null : (repOptions.find((rep) => rep.name === value)?.code ?? null) })}
            />
            {activeFilterCount ? (
              <button
                type="button"
                onClick={() => updateParams({ outcome: null, visitType: null, rep: null })}
                className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" strokeWidth={1.75} />
                Clear filters
              </button>
            ) : null}
          </div>
        ) : null}
      </Surface>

      {visits.length ? (
        <>
          <Surface className="hidden overflow-hidden p-0 md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-240 text-left">
                <thead className="border-b border-border bg-muted/60">
                  <tr className="text-xs font-bold text-muted-foreground">
                    <th className="px-5 py-3.5">Clinic & Contact</th>
                    <th className="px-4 py-3.5">Type & Person Met</th>
                    <th className="px-4 py-3.5">Outcome</th>
                    <th className="px-4 py-3.5">Stage</th>
                    <th className="px-4 py-3.5">Report & Location</th>
                    <th className="px-4 py-3.5">Rep</th>
                    <th className="px-5 py-3.5 text-right">Visited</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visits.map((visit) => (
                    <tr key={visit.id} className="align-top transition-colors hover:bg-muted/50">
                      <td className="px-5 py-3.5">
                        <Link href={`/leads/${visit.clientCode}`} className="text-sm font-bold hover:text-primary">
                          {visit.businessName !== "—" ? visit.businessName : visit.clientName}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {visit.clientName} · {visit.clientPhone}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-xs font-semibold">{visit.visitType}</p>
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted-foreground">
                          {visit.decisionMakerMet ? <UserCheck className="size-3.5 text-success" strokeWidth={2} /> : null}
                          {visit.contactPersonMet}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={cn(chipClass, outcomeTone(visit.outcome))}>{visit.outcome}</span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={cn(chipClass, stageTone(visit.stage))}>{visit.stage}</span>
                      </td>
                      <td className="max-w-sm px-4 py-3.5">
                        <p className="line-clamp-2 text-sm text-muted-foreground">{visit.note || "—"}</p>
                        <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                          {visit.hasGps ? <LocateFixed className="size-3 text-success" strokeWidth={2} /> : <MapPin className="size-3" strokeWidth={1.75} />}
                          {visit.locationAddress}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-sm font-medium">{visit.rep}</td>
                      <td className="px-5 py-3.5 text-right text-xs text-muted-foreground">
                        <p>{visit.date}</p>
                        {visit.value ? <p className="mt-0.5 font-bold text-success">{visit.value}</p> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Surface>

          <div className="space-y-3 md:hidden">
            {visits.map((visit) => (
              <Surface key={visit.id} className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/leads/${visit.clientCode}`} className="text-sm font-bold hover:text-primary">
                      {visit.businessName !== "—" ? visit.businessName : visit.clientName}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {visit.visitType} · {visit.contactPersonMet}
                    </p>
                  </div>
                  <span className={cn(chipClass, outcomeTone(visit.outcome))}>{visit.outcome}</span>
                </div>
                {visit.note ? <p className="text-sm text-muted-foreground">{visit.note}</p> : null}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    {visit.hasGps ? <LocateFixed className="size-3.5 text-success" strokeWidth={2} /> : <MapPin className="size-3.5" strokeWidth={1.75} />}
                    {visit.locationAddress}
                  </span>
                  <span>
                    {visit.rep} · {visit.date}
                  </span>
                </div>
              </Surface>
            ))}
          </div>

          <PaginationControls page={result.page} totalPages={result.totalPages} pageSize={result.pageSize} total={result.total} />
        </>
      ) : (
        <Surface className="py-12 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-accent text-primary">
            {filters.search || activeFilterCount ? <SearchX className="size-5" strokeWidth={1.75} /> : <MapPin className="size-5" strokeWidth={1.75} />}
          </span>
          <p className="mt-4 text-base font-bold">
            {filters.search || activeFilterCount ? "No visits match those filters" : "No field visits logged yet"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {filters.search || activeFilterCount ? "Try clearing your search or filters." : "Log your first walk-in clinic visit to start tracking field activity."}
          </p>
          {canLogVisit && !filters.search && !activeFilterCount ? (
            <button type="button" onClick={() => setWalkInOpen(true)} className={cn(primaryPillClass, "mt-5 h-11 px-5 text-sm")}>
              <Plus className="size-4" strokeWidth={2.5} />
              Log walk-in visit
            </button>
          ) : null}
        </Surface>
      )}

      <LogWalkInDialog open={walkInOpen} onOpenChange={setWalkInOpen} projectOptions={projectOptions} />
    </div>
  );
}
