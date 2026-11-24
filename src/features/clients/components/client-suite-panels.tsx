"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, GitMerge, Mail, MessageCircle, Pin, Send, Sparkles, Tag as TagIcon, Trash2, X } from "lucide-react";
import { Surface, SurfaceHeader, SurfaceTitle } from "@/components/shared/surface";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { Textarea } from "@/components/ui/textarea";
import { chipClass, primaryPillClass, softPillClass, toneChipClasses } from "@/components/shared/pill";
import { cn } from "@/lib/utils";
import {
  ActivityType,
  CallOutcome,
  ClinicType,
  LeadPriority,
  LossReason,
  OutreachChannel,
  PipelineStage,
  callOutcomeGroups,
  pipelineStageGroups,
} from "@/entities/enums";
import {
  addLeadNoteAction,
  attachClientTagAction,
  detachClientTagAction,
  editCallAction,
  mergeLeadsAction,
  sendLeadEmailAction,
  softDeleteCallAction,
  togglePinActivityAction,
  updateLeadEnrichmentAction,
} from "@/actions/suite-ops";
import { applyCadenceAction } from "@/actions/performance";

const inputClass = "mt-1.5 h-10 w-full rounded-full border border-input bg-background px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";
const selectClass = "mt-1.5 h-10 w-full rounded-full border border-input bg-background px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

export type SuiteTemplate = { id: number; name: string; channel: OutreachChannel; language: string; subject: string | null; body: string };
export type SuiteActivity = { id: number; type: string; body: string; pinned: boolean; author: string; createdAt: string };
export type SuiteCadence = { id: number; name: string; description: string | null; stepCount: number };
export type SuiteEnrichment = {
  clinicType: ClinicType | null;
  branchCount: number | null;
  city: string | null;
  subCity: string | null;
  currentSoftware: string | null;
  priority: LeadPriority;
  expectedDealValue: string | null;
  mrrValue: string | null;
  setupFee: string | null;
  expectedCloseDate: string | null;
  lossReason: LossReason | null;
  email: string | null;
};

function interpolate(text: string, vars: { contactName: string; clinicName: string; repName: string }) {
  return text
    .replaceAll("{contact_name}", vars.contactName)
    .replaceAll("{clinic_name}", vars.clinicName && vars.clinicName !== "—" ? vars.clinicName : "your clinic")
    .replaceAll("{rep_name}", vars.repName);
}

