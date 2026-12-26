"use client";
/** Studio: requirement, draft and evidence side by side. The browser's proof check decides every colour, never the model. */
import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { PageHead } from "@/components/app-shell";
import { ProofLine } from "@/components/proof-line";
import { Bar, Empty, Field, GuardButton, Heading, Input, LinkButton, Notice, Pill, Select, Skeleton, cn, type Tone } from "@/components/ui";
import { draftSectionRows, sectionWords, syncStatus, type BidView } from "@/lib/bid";
import { ApiFail, runAi } from "@/lib/client";
import type { AiMode, ChunkLite } from "@/lib/contracts";
import { newId } from "@/lib/hash";
import { LANGS, type AuditEvent, type EvidenceChunk, type Lang, type Requirement, type Section, type Sentence, type Version } from "@/lib/schema";
import { useBid, usePromaan, useStore, useT } from "@/lib/store";
import { isExpired } from "@/lib/time";
import { packVersion, unpackVersion } from "@/lib/diff";
import { MIN_SUPPORT, proofCheck, searchEvidence, supportFor } from "@/lib/tools/proof";
import { contentStems, expandQuery, splitSentences } from "@/lib/tools/words";
import { studio } from "@/i18n/studio";
import { DeepLink } from "./library-deeplink";
import { SentenceEditor, type SentenceDraft } from "./studio-editor";
import { Comments, Versions } from "./studio-history";

const STATUS_TONE: Record<Section["status"], Tone> = { empty: "mute", draft: "info", in_review: "warn", approved: "ok" };
const RANK = { green: 0, amber: 1, red: 2 } as const;
const NEEDS = /^(evidence needed|প্রমাণ দরকার)/i;
type Busy = { steps: string[]; at: number } | null;
type Result = { tone: Tone; title: string; note: string; unanswered: Requirement[] } | null;

function Outline({ v, active, onPick }: { v: BidView; active: string; onPick: (id: string) => void }) {
  const t = useT(studio);
  return (
    <nav aria-label={t.outline} className="min-w-0 lg:col-start-1 lg:row-start-1"><h2 className="mb-2 text-lg">{t.outline}</h2>
      <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">{v.sections.map((s) => {
        const n = sectionWords(v.sentences, s.id), red = v.sentences.filter((x) => x.section_id === s.id && x.proof === "red").length;
        return <li key={s.id} className="w-52 shrink-0 lg:w-auto"><button type="button" aria-current={s.id === active ? "true" : undefined} onClick={() => onPick(s.id)} className="flex h-full min-h-11 w-full flex-col items-start gap-1 rounded-md border bg-card px-3 py-2 text-left text-sm hover:bg-stamp-soft aria-[current=true]:border-stamp aria-[current=true]:bg-stamp-soft"><span className="break-words font-medium leading-snug">{s.title}</span><span className={cn("text-xs tabular-nums", n > s.max_words ? "font-semibold text-bad-ink" : "text-mute")}>{n} {t.of} {s.max_words} {t.words}</span><span className="flex flex-wrap gap-1"><Pill tone={STATUS_TONE[s.status]}>{t[s.status]}</Pill>{red > 0 && <Pill tone="bad">{red} {t.red}</Pill>}</span></button></li>;
      })}</ul>
    </nav>
  );
}
function Working({ busy }: { busy: NonNullable<Busy> }) {
  const t = useT(studio);
  return (
    <div role="status" className="mb-4 rounded-md border bg-card p-4"><p className="mb-2 text-sm font-medium">{t.working}</p>
      <ol className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">{busy.steps.map((s, i) => <li key={s} className="flex items-center gap-1.5">{s}<Pill tone={i < busy.at ? "ok" : i === busy.at ? "info" : "mute"}>{i < busy.at ? t.done : i === busy.at ? t.running : t.waiting}</Pill></li>)}</ol>
      <div className="grid gap-2"><Skeleton /><Skeleton className="w-11/12" /><Skeleton className="w-4/5" /><Skeleton className="w-2/3" /></div>
    </div>
  );
}

