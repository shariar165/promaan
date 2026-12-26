"use client";
/** Review: readiness with its formula, blockers with their fixes, the Evaluator's advice, and approvals by a named person. */
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { PageHead } from "@/components/app-shell";
import { ReadinessRing } from "@/components/readiness-ring";
import { Bar, Button, Empty, Field, GuardButton, Heading, LinkButton, Modal, Notice, Pill, Skeleton, Stat, Table, Textarea, type Tone } from "@/components/ui";
import { sectionWords, type BidView, type Blocker } from "@/lib/bid";
import { ApiFail, api, runAi } from "@/lib/client";
import type { ApproveResult, EvaluateResult } from "@/lib/contracts";
import { newId } from "@/lib/hash";
import type { Section } from "@/lib/schema";
import { useBid, usePromaan, useT } from "@/lib/store";
import { READINESS_FORMULA } from "@/lib/tools/scores";
import { blockerText, review } from "@/i18n/review";

const STATUS_TONE: Record<Section["status"], Tone> = { empty: "mute", draft: "info", in_review: "warn", approved: "ok" };
const KINDS: Blocker["kind"][] = ["eligibility", "confirm", "mandatory", "form", "expired", "unproven", "addendum", "length", "approval"];

function Readiness({ v }: { v: BidView }) {
  const t = useT(review);
  const r = v.readiness, open = v.requirements.filter((x) => x.strength === "must" && x.status !== "answered" && x.status !== "not_applicable").length;
  return (
    <section aria-labelledby="ready" className="mb-10"><Heading><span id="ready">{t.readiness}</span></Heading>
      <div className="grid gap-6 md:grid-cols-[14rem_minmax(0,1fr)]">
        <div className="flex items-center gap-5 md:flex-col md:items-start"><ReadinessRing score={r.score} size={112} label={t.readiness} /><div className="grid gap-3"><Stat label={t.shown} value={r.score} /><Stat label={t.raw} value={r.raw} /></div></div>
        <div className="min-w-0">
          <Table caption={t.readiness} head={[t.part, t.weight, t.count, t.share, t.points]}>
            {r.parts.map((p) => <tr key={p.key}><td>{t[p.key]}</td><td className="tabular-nums">{p.weight}</td><td className="tabular-nums">{p.detail}</td><td className="tabular-nums">{Math.round(p.share * 100)}%</td><td className="tabular-nums">{p.points}</td></tr>)}
            <tr className="font-semibold"><td>{t.total}</td><td className="tabular-nums">100</td><td /><td /><td className="tabular-nums">{r.raw}</td></tr>
          </Table>
          <p className="mt-3 text-sm text-mute"><span className="font-medium text-ink">{t.formula}:</span> {t.formulaText || READINESS_FORMULA}</p>
          {r.capReason ? <Notice tone="warn" className="mt-3" title={t.capped}>{v.bid.eligibility_failed ? t.capElig : `${open} ${open === 1 ? t.capOne : t.capMany}`}.</Notice> : <p className="mt-3 text-sm">{t.notCapped}</p>}
        </div>
      </div>
    </section>
  );
}
function Blockers({ v }: { v: BidView }) {
  const { lang } = usePromaan();
  const t = useT(review);
  return (
    <section aria-labelledby="blockers" className="mb-10"><Heading note={t.blockersNote} action={<Pill tone={v.blockers.length ? "bad" : "ok"}>{v.blockers.length}</Pill>}><span id="blockers">{t.blockers}</span></Heading>
      {!v.blockers.length ? <Empty title={t.noBlockers} /> : <div className="grid gap-6 md:grid-cols-2">{KINDS.map((k) => { const rows = v.blockers.filter((b) => b.kind === k); return rows.length ? (
        <div key={k} className="min-w-0"><h3 className="mb-1 flex items-baseline justify-between border-b pb-1 text-base">{t[`k_${k}`]}<span className="font-sans text-sm font-normal tabular-nums text-mute">{rows.length}</span></h3>
          <ul className="divide-y">{rows.map((b, i) => <li key={i}><Link href={b.href} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm hover:bg-stamp-soft"><span className="min-w-0"><span className="block break-words font-medium text-stamp">{blockerText(b.title, lang)}</span><span className="block break-words text-xs text-mute">{blockerText(b.detail, lang)}</span></span><ArrowRight aria-hidden className="size-4 shrink-0 text-stamp" /></Link></li>)}</ul></div>) : null; })}</div>}
    </section>
  );
}
function Evaluator({ v }: { v: BidView }) {
  const { aiOptions, can, chunks, saveRun } = usePromaan();
  const t = useT(review);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [res, setRes] = useState<EvaluateResult | null>(null);
  const secret = new Set(chunks.filter((c) => c.class === "Restricted").map((c) => c.id));
  const rows = v.criteria.map((c) => {
    const secs = v.sections.filter((s) => s.criterion_ids.includes(c.id)), ids = new Set(secs.map((s) => s.id));
    const mine = v.sentences.filter((s) => ids.has(s.section_id));
    const reqs = v.requirements.filter((r) => r.status !== "not_applicable" && ((r.section_id && ids.has(r.section_id)) || secs.some((s) => s.requirement_ids.includes(r.id))));
    const open = reqs.filter((r) => r.status !== "answered");
    return { c, section: secs[0], proven: mine.filter((s) => s.proof === "green").length, total: mine.length, met: reqs.length - open.length, reqs: reqs.length, open, held: mine.some((s) => s.evidence_ids.some((e) => secret.has(e))), text: mine.filter((s) => !s.evidence_ids.some((e) => secret.has(e))).map((s) => s.text).join(" ").slice(0, 2500) };
  });
  const run = async () => {
    setBusy(true); setError("");
    try {
      const r = await runAi<"evaluate">({ task: "evaluate", ...aiOptions, synthetic: v.bid.synthetic, opportunity_id: v.bid.id, criteria: rows.slice(0, 10).map((x) => ({ id: x.c.id, title: x.c.title, weight: x.c.weight, text: x.text, proven: x.proven, total: x.total, open: x.open.slice(0, 20).map((o) => o.title) })) });
      saveRun(r.run); setRes(r); toast.success(t.ready);
    } catch (e) { const why = e instanceof ApiFail || e instanceof Error ? e.message : String(e); setError(why); toast.error(why); }
    setBusy(false);
  };
  return (
    <section aria-labelledby="evaluator" className="mb-10"><Heading note={t.evaluatorNote} action={rows.length ? <GuardButton verdict={can("ai.run")} variant="primary" disabled={busy} onClick={() => void run()}>{res ? t.again : t.run}</GuardButton> : undefined}><span id="evaluator">{t.evaluator}</span></Heading>
      {!rows.length ? <Empty title={t.noCriteria} /> : (
        <>
          {error && <Notice tone="bad" className="mb-3" title={t.failed}>{error}</Notice>}
          <p className="mb-3 text-sm text-mute" role="status">{busy ? t.reading : res ? <><Pill tone="info">{res.mode === "offline" ? t.offline : t.advice}</Pill>{rows.some((x) => x.held) && ` ${t.held}`}</> : t.rules}</p>
          <ul className="divide-y rounded-md border bg-card">{rows.map((x) => { const got = res?.criteria.find((k) => k.id === x.c.id); return (
            <li key={x.c.id} className="grid gap-x-6 gap-y-3 px-4 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
              <div className="min-w-0"><h3 className="break-words text-base">{x.section ? <Link className="hover:underline" href={`/app/studio?bid=${v.bid.id}&section=${x.section.id}`}>{x.c.title}</Link> : x.c.title}</h3><p className="text-xs text-mute">{t.weight} {x.c.weight}</p>
                <p className="mt-2 text-xs text-mute">{t.proven}: <span className="tabular-nums text-ink">{x.total ? `${x.proven}/${x.total}` : t.noText}</span></p><Bar value={x.proven} max={x.total || 1} label={`${t.proven}: ${x.c.title}`} />
                <p className="mt-2 text-xs text-mute">{t.covered}: <span className="tabular-nums text-ink">{x.met}/{x.reqs}</span></p><Bar value={x.met} max={x.reqs || 1} label={`${t.covered}: ${x.c.title}`} /></div>
              <div className="min-w-0 text-sm">{busy ? <div className="grid gap-2"><Skeleton /><Skeleton className="w-5/6" /><Skeleton className="w-2/3" /></div> : got ? <dl className="grid gap-2"><div><dt className="text-xs text-mute">{t.score}</dt><dd className="font-serif text-2xl tabular-nums">{Math.round(got.score)}<span className="text-sm text-mute">/100</span></dd></div><div><dt className="text-xs text-mute">{t.reason}</dt><dd className="break-words">{got.reason}</dd></div><div><dt className="text-xs text-mute">{t.fix}</dt><dd className="break-words">{got.fix}</dd></div></dl>
                : x.open.length ? <ul className="list-disc pl-5 text-mute">{x.open.slice(0, 4).map((o) => <li key={o.id} className="break-words"><Link className="hover:underline" href={`/app/matrix?bid=${v.bid.id}&req=${o.id}`}>{o.ref} {o.title}</Link></li>)}</ul> : null}</div>
            </li>); })}</ul>
        </>)}
    </section>
  );
}
function Approvals({ v }: { v: BidView }) {
  const { can, person, session, save } = usePromaan();
  const t = useT(review);
  const [busy, setBusy] = useState("");
  const [refused, setRefused] = useState("");
  const [back, setBack] = useState<Section | null>(null);
  const [note, setNote] = useState("");
  const approve = async (s: Section) => {
    setBusy(s.id); setRefused("");
    try {
      const r = await api<ApproveResult>("/api/approve", { kind: "section", target_id: s.id, opportunity_id: v.bid.id, author_id: s.author_id });
      save("sections", { ...s, status: "approved", approved_by: session.profile_id, updated_at: r.at }, null);
      save("approvals", { id: newId("ap"), opportunity_id: v.bid.id, kind: "section", target_id: s.id, by: session.profile_id, at: r.at, note: "" }, { action: "section.approve", target: s.title, detail: `Approved by ${session.name}` });
      toast.success(t.approvedToast);
    } catch (e) { const why = e instanceof ApiFail || e instanceof Error ? e.message : String(e); setRefused(why); toast.error(why); }
    setBusy("");
  };
  const sendBack = (s: Section) => {
    const text = note.trim();
    if (!text) return toast.error(t.backNeed);
    save("sections", { ...s, status: "draft", approved_by: null, updated_at: new Date().toISOString() }, null);
    save("comments", { id: newId("cm"), section_id: s.id, opportunity_id: v.bid.id, by: session.profile_id, at: new Date().toISOString(), text: text.slice(0, 1000), resolved: false }, { action: "section.sendback", target: s.title, detail: text.slice(0, 200) });
    setBack(null); setNote(""); toast.success(t.sentBack);
  };
  return (
    <section aria-labelledby="approvals"><Heading note={t.sectionsNote}><span id="approvals">{t.sections}</span></Heading>
      {refused && <Notice tone="bad" className="mb-3">{refused}</Notice>}
      <ul className="divide-y rounded-md border bg-card">{v.sections.map((s) => { const red = v.sentences.filter((x) => x.section_id === s.id && x.proof === "red").length; const studio = `/app/studio?bid=${v.bid.id}&section=${s.id}`; return (
        <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 px-4 py-3">
          <div className="min-w-0 flex-1 basis-64"><p className="break-words text-sm font-medium"><Link href={studio} className="hover:underline">{s.title}</Link></p><p className="text-xs text-mute">{t.author}: {person(s.author_id)}. {sectionWords(v.sentences, s.id)}/{s.max_words}</p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5"><Pill tone={STATUS_TONE[s.status]}>{t[s.status]}{s.approved_by ? ` ${t.approvedBy} ${person(s.approved_by)}` : ""}</Pill></div>
            {red > 0 && <p className="mt-1 text-xs text-bad-ink">{red} {red === 1 ? t.redOne : t.redMany}</p>}</div>
          <div className="flex flex-wrap gap-2">{s.status === "empty" ? <LinkButton href={studio}>{t.writeFirst}</LinkButton> : <>
            {s.status !== "approved" && (red > 0 ? <LinkButton href={studio}>{t.openStudio}</LinkButton> : <GuardButton verdict={can("section.approve", s.author_id)} variant="primary" disabled={busy === s.id} onClick={() => void approve(s)}>{t.approve}</GuardButton>)}
            {s.status !== "draft" && <GuardButton verdict={can("section.approve")} onClick={() => { setNote(""); setBack(s); }}>{t.sendBack}</GuardButton>}</>}</div>
        </li>); })}</ul>
      {back && <Modal open onOpenChange={(o) => { if (!o) setBack(null); }} title={t.backTitle} description={`${back.title}. ${t.backText}`}>
        <Field label={t.backLabel}>{(id) => <Textarea id={id} rows={4} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        <div className="mt-4 flex flex-wrap justify-end gap-2"><Button onClick={() => setBack(null)}>{t.cancel}</Button><Button variant="primary" disabled={!note.trim()} onClick={() => sendBack(back)}>{t.sendBack}</Button></div></Modal>}
    </section>
  );
}
export function Review() {
  const v = useBid();
  const t = useT(review);
  return (
    <>
      <PageHead title={t.title} intro={t.intro} />
      {v ? <><Readiness v={v} /><Blockers v={v} /><Evaluator key={v.bid.id} v={v} /><Approvals v={v} /></> : <Empty title={t.noBid} action={<LinkButton href="/app/intake" variant="primary">{t.addBid}</LinkButton>}>{t.noBidText}</Empty>}
    </>
  );
}