export function OutreachTemplatesDialog({
  open,
  onOpenChange,
  clientCode,
  clientName,
  clinicName,
  phone,
  email,
  repName,
  templates,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientCode: string;
  clientName: string;
  clinicName: string;
  phone: string;
  email: string | null;
  repName: string;
  templates: SuiteTemplate[];
}) {
  const [channel, setChannel] = useState<OutreachChannel>(OutreachChannel.WHATSAPP);
  const channelTemplates = templates.filter((t) => t.channel === channel);
  const [selectedId, setSelectedId] = useState<number | null>(channelTemplates[0]?.id ?? null);
  const activeTpl = channelTemplates.find((t) => t.id === selectedId) ?? channelTemplates[0] ?? null;

  const [toEmail, setToEmail] = useState(email ?? "");
  const [subject, setSubject] = useState(activeTpl?.subject ? interpolate(activeTpl.subject, { contactName: clientName, clinicName, repName }) : `Bekur Clinic Management for ${clinicName}`);
  const [body, setBody] = useState(activeTpl ? interpolate(activeTpl.body, { contactName: clientName, clinicName, repName }) : "");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const pickTemplate = (tpl: SuiteTemplate) => {
    setSelectedId(tpl.id);
    if (tpl.subject) setSubject(interpolate(tpl.subject, { contactName: clientName, clinicName, repName }));
    setBody(interpolate(tpl.body, { contactName: clientName, clinicName, repName }));
  };

  const digits = phone.replaceAll(/\D/g, "");

  const sendOutreach = () => {
    setFeedback(null);
    startTransition(async () => {
      if (channel === OutreachChannel.EMAIL) {
        const res = await sendLeadEmailAction({ clientCode, toEmail, subject, body });
        if (!res.ok) {
          setFeedback(res.error);
          return;
        }
        setFeedback("Email sent and logged to timeline.");
        router.refresh();
        return;
      }

      const url =
        channel === OutreachChannel.WHATSAPP
          ? `https://wa.me/${digits}?text=${encodeURIComponent(body)}`
          : `https://t.me/+${digits}`;
      window.open(url, "_blank", "noopener,noreferrer");
      await addLeadNoteAction({
        clientCode,
        type: channel === OutreachChannel.WHATSAPP ? ActivityType.WHATSAPP : ActivityType.TELEGRAM,
        body: `${channel} message opened: ${body.slice(0, 220)}`,
      });
      setFeedback(`${channel} opened and logged to timeline.`);
      router.refresh();
    });
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title="Omnichannel outreach" description={`Message ${clientName} with English or Amharic templates and auto-log to timeline.`}>
      <div className="space-y-4 px-5 pb-5">
        <div className="flex gap-1 rounded-full bg-muted p-1">
          {[OutreachChannel.WHATSAPP, OutreachChannel.TELEGRAM, OutreachChannel.EMAIL].map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => {
                setChannel(ch);
                const first = templates.find((t) => t.channel === ch);
                if (first) pickTemplate(first);
              }}
              className={cn("h-9 flex-1 rounded-full text-xs font-semibold transition-colors", channel === ch ? "bg-background text-foreground shadow-sm" : "text-muted-foreground")}
            >
              {ch}
            </button>
          ))}
        </div>

        {channelTemplates.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {channelTemplates.map((tpl) => (
              <button key={tpl.id} type="button" onClick={() => pickTemplate(tpl)} className={cn(softPillClass, "h-8 px-3 text-xs", activeTpl?.id === tpl.id ? "ring-2 ring-primary" : "")}>
                {tpl.name}
              </button>
            ))}
          </div>
        ) : null}

        {channel === OutreachChannel.EMAIL ? (
          <div className="space-y-3">
            <input value={toEmail} onChange={(e) => setToEmail(e.target.value)} placeholder="Recipient email" className={inputClass} />
            <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Email subject" className={inputClass} />
          </div>
        ) : null}

        <Textarea value={body} onChange={(e) => setBody(e.target.value)} className="min-h-28 rounded-2xl bg-background" placeholder="Write or customize your message…" />

        {feedback ? <p className="text-xs font-semibold text-primary">{feedback}</p> : null}

        <button type="button" disabled={pending || !body.trim()} onClick={sendOutreach} className={cn(primaryPillClass, "h-12 w-full text-sm disabled:opacity-50")}>
          {channel === OutreachChannel.EMAIL ? <Mail className="size-4" /> : <MessageCircle className="size-4" />}
          {pending ? "Sending…" : channel === OutreachChannel.EMAIL ? "Send Email & Log" : `Open ${channel} & Log`}
        </button>
      </div>
    </ResponsiveDialog>
  );
}

export function ActivityTimelineCard({ clientCode, activities }: { clientCode: string; activities: SuiteActivity[] }) {
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const submit = () => {
    if (!note.trim()) return;
    startTransition(async () => {
      await addLeadNoteAction({ clientCode, body: note });
      setNote("");
      router.refresh();
    });
  };

  return (
    <Surface>
      <SurfaceHeader>
        <div>
          <SurfaceTitle>Notes & Activity Timeline</SurfaceTitle>
          <p className="mt-1 text-xs text-muted-foreground">Use @name to notify a teammate or manager.</p>
        </div>
      </SurfaceHeader>
      <div className="mt-4 flex gap-2">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Add a note or @mention a teammate…"
          className="h-11 flex-1 rounded-full border border-input bg-background px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        />
        <button type="button" disabled={pending || !note.trim()} onClick={submit} className={cn(primaryPillClass, "h-11 px-4 text-xs disabled:opacity-50")}>
          <Send className="size-3.5" />
          Add
        </button>
      </div>
      <ul className="mt-4 space-y-2.5">
        {activities.length === 0 ? (
          <li className="text-xs text-muted-foreground">No notes or outreach logged yet.</li>
        ) : (
          activities.map((item) => (
            <li key={item.id} className={cn("rounded-2xl p-3.5", item.pinned ? "border border-primary/40 bg-accent/40" : "bg-muted/65")}>
              <div className="flex items-center justify-between gap-2">
                <span className={cn(chipClass, "h-6 px-2 text-[11px]", toneChipClasses.primary)}>{item.type}</span>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>{item.author} · {item.createdAt}</span>
                  <button
                    type="button"
                    aria-label={item.pinned ? "Unpin note" : "Pin note"}
                    onClick={() => startTransition(async () => { await togglePinActivityAction({ activityId: item.id, clientCode }); router.refresh(); })}
                    className={cn("hover:text-primary", item.pinned ? "text-primary" : "")}
                  >
                    <Pin className="size-3.5" />
                  </button>
                </div>
              </div>
              <p className="mt-2 whitespace-pre-line text-sm text-foreground/90">{item.body}</p>
            </li>
          ))
        )}
      </ul>
    </Surface>
  );
}

