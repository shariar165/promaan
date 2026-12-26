"use client";
/** Adds a document: file, pasted text or sample. Reading and rules run in the browser; the model only sorts afterwards. */
import { FileUp } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { Bar, Button, Card, Field, GuardButton, Heading, LinkButton, Notice, Pill, Textarea, cn } from "@/components/ui";
import { buildBid, type BuiltBid } from "@/lib/bid";
import { runAi } from "@/lib/client";
import { newId } from "@/lib/hash";
import { ReadError, readFile, readText } from "@/lib/read-file";
import type { Opportunity } from "@/lib/schema";
import { SAMPLES, type SampleDoc } from "@/lib/seed/docs";
import { usePromaan, useStore, useT } from "@/lib/store";
import type { PageText } from "@/lib/tools/extract";
import { fill, intake } from "@/i18n/intake";

const BATCH = 6;
type Note = { tone: "bad" | "warn" | "ok"; title: string; text?: string; bid?: string };
type Origin = { timezone?: string; country?: string; kind?: Opportunity["kind"]; synthetic?: boolean };
const kindOf = (pages: PageText[]): Opportunity["kind"] => { const head = pages.map((p) => p.text).join("\n").slice(0, 1500); return /\bgrants?\b/i.test(head) ? "grant" : /\btender\b|দরপত্র/iu.test(head) ? "tender" : "rfp"; };

