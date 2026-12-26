"use client";
/** Inline editor for one sentence. The proof check runs while the person types; only usable passages can be cited. */
import { useMemo, useState } from "react";
import { ProofPill } from "@/components/proof-line";
import { Button, Field, Input, Notice, Textarea } from "@/components/ui";
import type { Requirement, Sentence } from "@/lib/schema";
import { useT } from "@/lib/store";
import { proofCheck, searchEvidence, usable, type ProofContext } from "@/lib/tools/proof";
import { studio } from "@/i18n/studio";

export type SentenceDraft = Pick<Sentence, "text" | "evidence_ids" | "requirement_ids">;
export function SentenceEditor({ initial, isNew, reqs, ctx, onSave, onCancel }: { initial: SentenceDraft; isNew: boolean; reqs: Requirement[]; ctx: ProofContext; onSave: (d: SentenceDraft) => void; onCancel: () => void }) {
  const t = useT(studio);
  const [text, setText] = useState(initial.text);
  const [ev, setEv] = useState(() => initial.evidence_ids.filter((id) => { const c = ctx.chunks.find((x) => x.id === id); return !!c && usable(ctx.items.find((i) => i.id === c.evidence_id)).ok; }));
  const [rq, setRq] = useState(initial.requirement_ids);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const query = q.trim() || text.trim() || reqs.find((r) => rq.includes(r.id))?.quote || "";
  const found = useMemo(() => searchEvidence(query, ctx.items, { limit: 6 }).hits.map((h) => h.chunk), [query, ctx.items]);
  const list = [...ctx.chunks.filter((c) => ev.includes(c.id)), ...found.filter((c) => !ev.includes(c.id))];
  const now = proofCheck({ text, evidence_ids: ev }, ctx);
  const flip = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  const check = "mt-1 size-5 shrink-0 accent-[var(--stamp)]";
  return (
    <form className="my-3 grid gap-4 rounded-md border border-line-strong bg-paper p-3 font-sans text-sm sm:p-4" aria-label={isNew ? t.newSentence : t.editSentence}
      onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return setError(t.needText); onSave({ text: text.replace(/\s+/g, " ").trim(), evidence_ids: ev.slice(0, 8), requirement_ids: rq.slice(0, 12) }); }}>
      <Field label={isNew ? t.newSentence : t.editSentence}>{(id) => <Textarea id={id} rows={3} maxLength={1500} autoFocus className="prose-doc" value={text} onChange={(e) => { setText(e.target.value); setError(""); }} />}</Field>
      <div className="flex flex-wrap items-center gap-2" aria-live="polite"><span className="text-xs text-mute">{t.live}</span><ProofPill proof={now.proof} /><span className="min-w-0 break-words text-xs text-mute">{now.reason}</span></div>
      <fieldset className="min-w-0"><legend className="text-sm font-medium">{t.passages}</legend><p className="mb-2 text-xs text-mute">{t.passagesNote}</p>
        <Input type="search" aria-label={t.find} placeholder={t.find} value={q} onChange={(e) => setQ(e.target.value)} />
        {list.length ? <ul className="mt-2 max-h-64 divide-y overflow-y-auto rounded-md border bg-card">{list.map((c) => <li key={c.id}><label className="flex min-h-11 cursor-pointer items-start gap-3 px-3 py-2"><input type="checkbox" className={check} checked={ev.includes(c.id)} disabled={!ev.includes(c.id) && ev.length >= 8} onChange={() => setEv(flip(ev, c.id))} /><span className="min-w-0"><span className="block font-medium">{c.title}</span><span className="block break-words text-xs text-mute">{c.text}</span></span></label></li>)}</ul> : <p className="mt-2 text-sm text-mute">{t.noPassages}</p>}
      </fieldset>
      {reqs.length > 0 && <fieldset className="min-w-0"><legend className="mb-2 text-sm font-medium">{t.answers}</legend>
        <ul className="max-h-48 divide-y overflow-y-auto rounded-md border bg-card">{reqs.map((r) => <li key={r.id}><label className="flex min-h-11 cursor-pointer items-start gap-3 px-3 py-2"><input type="checkbox" className={check} checked={rq.includes(r.id)} onChange={() => setRq(flip(rq, r.id))} /><span className="min-w-0 break-words">{t.clause} {r.ref}: {r.title}</span></label></li>)}</ul></fieldset>}
      {error && <Notice tone="bad">{error}</Notice>}
      <div className="flex flex-wrap justify-end gap-2"><Button onClick={onCancel}>{t.cancel}</Button><Button type="submit" variant="primary">{t.save}</Button></div>
    </form>
  );
}
