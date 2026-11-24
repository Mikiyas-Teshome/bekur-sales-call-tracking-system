"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, MessageSquareText, Plus, Route, Trash2, Webhook } from "lucide-react";
import { Surface, SurfaceHeader, SurfaceTitle } from "@/components/shared/surface";
import { Textarea } from "@/components/ui/textarea";
import { chipClass, primaryPillClass, toneChipClasses } from "@/components/shared/pill";
import { cn } from "@/lib/utils";
import { OutreachChannel, RoutingStrategy, TemplateLanguage } from "@/entities/enums";
import {
  deleteCallPlaybookAction,
  deleteMessageTemplateAction,
  deleteRoutingRuleAction,
  saveCallPlaybookAction,
  saveMessageTemplateAction,
  saveRoutingRuleAction,
} from "@/actions/suite-ops";

const fieldClass = "mt-1.5 h-10 w-full rounded-full border border-input bg-background px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

export type AdminTemplateRow = { id: number; name: string; channel: OutreachChannel; language: TemplateLanguage; subject: string | null; body: string };
export type AdminPlaybookRow = { id: number; title: string; category: string; script: string };
export type AdminRoutingRow = { id: number; name: string; strategy: RoutingStrategy; assigneeUserIds: number[]; autoCreateFirstFollowUp: boolean };
export type AdminRepOption = { id: number; name: string };