function Desk({ v, section }: { v: BidView; section: Section }) {
  const { db, org, session, chunks, aiOptions, can, save, saveRun } = usePromaan();
  const t = useT(studio);
  const { bid } = v;
  const items = db.evidence_items;
  const reqs = v.requirements.filter((r) => r.section_id === section.id || section.requirement_ids.includes(r.id));
  const rows = v.sentences.filter((s) => s.section_id === section.id);
  const words = sectionWords(v.sentences, section.id), over = words - section.max_words;
  const ctx = useMemo(() => ({ chunks, items, allow: [org.name, bid.issuer, bid.title] }), [chunks, items, org.name, bid.issuer, bid.title]);
  const [pane, setPane] = useState<"req" | "draft" | "proof">("draft");
  const [reqId, setReqId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [fresh, setFresh] = useState<SentenceDraft | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [result, setResult] = useState<Result>(null);
  const [lang, setLang] = useState<Lang>(section.lang === "bn" ? "en" : "bn");
  const req = reqs.find((r) => r.id === reqId) ?? reqs.find((r) => r.status !== "answered") ?? reqs[0] ?? null;
  const mayEdit = can("section.edit"), mayRun = mayEdit.ok ? can("ai.run") : mayEdit;
  const searchText = query.trim() || req?.quote || section.title;
  const { hits, blocked } = searchEvidence(searchText, items);
  const answersReq = (r: Requirement, list: Sentence[]) => list.some((s) => s.proof === "green" && s.requirement_ids.includes(r.id));

  /** Saves the section's sentences as one change: order, status and the requirements they answer stay in step. */
  const commit = (next: Sentence[], audit: AuditEvent, patch: Partial<Section> = {}) => {
    const st = useStore.getState();
    const all = st.db.sentences.filter((s) => s.opportunity_id === bid.id);
    const old = new Map(all.filter((s) => s.section_id === section.id).map((s) => [s.id, s]));
    const ordered = next.map((s, i) => ({ ...s, order: i + 1 }));
    const keep = new Set(ordered.map((s) => s.id));
    const gone = [...old.keys()].filter((id) => !keep.has(id));
    const changed = ordered.filter((s) => JSON.stringify(old.get(s.id)) !== JSON.stringify(s));
    if (gone.length) st.remove("sentences", gone, null);
    if (changed.length) st.save("sentences", changed, null);
    const cur = st.db.sections.find((s) => s.id === section.id) ?? section;
    st.save("sections", { ...cur, status: ordered.length ? "draft" : "empty", approved_by: null, updated_at: new Date().toISOString(), ...patch }, audit);
    const bidReqs = st.db.requirements.filter((r) => r.opportunity_id === bid.id);
    const after = [...all.filter((s) => s.section_id !== section.id), ...ordered];
    const synced = syncStatus(bidReqs, after).map((r): Requirement => r.status === "answered" && all.some((s) => s.requirement_ids.includes(r.id)) && !after.some((s) => s.requirement_ids.includes(r.id)) ? { ...r, status: r.evidence_ids.length ? "in_progress" : "open" } : r).filter((r, i) => r !== bidReqs[i]);
    if (synced.length) st.save("requirements", synced, null);
  };
  const judge = (s: SentenceDraft, ai: boolean, id = newId("sn")): Sentence => {
    const p = proofCheck(s, ctx);
    return { id, section_id: section.id, opportunity_id: bid.id, order: 0, text: s.text, evidence_ids: s.evidence_ids, requirement_ids: s.requirement_ids, proof: p.proof, reason: p.reason.slice(0, 400), ai_written: ai };
  };
  const saveVersion = (label: string) => {
    if (!rows.length) return;
    save("versions", { id: newId("v"), section_id: section.id, opportunity_id: bid.id, label, at: new Date().toISOString(), by: session.profile_id, text: packVersion(rows) }, null);
  };
  const ask = (ok: typeof mayEdit) => { if (!ok.ok) toast.error(ok.reason); return ok.ok; };

  const saveSentence = (d: SentenceDraft, id: string | null) => {
    if (!ask(mayEdit)) return;
    const row = judge(d, false, id ?? undefined);
    commit(id ? rows.map((s) => (s.id === id ? row : s)) : [...rows, row], { action: "section.edit", target: section.title, detail: `${id ? "Sentence changed" : "Sentence added"}: ${row.proof}` });
    setEditing(null); setFresh(null);
    if (row.proof === "red") toast.warning(`${t.saved}. ${row.reason}`); else toast.success(t.saved);
  };
  const move = (i: number, by: number) => {
    if (!ask(mayEdit)) return;
    const next = [...rows];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    commit(next, { action: "section.edit", target: section.title, detail: "Sentence moved" });
  };
  const drop = (s: Sentence) => {
    if (!ask(mayEdit)) return;
    const before = rows;
    commit(rows.filter((x) => x.id !== s.id), { action: "section.edit", target: section.title, detail: "Sentence deleted" });
    toast.success(t.deleted, { action: { label: t.undo, onClick: () => commit(before, { action: "section.edit", target: section.title, detail: "Deleted sentence put back" }, { status: section.status, approved_by: section.approved_by }) } });
  };

  /** Evidence Finder: the best passages of each requirement in turn, at most 14, never Restricted. */
  const pick = (part: Requirement[]): ChunkLite[] => {
    const lists = (part.length ? part.map((r) => r.quote) : [section.title]).map((q) => searchEvidence(q, items).hits.map((h) => h.chunk).filter((c) => c.class !== "Restricted"));
    const out = new Map<string, ChunkLite>();
    for (let k = 0; k < 5; k++) for (const l of lists) if (l[k] && out.size < 14) out.set(l[k].id, l[k]);
    return [...out.values()];
  };
  const lite = (r: Requirement) => ({ id: r.id, ref: r.ref, quote: r.quote, strength: r.strength });
  const base = { ...aiOptions, synthetic: bid.synthetic, opportunity_id: bid.id };

  const write = async () => {
    if (!ask(mayRun)) return;
    const steps = [t.planner, t.finder, t.writer, t.check];
    setResult(null); setEditing(null); setFresh(null); setBusy({ steps, at: 2 });
    const plan = reqs.filter((r) => r.status !== "not_applicable").sort((a, b) => Number(b.strength === "must") - Number(a.strength === "must"));
    const remembered = db.consents.some((c) => c.key === "memory" && c.granted) ? db.memories.filter((m) => !m.paused && !isExpired(m.expires_at) && (m.kind === "episode" || m.confirmed_by)).slice(0, 5).map((m) => m.text) : [];
    let next: Sentence[] = [], note = "", mode: AiMode = "online", failed = "";
    const missing = new Set<string>();
    try {
      for (let i = 0; i === 0 || i < plan.length; i += 10) {
        const part = plan.slice(i, i + 10);
        const r = await runAi<"draft">({ task: "draft", ...base, lang: section.lang, section: { id: section.id, title: section.title, target_words: Math.max(40, Math.round((section.target_words * (part.length || 1)) / (plan.length || 1))) }, org_name: org.name, issuer: bid.issuer, requirements: part.map(lite), evidence: pick(part), memories: remembered });
        saveRun(r.run);
        if (r.mode === "offline") mode = "offline";
        note = [note, r.note].filter((x, k, a) => x && a.indexOf(x) === k).join(" ");
        r.unanswered.forEach((id) => missing.add(id));
        next.push(...r.sentences.filter((s) => s.text.trim()).map((s) => judge({ text: s.text.slice(0, 1500), evidence_ids: s.evidence_ids.filter((id) => chunks.some((c) => c.id === id)), requirement_ids: s.requirement_ids.filter((id) => reqs.some((q) => q.id === id)) }, true)));
      }
      if (!next.length) throw new Error("");
    } catch (e) {
      failed = e instanceof Error ? e.message : ""; mode = "offline";
      const local = draftSectionRows(section, plan, items, ctx.allow);
      next = local.sentences.map((s) => judge(s, true, s.id));
      local.unanswered.forEach((id) => missing.add(id));
    }
    setBusy({ steps, at: 3 });
    const open = plan.filter((r) => r.strength === "must" && (missing.has(r.id) || missing.has(r.ref) || !next.some((s) => s.requirement_ids.includes(r.id))) && !answersReq(r, next));
    if (next.length) {
      saveVersion(t.beforeWrite);
      commit(next, { action: "section.draft", target: section.title, detail: `${next.length} sentences, ${next.filter((s) => s.proof === "green").length} proven, ${mode}` }, { author_id: session.profile_id });
      toast.success(t.drafted);
    }
    setResult({ tone: mode === "offline" ? "info" : "ok", title: next.length ? (mode === "offline" ? t.offline : t.drafted) : t.failed, note: failed || note, unanswered: open });
    setBusy(null);
  };

  const rewrite = async (how: "improve" | "shorten" | "translate") => {
    if (!ask(mayRun)) return;
    const secret = new Set(chunks.filter((c) => c.class === "Restricted").map((c) => c.id));
    const held = (s: Sentence) => s.evidence_ids.some((id) => secret.has(id));
    const send = rows.filter((s) => !held(s) && !NEEDS.test(s.text));
    if (!send.length) { setResult({ tone: "warn", title: t.failed, note: t.nothing, unanswered: [] }); return; }
    const groups: { list: Sentence[]; ev: Map<string, EvidenceChunk> }[] = [];
    for (const s of send) {
      const mine = chunks.filter((c) => s.evidence_ids.includes(c.id));
      let g = groups.at(-1);
      if (!g || g.list.length >= 12 || new Set([...g.ev.keys(), ...mine.map((c) => c.id)]).size > 14) { g = { list: [], ev: new Map() }; groups.push(g); }
      g.list.push(s); mine.slice(0, 14).forEach((c) => g.ev.set(c.id, c));
    }
    const steps = [t.finder, t.writer, t.check];
    setResult(null); setEditing(null); setFresh(null); setBusy({ steps, at: 1 });
    const to = how === "translate" ? lang : section.lang;
    try {
      const swap = new Map<string, Sentence[]>();
      let note = "", mode: AiMode = "online";
      for (const g of groups) {
        const ids = new Set(g.list.flatMap((s) => s.requirement_ids));
        const r = await runAi<"rewrite">({ task: "rewrite", ...base, mode: how, lang: to, section: { id: section.id, title: section.title }, org_name: org.name, issuer: bid.issuer, sentences: g.list.map((s) => ({ text: s.text, evidence_ids: s.evidence_ids.slice(0, 8), requirement_ids: s.requirement_ids.slice(0, 12) })), requirements: reqs.filter((q) => ids.has(q.id)).slice(0, 14).map(lite), evidence: [...g.ev.values()] });
        saveRun(r.run);
        if (r.mode === "offline") mode = "offline";
        note = [note, r.note].filter((x, k, a) => x && a.indexOf(x) === k).join(" ");
        const got = r.sentences.filter((s) => s.text.trim());
        if (!got.length) continue;
        const even = got.length === g.list.length;
        const made = got.map((s, i) => {
          const from = even ? g.list[i] : null;
          const ev = s.evidence_ids.filter((id) => chunks.some((c) => c.id === id)), rq = s.requirement_ids.filter((id) => reqs.some((q) => q.id === id));
          if (from && from.text === s.text.trim()) return from;
          return judge({ text: s.text.trim().slice(0, 1500), evidence_ids: ev.length ? ev : from?.evidence_ids ?? [], requirement_ids: rq.length ? rq : from?.requirement_ids ?? [] }, true);
        });
        g.list.forEach((s, i) => swap.set(s.id, even ? [made[i]] : i === 0 ? made : []));
      }
      setBusy({ steps, at: 2 });
      const next = rows.flatMap((s) => swap.get(s.id) ?? [s]);
      const extra = [note, rows.some(held) ? t.kept : "", how === "translate" ? t.translated : ""].filter(Boolean).join(" ");
      if (next.every((s, i) => s.text === rows[i]?.text)) setResult({ tone: "info", title: t.unchanged, note, unanswered: [] });
      else {
        saveVersion(t.beforeRewrite);
        commit(next, { action: `section.${how}`, target: section.title, detail: `${next.length} sentences, ${next.filter((s) => s.proof === "green").length} proven, ${to}, ${mode}` }, { lang: to });
        setResult({ tone: "ok", title: t.rewritten, note: extra, unanswered: reqs.filter((r) => r.strength === "must" && r.status !== "not_applicable" && !answersReq(r, next)) });
        toast.success(t.rewritten);
      }
    } catch (e) {
      const why = e instanceof ApiFail || e instanceof Error ? e.message : String(e);
      setResult({ tone: "bad", title: t.failed, note: why, unanswered: [] }); toast.error(why);
    }
    setBusy(null);
  };

  const restore = (x: Version) => {
    if (!ask(mayEdit)) return;
    const taken = new Set<string>();
    const next = unpackVersion(x.text, splitSentences).map((l) => {
      const same = rows.find((s) => s.text === l.text && !taken.has(s.id));
      if (same) taken.add(same.id);
      let d: SentenceDraft = { text: l.text, evidence_ids: l.evidence_ids, requirement_ids: l.requirement_ids };
      if (!l.cited && same) d = { text: l.text, evidence_ids: same.evidence_ids, requirement_ids: same.requirement_ids };
      else if (!l.cited) {
        const best = searchEvidence(l.text, items).hits.map((h) => ({ h, p: proofCheck({ text: l.text, evidence_ids: [h.chunk.id] }, ctx) })).sort((a, b) => RANK[a.p.proof] - RANK[b.p.proof])[0];
        const fit = best && best.p.proof !== "red" ? reqs.map((r) => ({ r, s: supportFor(r, best.h) })).sort((a, b) => b.s - a.s)[0] : undefined;
        d = { text: l.text, evidence_ids: best && best.p.proof !== "red" ? [best.h.chunk.id] : [], requirement_ids: fit && fit.s >= MIN_SUPPORT ? [fit.r.id] : [] };
      }
      return judge(d, l.ai, same?.id);
    });
    saveVersion(t.beforeRestore);
    commit(next, { action: "section.restore", target: section.title, detail: `Restored: ${x.label}` });
    setResult(null); toast.success(t.restored);
  };
  const cite = (c: EvidenceChunk) => {
    const need = new Set(contentStems(expandQuery(searchText)));
    const best = splitSentences(c.text).map((x) => ({ x, n: contentStems(x).filter((w) => need.has(w)).length })).sort((a, b) => b.n - a.n)[0]?.x ?? c.text;
    setEditing(null); setFresh({ text: best, evidence_ids: [c.id], requirement_ids: req ? [req.id] : [] }); setPane("draft");
  };
  const sendReview = () => {
    save("sections", { ...section, status: "in_review", approved_by: null, updated_at: new Date().toISOString() }, { action: "section.review", target: section.title, detail: `${rows.filter((s) => s.proof === "red").length} sentences need evidence` });
    toast.success(t.sent);
  };
  const changes = section.flagged ? db.requirement_changes.filter((c) => c.opportunity_id === bid.id && c.section_ids.includes(section.id)) : [];
  const icon = "inline-flex size-11 items-center justify-center rounded-md text-mute hover:bg-stamp-soft hover:text-ink disabled:opacity-30 lg:size-8";
  const paneClass = (p: typeof pane) => cn("min-w-0", pane !== p && "max-lg:hidden");
  const panes: { id: typeof pane; label: string; n: number }[] = [{ id: "req", label: t.paneReq, n: reqs.length }, { id: "draft", label: t.paneDraft, n: rows.length }, { id: "proof", label: t.paneProof, n: hits.length }];
  const strength = (r: Requirement): ReactNode => <Pill tone={r.strength === "must" ? "info" : "mute"} icon={false}>{t[r.strength]}</Pill>;

  return (
    <>
      <div role="group" aria-label={t.panes} className="flex border-b lg:hidden">{panes.map((p) => <button key={p.id} type="button" aria-pressed={pane === p.id} onClick={() => setPane(p.id)} className="-mb-px min-h-11 flex-1 border-b-2 border-transparent px-2 text-sm font-medium text-mute aria-pressed:border-stamp aria-pressed:text-ink">{p.label} <span className="tabular-nums">{p.n}</span></button>)}</div>
      <section aria-label={t.paneReq} className={cn(paneClass("req"), "lg:col-start-1 lg:row-start-2")}><h2 className="mb-2 text-lg">{t.paneReq}</h2>
        {reqs.length ? <ul className="grid gap-2">{reqs.map((r) => <li key={r.id}><button type="button" aria-pressed={req?.id === r.id} onClick={() => { setReqId(r.id); setQuery(""); }} className="w-full rounded-md border bg-card px-3 py-2 text-left text-sm hover:bg-stamp-soft aria-pressed:border-stamp"><span className="flex flex-wrap items-center gap-1 text-xs text-mute">{t.clause} {r.ref}, {t.page} {r.page} {strength(r)}<Pill tone={r.status === "answered" ? "ok" : r.status === "not_applicable" ? "mute" : "warn"}>{t[r.status]}</Pill></span><span className="prose-doc mt-1 block break-words text-sm leading-relaxed">{r.quote}</span></button></li>)}</ul> : <p className="text-sm text-mute">{t.noReqs}</p>}
      </section>
      <section aria-label={t.paneDraft} className={cn(paneClass("draft"), "lg:col-start-2 lg:row-span-2 lg:row-start-1")}>
        <Heading action={<Pill tone={STATUS_TONE[section.status]}>{t[section.status]}</Pill>}>{section.title}</Heading>
        <div className="mb-4"><Bar value={words} max={section.max_words} tone={over > 0 ? "bad" : "info"} label={section.title} /><p className="mt-1 text-xs tabular-nums text-mute">{words} {t.words}. {t.target} {section.target_words}, {t.limit} {section.max_words}.</p></div>
        {over > 0 && <Notice tone="bad" className="mb-4" title={`${t.over} ${over} ${t.words}`}>{t.overText}</Notice>}
        {section.flagged && <Notice tone="warn" className="mb-4" title={t.flagged}>{changes.map((c) => <div key={c.id} className="mb-2 break-words"><p className="font-medium">{t.clause} {c.ref}</p>{c.before && <p>{t.was}: {c.before}</p>}{c.after && <p>{t.now}: {c.after}</p>}</div>)}<GuardButton verdict={mayEdit} className="mt-1" onClick={() => { save("sections", { ...section, flagged: false }, { action: "section.checked", target: section.title, detail: "Draft checked against the addendum" }); toast.success(t.checkedToast); }}>{t.checked}</GuardButton></Notice>}
        <div className="mb-4 flex flex-wrap items-end gap-2">
          <GuardButton verdict={mayRun} variant={rows.length ? "outline" : "primary"} disabled={!!busy} onClick={() => void write()}>{rows.length ? t.rewriteAll : t.write}</GuardButton>
          {rows.length > 0 && <><GuardButton verdict={mayRun} disabled={!!busy} onClick={() => void rewrite("improve")}>{t.improve}</GuardButton><GuardButton verdict={mayRun} disabled={!!busy} onClick={() => void rewrite("shorten")}>{t.shorten}</GuardButton>
            <div className="flex items-end gap-1"><Select aria-label={t.translateTo} className="w-28" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>{LANGS.map((l) => <option key={l} value={l}>{t[l]}</option>)}</Select><GuardButton verdict={mayRun} disabled={!!busy || lang === section.lang} onClick={() => void rewrite("translate")}>{t.translate}</GuardButton></div></>}
        </div>
        {busy && <Working busy={busy} />}
        {result && !busy && <Notice tone={result.tone} className="mb-4" title={result.title}>{result.note && <p className="break-words">{result.note}</p>}{result.unanswered.length > 0 && <div className="mt-2"><p>{t.unansweredText}</p><ul className="my-1 list-disc pl-5">{result.unanswered.map((r) => <li key={r.id} className="break-words">{t.clause} {r.ref}: {r.title}</li>)}</ul><LinkButton href={`/app/library?bid=${bid.id}`} className="mt-1">{t.addEvidence}</LinkButton></div>}</Notice>}
        <div className={cn(busy && "pointer-events-none opacity-50")}>
          {rows.length ? <ol className="prose-doc divide-y border-y">{rows.map((s, i) => editing === s.id ? <li key={s.id}><SentenceEditor isNew={false} initial={s} reqs={reqs} ctx={ctx} onSave={(d) => saveSentence(d, s.id)} onCancel={() => setEditing(null)} /></li> : (
            <li key={s.id} className="flex flex-wrap items-start justify-between gap-x-2 py-2"><div className="min-w-0 flex-1 basis-56 break-words"><ProofLine sentence={s} requirements={v.requirements} chunks={chunks} />{s.ai_written && <Pill tone="mute" icon={false} className="font-sans">{t.ai}</Pill>}</div>
              {mayEdit.ok && <div className="ml-auto flex shrink-0 font-sans"><button type="button" className={icon} aria-label={`${t.edit} ${i + 1}`} onClick={() => { setFresh(null); setEditing(s.id); }}><Pencil aria-hidden className="size-4" /></button><button type="button" className={icon} aria-label={`${t.up} ${i + 1}`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp aria-hidden className="size-4" /></button><button type="button" className={icon} aria-label={`${t.down} ${i + 1}`} disabled={i === rows.length - 1} onClick={() => move(i, 1)}><ArrowDown aria-hidden className="size-4" /></button><button type="button" className={icon} aria-label={`${t.del} ${i + 1}`} onClick={() => drop(s)}><Trash2 aria-hidden className="size-4" /></button></div>}</li>))}</ol>
            : !fresh && !busy && <Empty title={t.emptyDraft}>{t.emptyDraftText}</Empty>}
          {fresh && <SentenceEditor key={`${fresh.text}|${fresh.evidence_ids.join()}`} isNew initial={fresh} reqs={reqs} ctx={ctx} onSave={(d) => saveSentence(d, null)} onCancel={() => setFresh(null)} />}
          <div className="mt-4 flex flex-wrap gap-2">{!fresh && <GuardButton verdict={mayEdit} onClick={() => { setEditing(null); setFresh({ text: "", evidence_ids: [], requirement_ids: req ? [req.id] : [] }); }}>{t.add}</GuardButton>}{rows.length > 0 && section.status === "draft" && <GuardButton verdict={mayEdit} variant="primary" onClick={sendReview}>{t.send}</GuardButton>}</div>
        </div>
        <div className="mt-8 grid gap-8"><Comments section={section} /><Versions section={section} rows={rows} onSaveVersion={() => { saveVersion(t.byHand); toast.success(t.versionSaved); }} onRestore={restore} /></div>
      </section>
      <section aria-label={t.paneProof} className={cn(paneClass("proof"), "lg:col-start-3 lg:row-span-2 lg:row-start-1")}><h2 className="mb-2 text-lg">{t.paneProof}</h2>
        <Field label={t.search} hint={t.searchHint}>{(id) => <Input id={id} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />}</Field>
        <h3 className="mb-2 mt-4 text-base">{t.best}{!query.trim() && req ? ` ${t.bestFor} ${req.ref}` : ""}</h3>
        {hits.length ? <ul className="grid gap-2">{hits.map((h) => <li key={h.chunk.id} className="rounded-md border bg-card p-3"><p className="break-words text-sm font-medium">{h.chunk.title}</p><p className="prose-doc my-1 break-words text-sm leading-relaxed">{h.chunk.text}</p><GuardButton verdict={mayEdit} variant="ghost" className="-ml-2 px-2" disabled={!!busy} onClick={() => cite(h.chunk)}>{t.cite}</GuardButton></li>)}</ul> : <p className="text-sm text-mute">{t.none}</p>}
        {blocked.length > 0 && <ul className="mt-3 grid gap-2">{blocked.map((b) => <li key={b.item.id} className="rounded-md border border-dashed p-3 text-sm"><Pill tone="bad">{t.cannot}</Pill><p className="mt-1 break-words font-medium">{b.item.title}</p><p className="text-xs text-mute">{b.why}</p><LinkButton variant="ghost" className="-ml-2 px-2" href={`/app/library?bid=${bid.id}&item=${b.item.id}`}>{t.openItem}</LinkButton></li>)}</ul>}
      </section>
    </>
  );
}

export function Studio() {
  const v = useBid();
  const t = useT(studio);
  const [picked, setPicked] = useState<string | null>(null);
  const onSection = useCallback((id: string) => setPicked(id), []);
  const section = v ? v.sections.find((s) => s.id === picked) ?? v.sections.find((s) => s.status !== "empty") ?? v.sections[0] : undefined;
  return (
    <>
      <DeepLink param="section" onValue={onSection} />
      <PageHead title={t.title} intro={t.intro} />
      {v && section ? <div className="grid gap-x-5 gap-y-4 lg:grid-cols-[12rem_minmax(0,1fr)_14rem] lg:grid-rows-[auto_1fr] xl:grid-cols-[15rem_minmax(0,1fr)_18rem]"><Outline v={v} active={section.id} onPick={setPicked} /><Desk key={section.id} v={v} section={section} /></div>
        : <Empty title={v ? t.noOutline : t.noBid} action={<LinkButton href="/app/intake" variant="primary">{t.addBid}</LinkButton>}>{t.noBidText}</Empty>}
    </>
  );
}
