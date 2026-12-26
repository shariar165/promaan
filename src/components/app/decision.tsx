"use client";
/** Bid decision: gates first, then the weighted score, then a named person decides and says why. */
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHead } from "@/components/app-shell";
import { Button, Card, Empty, Field, GuardButton, Heading, Input, LinkButton, Notice, Pill, Textarea, type Tone } from "@/components/ui";
import { gates, suggestFactors, type BidView } from "@/lib/bid";
import { newId } from "@/lib/hash";
import type { BidScore, Decision as DecisionRow, Weights } from "@/lib/schema";
import { useBid, usePromaan, useT } from "@/lib/store";
import { DEMO_NOW, daysLeft, formatInZone, isExpired } from "@/lib/time";
import { DEFAULT_WEIGHTS, scoreBid } from "@/lib/tools/scores";
import { fill } from "@/i18n/intake";
import { decision } from "@/i18n/decision";

const KEYS = ["fit", "evidence", "capacity", "value", "competition"] as const;
const GATE_TONE: Record<"pass" | "fail" | "check", Tone> = { pass: "ok", fail: "bad", check: "warn" };
const VERDICT_TONE: Record<"bid" | "consider" | "no_bid", Tone> = { bid: "ok", consider: "warn", no_bid: "bad" };
const clamp = (v: string) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));

