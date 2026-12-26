"use client";
/** Memory: lessons, what Promaan remembers, guidance notes, data controls and the visitor's own audit trail. */
import { Download, Pause, Play, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PageHead } from "@/components/app-shell";
import { Button, Card, Empty, Field, GuardButton, Heading, LinkButton, Modal, Notice, Pill, Select, Stat, Table, Tabs, Textarea, Toggle } from "@/components/ui";
import { api } from "@/lib/client";
import { download } from "@/lib/download";
import { newId } from "@/lib/hash";
import type { Memory as Mem, Opportunity } from "@/lib/schema";
import { usePromaan, useT } from "@/lib/store";
import { DEMO_NOW, addDays, formatInZone, isExpired } from "@/lib/time";
import { memoryBlocked } from "@/lib/tools/guardian";
import { common } from "@/i18n/common";
import { memory } from "@/i18n/memory";

/** Text is checked by Guardian, shown once more, and saved only after a person confirms. */
function MemoryForm({ start, onDone }: { start: Mem; onDone: () => void }) {
  const { save, session } = usePromaan();
  const t = useT(memory), c = useT(common);
  const [text, setText] = useState(start.text);
  const [kind, setKind] = useState(start.kind);
  const [step, setStep] = useState<"write" | "confirm">("write");
  const found = memoryBlocked(text);
  const store = () => {
    if (found) return;
    save("memories", { ...start, text: text.trim(), kind, confirmed_by: session.profile_id, expires_at: kind === "episode" ? start.expires_at ?? addDays(DEMO_NOW, 365) : null }, { action: "memory.save", target: kind === "episode" ? "Lesson" : "Organisation memory", detail: text.trim().slice(0, 200) });
    toast.success(t.saved); onDone();
  };
  if (step === "confirm") return (
    <div className="grid gap-4"><p className="text-sm text-mute">{t.confirmText}</p><blockquote className="prose-doc break-words border-l-2 border-line-strong pl-3">{text.trim()}</blockquote><p className="text-sm text-mute">{t.source}: {start.source}</p>
      <div className="flex flex-wrap justify-end gap-2"><Button onClick={() => setStep("write")}>{t.edit}</Button><Button variant="primary" onClick={store}>{t.confirm}</Button></div></div>);
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return toast.error(t.needText); if (!found) setStep("confirm"); }}>
      <Field label={t.text} hint={t.textHint}>{(id) => <Textarea id={id} rows={4} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
      <Field label={t.kind} hint={t.episodeNote}>{(id) => <Select id={id} value={kind} onChange={(e) => setKind(e.target.value as Mem["kind"])}><option value="organisation">{t.organisation}</option><option value="episode">{t.episode}</option></Select>}</Field>
      {found && <Notice tone="bad" title={t.blocked}>{t.blockedText} {found}.</Notice>}
      <div className="flex justify-end gap-2"><Button onClick={onDone}>{c.cancel}</Button><Button type="submit" variant="primary" disabled={!!found}>{t.check}</Button></div>
    </form>);
}
function useDraftMemory() {
  const { session } = usePromaan();
  return (kind: Mem["kind"], text = "", source = `Written by ${session.name}`): Mem => ({ id: newId("mem"), org_id: session.org_id, kind, text, source, confirmed_by: null, created_at: DEMO_NOW, expires_at: kind === "episode" ? addDays(DEMO_NOW, 365) : null, paused: false });
}
const outcomeTone = { won: "ok", lost: "bad", no_bid: "mute", pending: "info" } as const;
function Lessons({ onKeep }: { onKeep: (m: Mem) => void }) {
  const { db, org, save, can, lang } = usePromaan();
  const t = useT(memory), c = useT(common);
  const blank = useDraftMemory();
  const [pick, setPick] = useState<Opportunity | null>(null);
  const [outcome, setOutcome] = useState<"won" | "lost">("won");
  const [reason, setReason] = useState("");
  const past = db.opportunities.filter((o) => o.outcome !== "pending");
  const waiting = db.opportunities.filter((o) => o.outcome === "pending" && db.submissions.some((s) => s.opportunity_id === o.id));
  const won = past.filter((o) => o.outcome === "won").length;
  const record = () => {
    if (!pick) return;
    if (reason.trim().length < 5) return toast.error(t.needReason);
    save("opportunities", { ...pick, stage: "submitted", outcome, outcome_reason: reason.trim() }, { action: "outcome.record", target: pick.title, detail: `${outcome}: ${reason.trim()}` });
    toast.success(t.outcomeDone);
    const next = blank("episode", `${outcome === "won" ? "Won" : "Lost"}: ${pick.title}. ${reason.trim()}`.slice(0, 600), `Bid outcome, ${pick.title}`.slice(0, 200));
    setPick(null); setReason(""); onKeep(next);
  };
  return (
    <div className="grid gap-8">
      <section aria-labelledby="past"><Heading note={t.recordNote}><span id="past">{t.record}</span></Heading>
        {past.length ? <><Stat label={t.winRate} value={`${won}/${past.length}`} /><Table className="mt-4" caption={t.record} head={[t.bid, t.result, t.reason, t.date]}>{past.map((o) => <tr key={o.id}><td className="min-w-40 font-medium">{o.title}<span className="block text-xs font-normal text-mute">{o.issuer}</span></td><td><Pill tone={outcomeTone[o.outcome]}>{t[o.outcome]}</Pill></td><td className="min-w-56">{o.outcome_reason}</td><td className="whitespace-nowrap">{o.deadline ? formatInZone(o.deadline, org.timezone, lang, false) : c.noDeadline}</td></tr>)}</Table></> : <Empty title={t.noPast} />}
      </section>
      <section aria-labelledby="waiting"><Heading note={t.waitingNote}><span id="waiting">{t.waiting}</span></Heading>
        {waiting.length ? <ul className="divide-y rounded-md border bg-card">{waiting.map((o) => <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><p className="min-w-0 font-medium">{o.title}</p><GuardButton verdict={can("decision.record")} onClick={() => setPick(o)}>{t.outcome}</GuardButton></li>)}</ul> : <Empty title={t.noWaiting} />}
      </section>
      <section aria-labelledby="kept"><Heading note={t.episodeNote}><span id="kept">{t.lessonsList}</span></Heading><ul className="grid gap-3 md:grid-cols-2">{db.memories.filter((m) => m.kind === "episode").map((m) => <li key={m.id}><Card className="h-full"><p className="prose-doc text-base">{m.text}</p><p className="mt-2 text-xs text-mute">{t.source}: {m.source}</p></Card></li>)}</ul></section>
      <Modal open={!!pick} onOpenChange={(o) => { if (!o) setPick(null); }} title={t.outcome} description={pick?.title}>
        <div className="grid gap-4"><Field label={t.result}>{(id) => <Select id={id} value={outcome} onChange={(e) => setOutcome(e.target.value as "won" | "lost")}><option value="won">{t.won}</option><option value="lost">{t.lost}</option></Select>}</Field><Field label={t.reason}>{(id) => <Textarea id={id} rows={3} maxLength={400} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
          <div className="flex justify-end gap-2"><Button onClick={() => setPick(null)}>{c.cancel}</Button><Button variant="primary" onClick={record}>{t.outcomeSave}</Button></div></div>
      </Modal>
    </div>
  );
}
function Remembers({ onEdit }: { onEdit: (m: Mem) => void }) {
  const { db, org, save, remove, can, person, lang } = usePromaan();
  const t = useT(memory);
  const blank = useDraftMemory();
  const may = can("memory.edit"), on = db.consents.some((x) => x.key === "memory" && x.granted);
  const allPaused = db.memories.length > 0 && db.memories.every((m) => m.paused);
  const setAll = () => { save("memories", db.memories.map((m) => ({ ...m, paused: !allPaused })), { action: allPaused ? "memory.resume" : "memory.pause", target: "All memories", detail: `${db.memories.length} items` }); toast.success(allPaused ? t.resumed : t.pausedDone); };
  return (
    <>
      {!on && <Notice tone="warn" className="mb-4">{t.off}</Notice>}
      <div className="mb-4 flex flex-wrap gap-2"><GuardButton variant="primary" verdict={may.ok && !on ? { ok: false, reason: t.off } : may} onClick={() => onEdit(blank("organisation"))}><Plus aria-hidden className="size-4" />{t.add}</GuardButton>{db.memories.length > 0 && <GuardButton verdict={may} onClick={setAll}>{allPaused ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}{allPaused ? t.resumeAll : t.pauseAll}</GuardButton>}</div>
      {db.memories.length ? <ul className="grid gap-3 md:grid-cols-2">{db.memories.map((m) => (
        <li key={m.id}><Card className="flex h-full flex-col">
          <div className="mb-2 flex flex-wrap gap-1.5"><Pill tone="info" icon={false}>{t[m.kind]}</Pill><Pill tone={isExpired(m.expires_at) ? "bad" : m.paused ? "mute" : "ok"}>{isExpired(m.expires_at) ? t.expired : m.paused ? t.paused : t.active}</Pill></div>
          <p className="prose-doc break-words text-base">{m.text}</p>
          <p className="mt-2 text-xs text-mute">{t.source}: {m.source}. {t.added}: {formatInZone(m.created_at, org.timezone, lang, false)}. {m.expires_at ? `${t.expires}: ${formatInZone(m.expires_at, org.timezone, lang, false)}` : t.never}.{m.confirmed_by && ` ${t.confirmed}: ${person(m.confirmed_by)}.`}</p>
          <div className="mt-auto flex flex-wrap gap-1 pt-3"><GuardButton variant="ghost" className="px-3" verdict={may} onClick={() => onEdit(m)}>{t.edit}</GuardButton><GuardButton variant="ghost" className="px-3" verdict={may} onClick={() => { save("memories", { ...m, paused: !m.paused }, { action: m.paused ? "memory.resume" : "memory.pause", target: m.source, detail: m.text.slice(0, 120) }); toast.success(m.paused ? t.resumed : t.pausedDone); }}>{m.paused ? t.resume : t.pause}</GuardButton><GuardButton variant="ghost" className="px-3" verdict={may} onClick={() => { remove("memories", m.id, { action: "memory.delete", target: m.source, detail: "Memory deleted" }); toast.success(t.removed); }}>{t.remove}</GuardButton></div>
        </Card></li>))}</ul> : <Empty title={t.empty} />}
    </>
  );
}
function YourData() {
  const { db, org, audit, save, can, log, deleteWorkspace, restoreWorkspace, resetDemo } = usePromaan();
  const t = useT(memory), c = useT(common);
  const [ask, setAsk] = useState(false);
  const may = can("memory.edit");
  const guarded = async (action: "workspace.delete" | "workspace.restore", apply: () => void) => { try { await api("/api/admin", { action, target: org.id }); apply(); return true; } catch (e) { toast.error(e instanceof Error ? e.message : t.failed); return false; } };
  const undo = async () => { if (await guarded("workspace.restore", restoreWorkspace)) toast.success(t.restored); };
  const del = async () => { if (await guarded("workspace.delete", deleteWorkspace)) { setAsk(false); toast.success(t.deleted, { duration: 12000, action: { label: t.undo, onClick: () => void undo() } }); } };
  const exportAll = () => { download(`${org.id}-export.json`, JSON.stringify({ workspace: org.name, exported_at: DEMO_NOW, tables: { ...db, organizations: [org] }, my_audit_trail: audit }, null, 2), "application/json"); log("export.run", org.name, "Workspace export (.json)"); toast.success(t.exported); };
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card><Heading note={t.consentNote}>{t.consent}</Heading>{!may.ok && <Notice className="mb-3" title={t.readOnly}>{may.reason}</Notice>}<div className="divide-y">{db.consents.map((x) => <div key={x.id} className="py-2"><Toggle label={t[x.key]} checked={x.granted} disabled={!may.ok} onChange={(v) => { save("consents", { ...x, granted: v, updated_at: DEMO_NOW }, { action: "consent.change", target: x.label, detail: v ? "Granted" : "Withdrawn" }); toast.success(t.consentDone); }} /></div>)}</div></Card>
      <Card className="grid content-start gap-5">
        <div><p className="mb-2 text-sm text-mute">{t.exportNote}</p><GuardButton verdict={can("export.run")} onClick={exportAll}><Download aria-hidden className="size-4" />{t.export}</GuardButton></div>
        <div><p className="mb-2 text-sm text-mute">{t.resetNote}</p><Button onClick={() => void resetDemo().then(() => toast.success(t.resetDone))}><RotateCcw aria-hidden className="size-4" />{t.reset}</Button></div>
        <div><p className="mb-2 text-sm text-mute">{t.delNote}</p><GuardButton variant="danger" verdict={can("workspace.delete")} onClick={() => setAsk(true)}><Trash2 aria-hidden className="size-4" />{t.del}</GuardButton></div>
      </Card>
      <Modal open={ask} onOpenChange={setAsk} title={t.delTitle} description={t.delText}><div className="flex justify-end gap-2"><Button onClick={() => setAsk(false)}>{c.cancel}</Button><Button variant="danger" onClick={() => void del()}>{t.delConfirm}</Button></div></Modal>
    </div>
  );
}
export function Memory() {
  const { db, org, audit, lang } = usePromaan();
  const t = useT(memory);
  const [tab, setTab] = useState("lessons");
  const [form, setForm] = useState<Mem | null>(null);
  const trail = [...audit].reverse().slice(0, 50);
  return (
    <>
      <PageHead title={t.title} intro={t.intro} bid={false} />
      <Tabs label={t.title} value={tab} onChange={setTab} tabs={[
        { value: "lessons", label: t.lessons, content: <Lessons onKeep={setForm} /> },
        { value: "remembers", label: t.remembers, content: <Remembers onEdit={setForm} /> },
        { value: "guidance", label: t.guidance, content: <><p className="mb-4 text-sm text-mute">{t.guidanceNote}</p><ul className="grid gap-3 md:grid-cols-2">{db.guidance_notes.map((g) => <li key={g.id}><Card className="h-full"><div className="mb-2 flex flex-wrap gap-1.5"><Pill tone="info" icon={false}>{t[g.topic]}</Pill><Pill tone={g.review_status === "reviewed" ? "ok" : "warn"}>{t[g.review_status]}</Pill></div><h2 className="text-lg">{g.title}</h2><p className="mt-1 text-sm">{g.body}</p><p className="mt-2 text-xs text-mute">{t.source}: {g.source}</p></Card></li>)}</ul></> },
        { value: "data", label: t.data, content: <YourData /> },
        { value: "trail", label: t.trail, content: <><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-mute">{t.trailNote}</p><LinkButton href="/audit">{t.toAudit}</LinkButton></div>{trail.length ? <ol className="divide-y rounded-md border bg-card">{trail.map((r) => <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3"><div className="min-w-0"><p className="text-sm font-medium">{r.action}</p><p className="break-words text-xs text-mute">{r.target}{r.detail && `: ${r.detail}`}</p></div><p className="text-xs tabular-nums text-mute">{formatInZone(r.at, org.timezone, lang)}, <span className="font-mono">{r.hash.slice(0, 10)}</span></p></li>)}</ol> : <Empty title={t.noTrail} />}</> },
      ]} />
      <Modal open={!!form} onOpenChange={(o) => { if (!o) setForm(null); }} title={form?.text && !db.memories.some((m) => m.id === form.id) ? t.offer : form?.text ? t.edit : t.add}>{form && <MemoryForm key={form.id} start={form} onDone={() => setForm(null)} />}</Modal>
    </>
  );
}