export function AddDocument() {
  const { db, org, session, ready, can, addBid, aiOptions, setActiveBid } = usePromaan();
  const t = useT(intake);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const file = useRef<HTMLInputElement>(null), box = useRef<HTMLTextAreaElement>(null);
  const verdict = can("bid.intake");

  /** Model pass in small batches. Rows a person already changed are left alone. */
  const sortWithModel = async (rows: BuiltBid) => {
    const reqs = rows.requirements, bid = rows.opportunities[0];
    if (!aiOptions.providers.length || !reqs.length || !can("ai.run").ok) return;
    let done = 0;
    setProgress({ done, total: reqs.length });
    try {
      for (let i = 0; i < reqs.length; i += BATCH) {
        const batch = reqs.slice(i, i + BATCH);
        const r = await runAi({ task: "classify", ...aiOptions, synthetic: bid.synthetic, opportunity_id: bid.id, items: batch.map((q) => ({ id: q.id, ref: q.ref.slice(0, 20), quote: q.quote.slice(0, 1200) })) });
        const now = useStore.getState();
        now.saveRun(r.run);
        if (r.mode !== "online") break;
        const ids = new Set(batch.map((q) => q.id));
        now.save("requirements", now.db.requirements.flatMap((q) => {
          const m = ids.has(q.id) && q.classified_by === "rules" ? r.items.find((x) => x.id === q.id) : undefined;
          return m ? [{ ...q, type: m.type, title: (m.title || q.title).slice(0, 160), ambiguity: m.ambiguity ?? q.ambiguity, classified_by: "model" as const }] : [];
        }), null);
        done = Math.min(i + BATCH, reqs.length);
        setProgress({ done, total: reqs.length });
      }
      if (done) toast.success(t.sortDone);
    } catch { toast.error(fill(t.sortFailed, { done, total: reqs.length })); }
    setProgress(null);
  };
  const add = (name: string, pages: PageText[], from: Origin = {}) => {
    const rows = buildBid({ id: newId("bid"), org_id: org.id, org_name: org.name, name, pages, items: db.evidence_items, timezone: from.timezone ?? org.timezone, country: from.country, kind: from.kind ?? kindOf(pages), synthetic: from.synthetic, owner: session.profile_id });
    const bid = rows.opportunities[0];
    const twin = db.opportunities.find((o) => o.source_hash && o.source_hash === bid.source_hash);
    if (twin) { setActiveBid(twin.id); setNote({ tone: "warn", title: t.dupTitle, text: fill(t.dupText, { title: twin.title }), bid: twin.id }); return; }
    addBid(rows, { action: "bid.upload", target: bid.title, detail: `${name}: ${pages.length} pages, ${rows.requirements.length} requirements` });
    setNote({ tone: "ok", title: fill(t.addedTitle, { title: bid.title }), text: fill(t.addedText, { n: rows.requirements.length, p: pages.length }), bid: bid.id });
    toast.success(t.addedToast);
    void sortWithModel(rows);
  };
  const guarded = async (work: () => void | Promise<void>) => {
    if (!verdict.ok) { toast.error(verdict.reason); return; }
    setBusy(true); setNote(null);
    try { await work(); } catch (e) {
      const problem = e instanceof ReadError ? e.problem : "broken";
      setNote({ tone: "bad", title: t.problem[problem] });
      if (problem === "scanned") box.current?.focus();
    }
    setBusy(false);
  };
  const takeFile = (f: File | undefined) => { if (f) void guarded(async () => add(f.name, await readFile(f))); if (file.current) file.current.value = ""; };
  const takeText = (value: string) => void guarded(() => { add(t.pastedName, readText(value)); setText(""); });
  const takeSample = (s: SampleDoc) => void guarded(() => add(s.name, s.pages.map((p, i) => ({ number: i + 1, text: p })), { timezone: s.timezone, country: s.country, kind: s.kind, synthetic: true }));

  /** Text pasted on the landing page waits in sessionStorage. It is read once, then removed. */
  const fromLanding = useEffectEvent(() => {
    const waiting = sessionStorage.getItem("promaan-paste");
    if (!waiting) return;
    sessionStorage.removeItem("promaan-paste");
    setText(waiting);
    takeText(waiting);
  });
  useEffect(() => {
    if (!ready) return;
    const id = setTimeout(() => fromLanding(), 0);
    return () => clearTimeout(id);
  }, [ready]);

  return (
    <section aria-labelledby="add-doc" className="mb-10">
      <Heading note={t.addNote}><span id="add-doc">{t.add}</span></Heading>
      <div className="grid gap-4 lg:grid-cols-2">
        <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); takeFile(e.dataTransfer.files[0]); }}
          className={cn("flex min-h-52 flex-col items-center justify-center gap-3 rounded-md border border-dashed border-line-strong bg-card p-4 text-center", over && "border-solid border-stamp bg-stamp-soft")}>
          <FileUp aria-hidden className="size-7 text-mute" />
          <p className="text-sm text-mute">{busy ? t.reading : t.drop}</p>
          <GuardButton verdict={verdict} variant="primary" disabled={busy} onClick={() => file.current?.click()}>{t.choose}</GuardButton>
          <input ref={file} type="file" hidden aria-label={t.choose} accept=".pdf,.docx,.txt,application/pdf,text/plain" onChange={(e) => takeFile(e.target.files?.[0])} />
        </div>
        <Card className="flex flex-col gap-3">
          <Field label={t.paste} hint={t.pasteHint}>{(id) => <Textarea id={id} ref={box} rows={5} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
          <GuardButton verdict={verdict} className="self-start" disabled={busy || !text.trim()} onClick={() => takeText(text)}>{t.read}</GuardButton>
        </Card>
      </div>
      <div className="mt-4"><h3 className="text-lg">{t.samples}</h3><p className="text-sm text-mute">{t.samplesNote}</p>
        <ul className="mt-2 flex flex-wrap gap-2">{SAMPLES.map((s) => <li key={s.key} className="min-w-0 max-w-full"><Button className="h-auto max-w-full py-2 text-left" disabled={busy} onClick={() => takeSample(s)}><span className="min-w-0 break-words">{s.name.replace(/\.txt$/, "")}</span><Pill tone="info" icon={false}>{t.synthetic}</Pill></Button></li>)}</ul></div>
      <div aria-live="polite" className="mt-4 grid gap-3">
        {note && <Notice tone={note.tone} title={note.title}>{note.text && <p>{note.text}</p>}{note.bid && <LinkButton href={`/app/matrix?bid=${note.bid}`} className="mt-2">{t.openBid}</LinkButton>}</Notice>}
        {progress && <Card className="p-4 sm:p-4"><p className="text-sm font-medium tabular-nums">{fill(t.sorting, progress)}</p><p className="mb-2 text-xs text-mute">{t.sortNote}</p><Bar value={progress.done} max={progress.total} label={fill(t.sorting, progress)} /></Card>}
      </div>
    </section>
  );
}