export function ClinicEnrichmentCard({
  clientCode,
  enrichment,
  cadences,
  tags = [],
  canMerge = false,
}: {
  clientCode: string;
  enrichment: SuiteEnrichment;
  cadences: SuiteCadence[];
  tags?: { id: number; name: string }[];
  canMerge?: boolean;
}) {
  const [clinicType, setClinicType] = useState<string>(enrichment.clinicType ?? "");
  const [city, setCity] = useState(enrichment.city ?? "");
  const [priority, setPriority] = useState<LeadPriority>(enrichment.priority);
  const [expectedDealValue, setExpectedDealValue] = useState(enrichment.expectedDealValue ?? "");
  const [mrrValue, setMrrValue] = useState(enrichment.mrrValue ?? "");
  const [lossReason, setLossReason] = useState<string>(enrichment.lossReason ?? "");
  const [newTag, setNewTag] = useState("");
  const [mergeCode, setMergeCode] = useState("");
  const [mergeOpen, setMergeOpen] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const save = () => {
    setSavedMsg(null);
    startTransition(async () => {
      const res = await updateLeadEnrichmentAction({
        clientCode,
        clinicType: (clinicType || null) as ClinicType | null,
        city: city || null,
        priority,
        expectedDealValue: expectedDealValue || null,
        mrrValue: mrrValue || null,
        lossReason: (lossReason || null) as LossReason | null,
      });
      setSavedMsg(res.ok ? "Clinic & deal profile saved." : res.error);
      router.refresh();
    });
  };

  return (
    <Surface>
      <SurfaceHeader>
        <SurfaceTitle>Clinic & Deal Profile</SurfaceTitle>
        <BookOpen className="size-4 text-primary" />
      </SurfaceHeader>
      <div className="mt-4 space-y-3 text-xs">
        <div>
          <label className="font-bold text-muted-foreground">Priority</label>
          <select value={priority} onChange={(e) => setPriority(e.target.value as LeadPriority)} className={selectClass}>
            {Object.values(LeadPriority).map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="font-bold text-muted-foreground">Clinic type</label>
          <select value={clinicType} onChange={(e) => setClinicType(e.target.value)} className={selectClass}>
            <option value="">Not specified</option>
            {Object.values(ClinicType).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="font-bold text-muted-foreground">City / location</label>
          <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g., Addis Ababa · Bole" className={inputClass} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="font-bold text-muted-foreground">Est. deal</label>
            <input type="number" value={expectedDealValue} onChange={(e) => setExpectedDealValue(e.target.value)} placeholder="0" className={inputClass} />
          </div>
          <div>
            <label className="font-bold text-muted-foreground">Monthly MRR</label>
            <input type="number" value={mrrValue} onChange={(e) => setMrrValue(e.target.value)} placeholder="0" className={inputClass} />
          </div>
        </div>
        <div>
          <label className="font-bold text-muted-foreground">Loss reason (if lost)</label>
          <select value={lossReason} onChange={(e) => setLossReason(e.target.value)} className={selectClass}>
            <option value="">None</option>
            {Object.values(LossReason).map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>
        {savedMsg ? <p className="font-semibold text-primary">{savedMsg}</p> : null}
        <button type="button" disabled={pending} onClick={save} className={cn(primaryPillClass, "h-10 w-full text-xs")}>
          {pending ? "Saving…" : "Save profile"}
        </button>
      </div>

      {cadences.length > 0 ? (
        <div className="mt-5 border-t border-border pt-4">
          <p className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
            <Sparkles className="size-3.5 text-primary" />
            Apply follow-up cadence
          </p>
          <div className="mt-2.5 space-y-2">
            {cadences.map((cadence) => (
              <button
                key={cadence.id}
                type="button"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await applyCadenceAction({ cadenceId: cadence.id, clientCode });
                    setSavedMsg(res.ok ? `Scheduled ${res.count} steps from "${cadence.name}".` : res.error);
                    router.refresh();
                  })
                }
                className={cn(softPillClass, "h-9 w-full justify-between px-3.5 text-xs")}
              >
                <span className="truncate">{cadence.name}</span>
                <span className="text-[11px] opacity-75">{cadence.stepCount} steps</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-5 border-t border-border pt-4">
        <p className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
          <TagIcon className="size-3.5 text-primary" />
          Tags
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <span key={tag.id} className={cn(chipClass, "gap-1 pr-1.5", toneChipClasses.accent)}>
              {tag.name}
              <button
                type="button"
                aria-label={`Remove ${tag.name}`}
                onClick={() => startTransition(async () => { await detachClientTagAction({ clientCode, tagId: tag.id }); router.refresh(); })}
                className="rounded-full p-0.5 hover:bg-background/60"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
        <div className="mt-2 flex gap-1.5">
          <input value={newTag} onChange={(e) => setNewTag(e.target.value)} placeholder="Add tag (e.g., VIP, Multi-branch)" className="h-9 flex-1 rounded-full border border-input bg-background px-3 text-xs outline-none" />
          <button
            type="button"
            disabled={pending || !newTag.trim()}
            onClick={() => startTransition(async () => { await attachClientTagAction({ clientCode, tagName: newTag }); setNewTag(""); router.refresh(); })}
            className={cn(softPillClass, "h-9 px-3 text-xs")}
          >
            Add
          </button>
        </div>
      </div>

      {canMerge ? (
        <div className="mt-5 border-t border-border pt-4">
          <button type="button" onClick={() => setMergeOpen(true)} className={cn(softPillClass, "h-9 w-full text-xs")}>
            <GitMerge className="size-3.5" />
            Merge duplicate lead into this record
          </button>
          <ResponsiveDialog open={mergeOpen} onOpenChange={setMergeOpen} title="Merge duplicate lead" description={`Move all calls, follow-ups, notes, and assignments from another lead into ${clientCode}.`}>
            <div className="space-y-4 px-5 pb-5">
              <input value={mergeCode} onChange={(e) => setMergeCode(e.target.value)} placeholder="Duplicate lead code (e.g., CL-0042)" className={inputClass} />
              <button
                type="button"
                disabled={pending || !mergeCode.trim()}
                onClick={() =>
                  startTransition(async () => {
                    const res = await mergeLeadsAction({ primaryCode: clientCode, duplicateCode: mergeCode.trim() });
                    setSavedMsg(res.ok ? `Merged ${mergeCode.trim()} into ${clientCode}.` : res.error);
                    if (res.ok) { setMergeOpen(false); setMergeCode(""); }
                    router.refresh();
                  })
                }
                className={cn(primaryPillClass, "h-11 w-full text-sm")}
              >
                Confirm merge
              </button>
            </div>
          </ResponsiveDialog>
        </div>
      ) : null}
    </Surface>
  );
}

export function EditCallDialog({
  call,
  clientCode,
  open,
  onOpenChange,
  canDelete,
}: {
  call: { id: string; outcome: string; stage: string; note: string; value: string | null } | null;
  clientCode: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canDelete: boolean;
}) {
  const numericId = call ? Number(call.id.replace("call-", "")) : 0;
  const [outcome, setOutcome] = useState<CallOutcome>((call?.outcome as CallOutcome) ?? CallOutcome.ANSWERED_INTERESTED);
  const [stage, setStage] = useState<PipelineStage>((call?.stage as PipelineStage) ?? PipelineStage.CONTACTED);
  const [note, setNote] = useState(call?.note ?? "");
  const [dealValue, setDealValue] = useState(call?.value ? call.value.replace(/[^0-9.]/g, "") : "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  if (!call) return null;

  const save = () => {
    setError(null);
    startTransition(async () => {
      const res = await editCallAction({ callId: numericId, clientCode, outcome, outcomeNote: note, pipelineStageAfter: stage, dealValue: dealValue || null });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onOpenChange(false);
      router.refresh();
    });
  };

  const remove = () => {
    startTransition(async () => {
      await softDeleteCallAction({ callId: numericId, clientCode });
      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title="Edit call record" description="Updating the newest call automatically recalculates the lead's current stage.">
      <div className="space-y-4 px-5 pb-5">
        <div>
          <label className="text-xs font-bold text-muted-foreground">Outcome</label>
          <select value={outcome} onChange={(e) => setOutcome(e.target.value as CallOutcome)} className={selectClass}>
            {callOutcomeGroups.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.outcomes.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs font-bold text-muted-foreground">Stage after call</label>
          <select value={stage} onChange={(e) => setStage(e.target.value as PipelineStage)} className={selectClass}>
            {pipelineStageGroups.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.stages.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs font-bold text-muted-foreground">Deal value (optional)</label>
          <input type="number" value={dealValue} onChange={(e) => setDealValue(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className="text-xs font-bold text-muted-foreground">Outcome note</label>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} className="mt-1.5 min-h-24 rounded-2xl bg-background" />
        </div>
        {error ? <p className="text-xs font-semibold text-destructive">{error}</p> : null}
        <div className="flex gap-2">
          <button type="button" disabled={pending || !note.trim()} onClick={save} className={cn(primaryPillClass, "h-11 flex-1 text-sm")}>
            {pending ? "Saving…" : "Save changes"}
          </button>
          {canDelete ? (
            <button type="button" disabled={pending} onClick={remove} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-destructive/12 px-4 text-xs font-bold text-destructive hover:bg-destructive/20">
              <Trash2 className="size-4" />
              Delete
            </button>
          ) : null}
        </div>
      </div>
    </ResponsiveDialog>
  );
}