export function OperationsAdminPanels({
  templates,
  playbooks,
  routingRules,
  reps,
}: {
  templates: AdminTemplateRow[];
  playbooks: AdminPlaybookRow[];
  routingRules: AdminRoutingRow[];
  reps: AdminRepOption[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  // Message template form
  const [tplName, setTplName] = useState("");
  const [tplChannel, setTplChannel] = useState<OutreachChannel>(OutreachChannel.WHATSAPP);
  const [tplLang, setTplLang] = useState<TemplateLanguage>(TemplateLanguage.ENGLISH);
  const [tplSubject, setTplSubject] = useState("");
  const [tplBody, setTplBody] = useState("");

  // Playbook form
  const [pbTitle, setPbTitle] = useState("");
  const [pbCategory, setPbCategory] = useState("Objection");
  const [pbScript, setPbScript] = useState("");

  // Routing form
  const [ruleName, setRuleName] = useState("");
  const [ruleStrategy, setRuleStrategy] = useState<RoutingStrategy>(RoutingStrategy.ROUND_ROBIN);
  const [ruleRepIds, setRuleRepIds] = useState<number[]>(reps.slice(0, 3).map((r) => r.id));
  const [autoFu, setAutoFu] = useState(true);

  const toggleRep = (id: number) => {
    setRuleRepIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <Surface>
        <SurfaceHeader>
          <div>
            <SurfaceTitle>Omnichannel Message Templates</SurfaceTitle>
            <p className="mt-1 text-xs text-muted-foreground">Placeholders: {`{contact_name}`}, {`{clinic_name}`}, {`{rep_name}`}</p>
          </div>
          <MessageSquareText className="size-4 text-primary" />
        </SurfaceHeader>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <input value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder="Template name" className={fieldClass} />
          <select value={tplChannel} onChange={(e) => setTplChannel(e.target.value as OutreachChannel)} className={fieldClass}>
            {Object.values(OutreachChannel).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={tplLang} onChange={(e) => setTplLang(e.target.value as TemplateLanguage)} className={fieldClass}>
            {Object.values(TemplateLanguage).map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>
        {tplChannel === OutreachChannel.EMAIL ? (
          <input value={tplSubject} onChange={(e) => setTplSubject(e.target.value)} placeholder="Email subject" className={cn(fieldClass, "mt-3")} />
        ) : null}
        <Textarea value={tplBody} onChange={(e) => setTplBody(e.target.value)} placeholder="Message body…" className="mt-3 min-h-20 rounded-2xl bg-background" />
        <button
          type="button"
          disabled={pending || !tplName.trim() || !tplBody.trim()}
          onClick={() =>
            startTransition(async () => {
              await saveMessageTemplateAction({ name: tplName, channel: tplChannel, language: tplLang, subject: tplSubject || null, body: tplBody });
              setTplName(""); setTplSubject(""); setTplBody("");
              router.refresh();
            })
          }
          className={cn(primaryPillClass, "mt-3 h-10 px-4 text-xs disabled:opacity-50")}
        >
          <Plus className="size-3.5" />
          Add template
        </button>

        <ul className="mt-5 space-y-2">
          {templates.map((tpl) => (
            <li key={tpl.id} className="flex items-start justify-between gap-3 rounded-2xl bg-muted/65 p-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-bold">{tpl.name}</span>
                  <span className={cn(chipClass, "h-5 px-2 text-[10px]", toneChipClasses.primary)}>{tpl.channel}</span>
                  <span className={cn(chipClass, "h-5 px-2 text-[10px]", toneChipClasses.muted)}>{tpl.language}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{tpl.body}</p>
              </div>
              <button type="button" onClick={() => startTransition(async () => { await deleteMessageTemplateAction(tpl.id); router.refresh(); })} className="text-destructive hover:opacity-75" aria-label={`Delete ${tpl.name}`}>
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      </Surface>

      <Surface>
        <SurfaceHeader>
          <div>
            <SurfaceTitle>Call Scripts & Objection Playbooks</SurfaceTitle>
            <p className="mt-1 text-xs text-muted-foreground">Manage scripts reps can open during live calls.</p>
          </div>
          <BookOpen className="size-4 text-primary" />
        </SurfaceHeader>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <input value={pbTitle} onChange={(e) => setPbTitle(e.target.value)} placeholder="Objection or script title" className={fieldClass} />
          <input value={pbCategory} onChange={(e) => setPbCategory(e.target.value)} placeholder="Category (e.g., Objection, Discovery)" className={fieldClass} />
        </div>
        <Textarea value={pbScript} onChange={(e) => setPbScript(e.target.value)} placeholder="Recommended talking points…" className="mt-3 min-h-20 rounded-2xl bg-background" />
        <button
          type="button"
          disabled={pending || !pbTitle.trim() || !pbScript.trim()}
          onClick={() =>
            startTransition(async () => {
              await saveCallPlaybookAction({ title: pbTitle, category: pbCategory, script: pbScript });
              setPbTitle(""); setPbScript("");
              router.refresh();
            })
          }
          className={cn(primaryPillClass, "mt-3 h-10 px-4 text-xs disabled:opacity-50")}
        >
          <Plus className="size-3.5" />
          Add playbook
        </button>
        <ul className="mt-5 space-y-2">
          {playbooks.map((pb) => (
            <li key={pb.id} className="flex items-start justify-between gap-3 rounded-2xl bg-muted/65 p-3">
              <div className="min-w-0">
                <p className="text-sm font-bold">{pb.title} <span className="text-xs font-normal text-muted-foreground">· {pb.category}</span></p>
                <p className="mt-1 text-xs text-muted-foreground">{pb.script}</p>
              </div>
              <button type="button" onClick={() => startTransition(async () => { await deleteCallPlaybookAction(pb.id); router.refresh(); })} className="text-destructive hover:opacity-75" aria-label={`Delete ${pb.title}`}>
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      </Surface>

      <Surface>
        <SurfaceHeader>
          <div>
            <SurfaceTitle>Automated Lead Routing & Webhook</SurfaceTitle>
            <p className="mt-1 text-xs text-muted-foreground">Round-Robin and Capacity assignment for incoming leads.</p>
          </div>
          <Route className="size-4 text-primary" />
        </SurfaceHeader>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <input value={ruleName} onChange={(e) => setRuleName(e.target.value)} placeholder="Rule name (e.g., Facebook Inbound Round-Robin)" className={fieldClass} />
          <select value={ruleStrategy} onChange={(e) => setRuleStrategy(e.target.value as RoutingStrategy)} className={fieldClass}>
            {Object.values(RoutingStrategy).map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {reps.map((rep) => (
            <label key={rep.id} className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
              <input type="checkbox" checked={ruleRepIds.includes(rep.id)} onChange={() => toggleRep(rep.id)} className="accent-primary" />
              {rep.name}
            </label>
          ))}
        </div>
        <label className="mt-3 flex items-center gap-2 text-xs font-semibold text-muted-foreground">
          <input type="checkbox" checked={autoFu} onChange={(e) => setAutoFu(e.target.checked)} className="accent-primary" />
          Automatically create a high-priority &quot;First Contact&quot; follow-up on assignment
        </label>
        <button
          type="button"
          disabled={pending || !ruleName.trim() || ruleRepIds.length === 0}
          onClick={() =>
            startTransition(async () => {
              await saveRoutingRuleAction({ name: ruleName, strategy: ruleStrategy, assigneeUserIds: ruleRepIds, autoCreateFirstFollowUp: autoFu });
              setRuleName("");
              router.refresh();
            })
          }
          className={cn(primaryPillClass, "mt-3 h-10 px-4 text-xs disabled:opacity-50")}
        >
          <Plus className="size-3.5" />
          Add routing rule
        </button>

        <ul className="mt-4 space-y-2">
          {routingRules.map((rule) => (
            <li key={rule.id} className="flex items-center justify-between gap-3 rounded-2xl bg-muted/65 p-3">
              <div>
                <p className="text-sm font-bold">{rule.name}</p>
                <p className="text-xs text-muted-foreground">
                  {rule.strategy} · {rule.assigneeUserIds.length} rep(s) · {rule.autoCreateFirstFollowUp ? "Auto first follow-up ON" : "Auto follow-up OFF"}
                </p>
              </div>
              <button type="button" onClick={() => startTransition(async () => { await deleteRoutingRuleAction(rule.id); router.refresh(); })} className="text-destructive hover:opacity-75" aria-label={`Delete ${rule.name}`}>
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>

        <div className="mt-5 rounded-2xl border border-border bg-muted/40 p-3.5 text-xs">
          <p className="flex items-center gap-1.5 font-bold">
            <Webhook className="size-3.5 text-primary" />
            Inbound Lead Webhook Endpoint
          </p>
          <code className="mt-2 block overflow-x-auto rounded-xl bg-background p-2.5 text-[11px]">
            POST /api/webhooks/leads (Header: X-Webhook-Secret: $LEAD_WEBHOOK_SECRET)
          </code>
        </div>
      </Surface>
    </div>
  );
}