function DecisionForm({ view }: { view: BidView }) {
  const { db, can, save, session, person, org, lang } = usePromaan();
  const t = useT(decision);
  const { bid } = view;
  const saved = db.bid_scores.find((s) => s.opportunity_id === bid.id);
  const suggested = useMemo(() => suggestFactors(view, daysLeft(bid.deadline), db.opportunities.filter((o) => o.outcome === "won").length, db.opportunities.filter((o) => o.outcome === "lost").length).factors, [view, bid.deadline, db.opportunities]);
  const [factors, setFactors] = useState<Weights>(saved?.factors ?? suggested);
  const [weights, setWeights] = useState<Weights>(saved?.weights ?? DEFAULT_WEIGHTS);
  const [choice, setChoice] = useState<DecisionRow["choice"]>("bid");
  const [reason, setReason] = useState("");
  /** Gates a person marked as failed are kept with the score; the bid carries the overall flag. */
  const marked = saved?.failed_gates ?? [];
  const list = gates(view, db.evidence_items).map((g) => {
    if (marked.includes(g.req.id)) return { ...g, state: "fail" as const, why: t.byPersonBad };
    if (g.state !== "pass" && g.req.status === "answered") return { ...g, state: "pass" as const, why: t.byPersonOk };
    return g;
  });
  const failing = list.filter((g) => g.state === "fail").map((g) => g.req.ref);
  const blocked = failing.length ? failing : bid.eligibility_failed ? ["eligibility"] : [];
  const sum = KEYS.reduce((n, k) => n + weights[k], 0);
  const score = scoreBid(factors, weights, blocked);
  const verdict = can("decision.record");
  const scoreRow = (failed_gates: string[]): BidScore => ({ id: saved?.id ?? newId("bs"), opportunity_id: bid.id, factors, weights, total: score.total, verdict: score.verdict, failed_gates });
  const mark = (id: string, ref: string, ok: boolean) => {
    const next = ok ? marked.filter((x) => x !== id) : [...new Set([...marked, id])];
    const req = view.requirements.find((r) => r.id === id)!;
    save("bid_scores", scoreRow(next), null);
    save("requirements", { ...req, status: ok ? "answered" : "open" }, null);
    save("opportunities", { ...bid, eligibility_failed: next.length > 0 }, { action: "gate.mark", target: `Clause ${ref}, ${bid.title}`, detail: ok ? `Marked as fixed by ${session.name}` : `Marked as failed by ${session.name}` });
    toast.success(ok ? t.fixedToast : t.failedToast);
  };
  const record = () => {
    if (sum !== 100) { toast.error(fill(t.sumBad, { n: sum })); return; }
    if (!reason.trim()) { toast.error(t.needReason); return; }
    save("bid_scores", scoreRow(marked), null);
    save("opportunities", { ...bid, stage: choice === "bid" && (bid.stage === "new" || bid.stage === "qualify") ? "draft" : bid.stage, outcome: choice === "no_bid" ? "no_bid" : "pending", outcome_reason: choice === "no_bid" ? reason.trim().slice(0, 500) : "" }, null);
    save("decisions", { id: newId("dec"), opportunity_id: bid.id, choice, reason: reason.trim().slice(0, 800), score: score.total, by: session.profile_id, at: DEMO_NOW }, { action: "decision.record", target: bid.title, detail: `${choice.replace("_", "-")}, score ${score.total}, by ${session.name}: ${reason.trim()}` });
    setReason("");
    toast.success(t.recorded);
  };
  const mine = db.decisions.filter((d) => d.opportunity_id === bid.id).reverse(), others = db.decisions.filter((d) => d.opportunity_id !== bid.id);
  const lessons = db.memories.filter((m) => m.kind === "episode" && !m.paused && !isExpired(m.expires_at)).slice(0, 5);
  const row = (d: DecisionRow) => <li key={d.id} className="py-3"><div className="flex flex-wrap items-center gap-2"><Pill tone={d.choice === "bid" ? "ok" : d.choice === "hold" ? "warn" : "bad"}>{t.choices[d.choice]}</Pill><span className="text-sm">{person(d.by)}, {formatInZone(d.at, org.timezone, lang, false)}, {t.scoreWord} {d.score}</span></div>{d.opportunity_id !== bid.id && <p className="mt-1 text-sm font-medium">{db.opportunities.find((o) => o.id === d.opportunity_id)?.title}</p>}<p className="mt-1 break-words text-sm text-mute">{d.reason}</p></li>;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="grid min-w-0 gap-6">
        {bid.outcome === "no_bid" && <Notice tone="warn">{t.closed}</Notice>}
        <Card><Heading note={t.gatesNote}>{t.gates}</Heading>
          {blocked.length > 0 && <Notice tone="bad" className="mb-3">{t.gateRule}</Notice>}
          {list.length ? <ul className="divide-y border-t">{list.map((g) => { const item = db.evidence_items.find((e) => g.why.includes(e.title)); return (
            <li key={g.req.id} className="py-3"><div className="flex flex-wrap items-center gap-2"><Pill tone={GATE_TONE[g.state]}>{t[g.state]}</Pill><span className="text-xs text-mute">{t.clause} {g.req.ref}, {t.page} {g.req.page}</span></div>
              <p className="prose-doc mt-1 break-words text-base leading-relaxed">{g.req.quote}</p><p className="text-sm text-mute">{g.why}</p>
              <div className="mt-1 flex flex-wrap items-center gap-x-4"><Link className="inline-flex min-h-11 items-center text-sm text-stamp underline underline-offset-4" href={`/app/matrix?bid=${bid.id}&req=${g.req.id}`}>{t.openClause}</Link><Link className="inline-flex min-h-11 items-center text-sm text-stamp underline underline-offset-4" href={`/app/library?bid=${bid.id}${item ? `&item=${item.id}` : ""}`}>{t.openLibrary}</Link>
                {g.state !== "pass" && <GuardButton verdict={verdict} onClick={() => mark(g.req.id, g.req.ref, true)}>{t.fixed}</GuardButton>}{(g.state === "check" || g.why === t.byPersonOk) && <GuardButton verdict={verdict} onClick={() => mark(g.req.id, g.req.ref, false)}>{t.failed}</GuardButton>}</div></li>); })}</ul> : <p className="text-sm text-mute">{t.noGates}</p>}
        </Card>
        <Card><Heading note={t.scoreNote}>{t.score}</Heading>
          <ul className="divide-y border-y">{KEYS.map((k) => (
            <li key={k} className="grid grid-cols-[minmax(0,1fr)_5rem_5rem] items-end gap-3 py-3">
              <div className="min-w-0"><p className="text-sm font-medium">{t.factors[k]}</p><input type="range" min={0} max={100} value={factors[k]} aria-label={t.factors[k]} onChange={(e) => setFactors({ ...factors, [k]: clamp(e.target.value) })} className="h-11 w-full accent-[var(--stamp)]" /></div>
              <Field label={<span className="text-xs font-normal text-mute">{t.factor}</span>}>{(id) => <Input id={id} type="number" inputMode="numeric" min={0} max={100} className="px-2 tabular-nums" value={factors[k]} onChange={(e) => setFactors({ ...factors, [k]: clamp(e.target.value) })} />}</Field>
              <Field label={<span className="text-xs font-normal text-mute">{t.weight}</span>}>{(id) => <Input id={id} type="number" inputMode="numeric" min={0} max={100} className="px-2 tabular-nums" value={weights[k]} onChange={(e) => setWeights({ ...weights, [k]: clamp(e.target.value) })} />}</Field>
            </li>))}</ul>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><Pill tone={sum === 100 ? "ok" : "bad"}>{fill(sum === 100 ? t.sum : t.sumBad, { n: sum })}</Pill><Button onClick={() => setWeights(DEFAULT_WEIGHTS)}>{t.reset}</Button></div>
          <div className="mt-4 flex flex-wrap items-center gap-4 border-t pt-4" aria-live="polite"><div><p className="text-xs text-mute">{t.total}</p><p className="font-serif text-4xl tabular-nums">{score.total}</p></div><Pill tone={VERDICT_TONE[score.verdict]} className="text-sm">{t.verdict[score.verdict]}</Pill>{score.gated && <p className="text-sm text-bad-ink">{t.gateRule}</p>}</div>
          <p className="mt-3 text-xs text-mute">{t.formulaTitle}: {t.formula}</p>
        </Card>
        <Card><Heading note={t.decideNote}>{t.decide}</Heading>
          <fieldset><legend className="mb-1 text-sm font-medium">{t.choice}</legend><div className="flex flex-wrap gap-2">{(["bid", "no_bid", "hold"] as const).map((c) => <label key={c} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-line-strong bg-card px-4 text-sm has-checked:border-stamp has-checked:bg-stamp-soft"><input type="radio" name="choice" value={c} checked={choice === c} onChange={() => setChoice(c)} className="size-4 accent-[var(--stamp)]" />{t.choices[c]}</label>)}</div></fieldset>
          <Field label={t.reason} hint={t.reasonHint} className="mt-4">{(id) => <Textarea id={id} rows={3} maxLength={800} required value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-sm">{t.by}: <strong>{session.name}</strong></p><GuardButton verdict={verdict} variant="primary" onClick={record}>{t.record}</GuardButton></div>
          {!verdict.ok && <p className="mt-2 text-sm text-mute">{verdict.reason}</p>}
        </Card>
      </div>
      <div className="grid min-w-0 gap-6">
        <Card><Heading>{t.past}</Heading>{mine.length ? <ul className="divide-y border-t">{mine.map(row)}</ul> : <p className="text-sm text-mute">{t.noPast}</p>}{others.length > 0 && <><h3 className="mb-1 mt-5 text-lg">{t.others}</h3><ul className="divide-y border-t">{others.map(row)}</ul></>}</Card>
        <Card><Heading>{t.lessons}</Heading>{lessons.length ? <ul className="divide-y border-t">{lessons.map((m) => <li key={m.id} className="py-3"><p className="break-words text-sm">{m.text}</p><p className="mt-1 text-xs text-mute">{t.source}: {m.source}, {formatInZone(m.created_at, org.timezone, lang, false)}</p></li>)}</ul> : <p className="text-sm text-mute">{t.noLessons}</p>}</Card>
      </div>
    </div>
  );
}
export function Decision() {
  const t = useT(decision);
  const view = useBid();
  const ready = usePromaan().ready;
  return <><PageHead title={t.title} intro={t.intro} />{view ? <DecisionForm key={`${view.bid.id}-${ready}`} view={view} /> : <Empty title={t.noBid} action={<LinkButton href="/app/intake" variant="primary">{t.toIntake}</LinkButton>}>{t.noBidText}</Empty>}</>;
}
