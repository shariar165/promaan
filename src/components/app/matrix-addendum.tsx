"use client";
/** Addendum Watcher in code: compares, shows before and after, then updates the matrix only when a person applies it. */
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Card, Empty, Field, GuardButton, Heading, LinkButton, Notice, Pill, Textarea } from "@/components/ui";
import type { BidView } from "@/lib/bid";
import { newId, sha256 } from "@/lib/hash";
import { putPages } from "@/lib/idb";
import { readText } from "@/lib/read-file";
import type { Addendum, Page, Requirement, Section } from "@/lib/schema";
import { usePromaan, useT } from "@/lib/store";
import { DEMO_NOW, formatInZone, zoneCity } from "@/lib/time";
import { diffRequirements, extractDocument, removedRefs, shortTitle, type ExtractedReq, type ReqDiff } from "@/lib/tools/extract";
import { contentStems, expandQuery, squash } from "@/lib/tools/words";
import { fill } from "@/i18n/intake";
import { matrix } from "@/i18n/matrix";

type Change = ReqDiff & { section_id: string | null; found: ExtractedReq | null };
/** A new clause goes to the section whose title and clauses share most words with it; formal clauses go to the last one. */
export function closestSection(r: Pick<ExtractedReq, "quote" | "type">, sections: Section[], reqs: Requirement[]): string | null {
  const last = sections.at(-1)?.id ?? null;
  if (r.type !== "scored" && r.type !== "mandatory") return last;
  const words = contentStems(expandQuery(r.quote));
  const share = (text: string) => { const set = new Set(contentStems(expandQuery(text))); return words.filter((w) => set.has(w)).length; };
  let best = last, top = 0;
  for (const s of sections) { const score = 2 * share(s.title) + Math.max(0, ...reqs.filter((q) => q.section_id === s.id).map((q) => share(q.quote))); if (score > top) { top = score; best = s.id; } }
  return best;
}
export function compareAddendum(pages: Pick<Page, "number" | "text">[], view: BidView): { changes: Change[]; deadline: string | null; quote: string; page: number } {
  const x = extractDocument(pages.map(({ number, text }) => ({ number, text })), { timezone: view.bid.timezone });
  const diffs = diffRequirements(view.requirements.map(({ id, ref, quote }) => ({ id, ref, quote })), x.requirements, removedRefs(pages.map((p) => p.text).join("\n")));
  const changes = diffs.map((d) => {
    const found = d.kind === "removed" ? null : x.requirements.find((r) => r.quote === d.after) ?? null;
    const section_id = d.before_id ? view.requirements.find((r) => r.id === d.before_id)?.section_id ?? null : found && closestSection(found, view.sections, view.requirements);
    return { ...d, found, section_id };
  });
  return { changes, deadline: x.deadline?.at ?? null, quote: x.deadline?.quote ?? "", page: x.deadline?.page ?? 1 };
}
const TONE = { new: "info", changed: "warn", removed: "mute" } as const;
function AddendumCard({ add, view }: { add: Addendum; view: BidView }) {
  const { db, can, save, session, lang } = usePromaan();
  const t = useT(matrix);
  const { bid, sections } = view;
  const pages = useMemo(() => db.pages.filter((p) => p.document_id === add.document_id), [db.pages, add.document_id]);
  const cmp = useMemo(() => (add.applied ? null : compareAddendum(pages, view)), [add.applied, pages, view]);
  const deadline = add.new_deadline ?? cmp?.deadline ?? null;
  const rows = cmp ? cmp.changes.map((c, i) => ({ id: `${c.kind}-${c.ref}-${i}`, kind: c.kind, ref: c.ref, before: c.before, after: c.after, section_ids: c.section_id ? [c.section_id] : [] })) : db.requirement_changes.filter((c) => c.addendum_id === add.id);
  const count = (k: ReqDiff["kind"]) => rows.filter((r) => r.kind === k).length;
  const apply = () => {
    if (!cmp) return;
    const fresh: Requirement[] = [], edited: Requirement[] = [];
    for (const c of cmp.changes) {
      const old = view.requirements.find((r) => r.id === c.before_id);
      if (c.kind === "removed" && old) edited.push({ ...old, status: "not_applicable" });
      else if (c.kind === "changed" && old) edited.push({ ...old, quote: c.after, title: shortTitle(c.after), page: c.found?.page ?? old.page, document_id: add.document_id, ambiguity: c.found?.ambiguity ?? null, status: "open" });
      else if (c.kind === "new" && c.found) fresh.push({ id: newId("req"), opportunity_id: bid.id, document_id: add.document_id, ref: c.found.ref, title: c.found.title, quote: c.found.quote, page: c.found.page, type: c.found.type, strength: c.found.strength, owner: session.profile_id, status: "open", section_id: c.section_id, evidence_ids: [], ambiguity: c.found.ambiguity, classified_by: "rules" });
    }
    const touched = new Set(cmp.changes.map((c) => c.section_id));
    save("requirement_changes", rows.map((r) => ({ ...r, id: newId("chg"), addendum_id: add.id, opportunity_id: bid.id })), null);
    save("requirements", [...edited, ...fresh], null);
    save("sections", sections.filter((s) => touched.has(s.id)).map((s) => ({ ...s, requirement_ids: [...s.requirement_ids, ...fresh.filter((r) => r.section_id === s.id).map((r) => r.id)], flagged: s.flagged || s.status !== "empty" })), null);
    if (deadline) {
      save("opportunities", { ...bid, deadline, deadline_confirmed: false }, null);
      save("key_dates", view.key_dates.filter((d) => d.kind === "deadline").map((d) => ({ ...d, at: deadline, quote: cmp.quote || d.quote, page: cmp.page })), null);
    }
    save("addenda", { ...add, applied: true, new_deadline: deadline }, { action: "addendum.apply", target: `${add.title}, ${bid.title}`, detail: `${count("new")} new, ${count("changed")} changed, ${count("removed")} removed${deadline ? `. New deadline ${formatInZone(deadline, bid.timezone)}` : ""}` });
    toast.success(t.appliedAdd);
  };
  return (
    <Card>
      <Heading note={`${t.issued} ${formatInZone(add.issued_on, bid.timezone, lang, false)}. ${fill(t.counts, { n: count("new"), c: count("changed"), r: count("removed") })}`} action={<Pill tone={add.applied ? "ok" : "warn"}>{add.applied ? t.appliedPill : t.openPill}</Pill>}>{add.title}</Heading>
      {deadline && <Notice tone={bid.deadline_confirmed && add.applied ? "info" : "warn"} title={`${t.newDeadline}: ${formatInZone(deadline, bid.timezone, lang)} (${zoneCity(bid.timezone)})`} className="mb-4">{!(bid.deadline_confirmed && add.applied) && <p>{t.deadlineAgain}</p>}{add.applied && !bid.deadline_confirmed && <LinkButton className="mt-2" href={`/app/intake?bid=${bid.id}`}>{t.confirmLink}</LinkButton>}</Notice>}
      {rows.length ? <ul className="divide-y border-y">{rows.map((r) => (
        <li key={r.id} className="py-3">
          <div className="flex flex-wrap items-center gap-2"><Pill tone={TONE[r.kind]}>{t[r.kind]}</Pill><span className="font-medium">{r.ref}</span></div>
          <div className="mt-2 grid gap-3 md:grid-cols-2">
            {r.before && <div className="min-w-0"><p className="text-xs text-mute">{t.before}</p><p className="prose-doc break-words text-base leading-relaxed text-mute"><del className="decoration-1">{r.before}</del></p></div>}
            {r.after && <div className="min-w-0"><p className="text-xs text-mute">{t.after}</p><p className="prose-doc break-words text-base leading-relaxed"><ins className="no-underline">{r.after}</ins></p></div>}
          </div>
          {r.section_ids.map((id) => { const s = sections.find((x) => x.id === id); return s && <p key={id} className="mt-2 text-xs text-mute">{t.affects}: {s.title}{!add.applied && ` (${s.status === "empty" ? t.noDraft : t.hasDraft})`}</p>; })}
        </li>))}</ul> : <p className="text-sm text-mute">{t.noDiff}</p>}
      {!add.applied && <><p className="my-3 text-sm text-mute">{t.applyNote}</p><GuardButton verdict={can("matrix.edit")} variant="primary" onClick={apply}>{t.applyAdd}</GuardButton></>}
    </Card>
  );
}
export function AddendumTab({ view }: { view: BidView }) {
  const { db, can, save } = usePromaan();
  const t = useT(matrix);
  const [text, setText] = useState("");
  const { bid } = view;
  const list = db.addenda.filter((a) => a.opportunity_id === bid.id);
  const add = () => {
    let read;
    try { read = readText(text); } catch { toast.error(t.addShort); return; }
    const hash = sha256(squash(text));
    if (view.documents.some((d) => d.kind === "addendum" && d.hash === hash) || list.some((a) => squash(db.pages.filter((p) => p.document_id === a.document_id).map((p) => p.text).join("\n")) === squash(text))) { toast.error(t.addDup); return; }
    const document_id = newId("doc"), x = extractDocument(read, { timezone: bid.timezone });
    const title = (text.match(/Addendum(?:\s+No\.?)?\s*\d+/i)?.[0] ?? `Addendum No. ${list.length + 1}`).slice(0, 200);
    const pages: Page[] = read.map((p) => ({ id: `${document_id}-p${p.number}`, document_id, number: p.number, text: p.text }));
    save("documents", { id: document_id, opportunity_id: bid.id, name: title, kind: "addendum", page_count: pages.length, chars: text.length, hash, language: x.language, flags: x.flags.map((f) => `${f.kind}: ${f.quote}`.slice(0, 390)), uploaded_at: DEMO_NOW }, null);
    save("pages", pages, null);
    void putPages(pages).catch(() => {});
    save("addenda", { id: newId("add"), opportunity_id: bid.id, document_id, title, issued_on: DEMO_NOW, new_deadline: x.deadline?.at ?? null, applied: false }, { action: "addendum.add", target: `${title}, ${bid.title}`, detail: `${pages.length} pages, ${x.requirements.length} clauses read` });
    setText("");
    toast.success(t.compared);
  };
  return (
    <div className="grid gap-4">
      <p className="max-w-2xl text-sm text-mute">{t.addNote}</p>
      {list.length ? list.map((a) => <AddendumCard key={a.id} add={a} view={view} />) : <Empty title={t.noAdd} />}
      <Card><Field label={t.addPaste} hint={t.addHint}>{(id) => <Textarea id={id} rows={6} value={text} onChange={(e) => setText(e.target.value)} />}</Field><GuardButton verdict={can("bid.intake")} className="mt-3" disabled={!text.trim()} onClick={add}>{t.compare}</GuardButton></Card>
    </div>
  );
}
