"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, PhoneCall } from "lucide-react";
import { Surface } from "@/components/shared/surface";
import { chipClass, softPillClass, toneChipClasses } from "@/components/shared/pill";
import { cn } from "@/lib/utils";
import { leadPriorityTone, PipelineStage, pipelineStageTone } from "@/entities/enums";
import { updateLeadEnrichmentAction } from "@/actions/suite-ops";

type KanbanColumn = {
  stage: PipelineStage;
  probability: number;
  totalValue: number;
  leads: {
    code: string;
    name: string;
    business: string;
    phone: string;
    priority: string;
    assignee: string;
    campaign: string;
    expectedDealValue: number;
  }[];
};

export function KanbanPipelineBoard({
  currency,
  totalPipeline,
  weightedPipeline,
  openCount,
  columns,
}: {
  currency: string;
  totalPipeline: number;
  weightedPipeline: number;
  openCount: number;
  columns: KanbanColumn[];
}) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const moveStage = (clientCode: string, nextStage: PipelineStage) => {
    startTransition(async () => {
      await updateLeadEnrichmentAction({ clientCode, pipelineStage: nextStage });
      router.refresh();
    });
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <Surface tone="primary">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-white/75">Weighted Revenue Forecast</p>
            <h2 className="mt-1 text-3xl font-bold tracking-tight">
              {weightedPipeline.toLocaleString()} {currency}
            </h2>
            <p className="mt-1 text-sm text-white/80">
              {totalPipeline.toLocaleString()} {currency} total open pipeline across {openCount} active leads
            </p>
          </div>
          <Link href="/leads" className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-primary-deep shadow-float">
            List view
          </Link>
        </div>
      </Surface>

      <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-4 snap-x snap-mandatory scrollbar-none sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
        {columns.map((column, colIdx) => {
          const nextStage = columns[colIdx + 1]?.stage ?? PipelineStage.CLOSED_WON;
          return (
            <div key={column.stage} className="w-76 shrink-0 snap-start">
              <Surface className="h-full p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className={cn(chipClass, toneChipClasses[pipelineStageTone(column.stage)])}>{column.stage}</span>
                  <span className="text-xs font-bold text-muted-foreground">{column.leads.length}</span>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {column.totalValue.toLocaleString()} {currency} · {column.probability}% weight
                </p>

                <div className="mt-4 space-y-2.5">
                  {column.leads.length === 0 ? (
                    <p className="rounded-2xl bg-muted/50 p-4 text-center text-xs text-muted-foreground">No leads in this stage</p>
                  ) : (
                    column.leads.map((lead) => (
                      <div key={lead.code} className="rounded-2xl border border-border bg-background p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <Link href={`/leads/${lead.code}`} className="truncate text-sm font-bold hover:text-primary">
                            {lead.name}
                          </Link>
                          <span className={cn(chipClass, "h-5 px-2 text-[10px]", toneChipClasses[leadPriorityTone(lead.priority)])}>{lead.priority}</span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">{lead.business}</p>
                        <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
                          <span>{lead.assignee}</span>
                          {lead.expectedDealValue > 0 ? <span className="font-bold text-foreground">{lead.expectedDealValue.toLocaleString()} {currency}</span> : null}
                        </div>
                        <div className="mt-3 flex items-center gap-1.5">
                          <a href={`tel:${lead.phone.replaceAll(/\D/g, "")}`} aria-label={`Call ${lead.name}`} className={cn(softPillClass, "size-8 p-0")}>
                            <PhoneCall className="size-3.5" />
                          </a>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => moveStage(lead.code, nextStage)}
                            className={cn(softPillClass, "h-8 flex-1 px-2.5 text-[11px]")}
                          >
                            Move to {nextStage}
                            <ChevronRight className="size-3" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </Surface>
            </div>
          );
        })}
      </div>
    </div>
  );
}

