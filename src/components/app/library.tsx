"use client";
/** Evidence library: the only source Promaan may cite. Every change re-checks the sentences that cite the item. */
import { Plus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHead } from "@/components/app-shell";
import { Button, Card, Empty, Field, GuardButton, Heading, Input, Modal, Notice, Pill, Select, Stat } from "@/components/ui";
import { syncStatus } from "@/lib/bid";
import { ApiFail, api } from "@/lib/client";
import type { ApproveResult } from "@/lib/contracts";
import { newId } from "@/lib/hash";
import { CLASSES, EVIDENCE_KINDS, type EvidenceItem, type Opportunity, type Requirement } from "@/lib/schema";
import { usePromaan, useT } from "@/lib/store";
import { DEMO_NOW, daysLeft, formatInZone, isExpired } from "@/lib/time";
import { MIN_SUPPORT, chunkItem, proofCheck, searchEvidence, supportFor, usable } from "@/lib/tools/proof";
import { squash } from "@/lib/tools/words";
import { library } from "@/i18n/library";
import { DeepLink } from "./library-deeplink";
import { LibraryForm, type Draft } from "./library-form";

const cites = (ids: string[], item: string) => ids.some((e) => e.startsWith(`${item}#`));

function Expiry({ item }: { item: EvidenceItem }) {
  const t = useT(library);
  const d = daysLeft(item.expires_on);
  if (d === null) return <Pill tone="mute">{t.noExpiry}</Pill>;
  if (isExpired(item.expires_on)) return <Pill tone="bad">{t.expired}, {Math.abs(d)} {t.daysAgo}</Pill>;
  return <Pill tone={d <= 60 ? "warn" : "ok"}>{d} {t.daysLeft}</Pill>;
}
function Facts({ item }: { item: EvidenceItem }) {
  const t = useT(library);
  const u = usable(item);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {!u.ok && <Pill tone="bad">{t.cannotCite}: {isExpired(item.expires_on) && item.approved ? t.whyExpired : t.whyApproval}</Pill>}
      <Expiry item={item} /><Pill tone={item.approved ? "ok" : "warn"}>{item.approved ? t.approved : t.notApproved}</Pill><Pill tone={item.class === "Restricted" ? "warn" : "info"}>{t[item.class]}</Pill>
    </div>
  );
}

export function Library() {
  const { db, org, session, save, remove, can, person, activeBid, lang } = usePromaan();
  const t = useT(library);
  const [q, setQ] = useState(""), [kind, setKind] = useState("all"), [state, setState] = useState("all"), [klass, setKlass] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<Draft | null>(null);
  const [gone, setGone] = useState<EvidenceItem | null>(null);
  const [busy, setBusy] = useState("");
  const [refused, setRefused] = useState("");
  const onItem = useCallback((id: string) => setOpenId(id), []);
  const items = db.evidence_items;
  const edit = can("library.edit");
  const opened = items.find((i) => i.id === openId) ?? null;
  const used = (id: string) => db.sentences.filter((s) => cites(s.evidence_ids, id)).length;

  const needle = squash(q).toLowerCase();
  const isSoon = (i: EvidenceItem) => { const d = daysLeft(i.expires_on); return d !== null && !isExpired(i.expires_on) && d <= 60; };
  const shown = items.filter((i) => (kind === "all" || i.kind === kind) && (klass === "all" || i.class === klass)
    && (state === "all" || (state === "yes" ? usable(i).ok : state === "no" ? !usable(i).ok : isSoon(i)))
    && (!needle || `${i.title} ${i.body} ${i.source}`.toLowerCase().includes(needle)));

  const gaps = useMemo(() => db.opportunities.filter((o) => o.outcome === "pending").flatMap((bid) => db.requirements
    .filter((r) => r.opportunity_id === bid.id && r.strength === "must" && (r.status === "open" || r.status === "in_progress") && !r.evidence_ids.some((id) => usable(items.find((i) => i.id === id)).ok))
    .flatMap((req): { bid: Opportunity; req: Requirement; match: EvidenceItem | null }[] => {
      const { hits, blocked } = searchEvidence(req.quote, items);
      if (hits.some((h) => supportFor(req, h) >= MIN_SUPPORT)) return [];
      const near = blocked.find((b) => supportFor(req, { chunk: { id: "", evidence_id: b.item.id, org_id: "", title: b.item.title, text: b.item.body, class: b.item.class }, item: b.item, score: 0 }) > 0.4);
      return [{ bid, req, match: near?.item ?? null }];
    })), [db.opportunities, db.requirements, items]);

  /** The proof check runs again on every sentence that cites the item, in every bid of this workspace. */
  const recheck = (next: EvidenceItem[], id: string) => {
    const chunks = next.flatMap(chunkItem);
    const hit = db.sentences.filter((s) => cites(s.evidence_ids, id));
    const changed = hit.flatMap((s) => {
      const bid = db.opportunities.find((o) => o.id === s.opportunity_id);
      if (!bid) return [];
      const r = proofCheck(s, { chunks, items: next, allow: [org.name, bid.issuer, bid.title] });
      return r.proof === s.proof && r.reason === s.reason ? [] : [{ ...s, proof: r.proof, reason: r.reason }];
    });
    if (!changed.length) return 0;
    save("sentences", changed, null);
    const now = new Map(changed.map((s) => [s.id, s]));
    const bids = new Set(changed.map((s) => s.opportunity_id));
    const reqs = db.requirements.filter((r) => bids.has(r.opportunity_id));
    const synced = syncStatus(reqs, db.sentences.filter((s) => bids.has(s.opportunity_id)).map((s) => now.get(s.id) ?? s)).filter((r, i) => r !== reqs[i]);
    if (synced.length) save("requirements", synced, null);
    return changed.length;
  };
  const tell = (message: string, n: number) => toast.success(n ? `${message} ${n} ${t.rechecked}.` : message);

  const store = (d: Draft) => {
    if (!edit.ok) return toast.error(edit.reason);
    const { id, ...fields } = d;
    const old = items.find((i) => i.id === id);
    const row: EvidenceItem = { ...fields, title: squash(d.title), body: d.body.trim(), source: d.source.trim() || (lang === "bn" ? "হাতে যোগ করা" : "Added by hand"), id: old?.id ?? newId("ev"), org_id: org.id, approved: false, approved_by: null, updated_at: DEMO_NOW };
    save("evidence_items", row, { action: old ? "library.edit" : "library.add", target: row.title, detail: `${row.kind}, ${row.class}, expires ${row.expires_on?.slice(0, 10) ?? "never"}, waits for approval` });
    const n = old ? recheck(items.map((i) => (i.id === row.id ? row : i)), row.id) : 0;
    setForm(null); setOpenId(row.id); setRefused("");
    tell(t.savedToast, n);
  };
  const approve = async (item: EvidenceItem) => {
    const v = can("library.approve", item.owner);
    if (!v.ok) return toast.error(v.reason);
    setBusy(item.id); setRefused("");
    try {
      const r = await api<ApproveResult>("/api/approve", { kind: "evidence", target_id: item.id, opportunity_id: db.opportunities.some((o) => o.id === activeBid) ? activeBid : db.opportunities[0]?.id ?? "", author_id: item.owner });
      const row = { ...item, approved: true, approved_by: session.profile_id, updated_at: r.at };
      save("evidence_items", row, { action: "library.approve", target: item.title, detail: "Approved for citing" });
      tell(usable(row).ok ? t.approvedToast : t.approvedStill, recheck(items.map((i) => (i.id === item.id ? row : i)), item.id));
    } catch (e) { const why = e instanceof ApiFail ? e.message : String(e); setRefused(why); toast.error(why); }
    setBusy("");
  };
  const drop = (item: EvidenceItem) => {
    if (!edit.ok) return toast.error(edit.reason);
    remove("evidence_items", item.id, { action: "library.delete", target: item.title, detail: `${used(item.id)} sentences cited it` });
    const n = recheck(items.filter((i) => i.id !== item.id), item.id);
    setGone(null); setOpenId(null);
    tell(`${t.deletedToast}.`, n);
  };
  const blank = (title = ""): Draft => ({ id: null, title, kind: "fact", body: "", owner: session.profile_id, expires_on: null, class: "Confidential", source: "" });
  const ok = items.filter((i) => usable(i).ok).length;
  const addButton = <GuardButton verdict={edit} variant="primary" onClick={() => setForm(blank())}><Plus aria-hidden className="size-4" />{t.add}</GuardButton>;

  return (
    <>
      <DeepLink param="item" onValue={onItem} />
      <PageHead title={t.title} intro={t.intro} bid={false} actions={items.length ? addButton : undefined} />
      {!items.length ? <Empty title={t.emptyTitle} action={addButton}>{t.emptyText}</Empty> : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4"><Stat label={t.items} value={items.length} /><Stat label={t.citable} value={ok} /><Stat label={t.blocked} value={items.length - ok} /><Stat label={t.expiring} value={items.filter(isSoon).length} /></div>
          <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
            <Field label={t.search}>{(id) => <Input id={id} type="search" value={q} placeholder={t.searchHint} onChange={(e) => setQ(e.target.value)} />}</Field>
            <Field label={t.kind}>{(id) => <Select id={id} value={kind} onChange={(e) => setKind(e.target.value)}><option value="all">{t.all}</option>{EVIDENCE_KINDS.map((k) => <option key={k} value={k}>{t[k]}</option>)}</Select>}</Field>
            <Field label={t.state}>{(id) => <Select id={id} value={state} onChange={(e) => setState(e.target.value)}><option value="all">{t.all}</option><option value="yes">{t.canCite}</option><option value="no">{t.cannotCite}</option><option value="soon">{t.soon}</option></Select>}</Field>
            <Field label={t.klass}>{(id) => <Select id={id} value={klass} onChange={(e) => setKlass(e.target.value)}><option value="all">{t.all}</option>{CLASSES.map((k) => <option key={k} value={k}>{t[k]}</option>)}</Select>}</Field>
          </div>
          {!shown.length && <Empty title={t.noHits} action={<Button onClick={() => { setQ(""); setKind("all"); setState("all"); setKlass("all"); }}>{t.clear}</Button>} />}
          <div className="grid gap-8">
            {EVIDENCE_KINDS.map((k) => { const rows = shown.filter((i) => i.kind === k); return rows.length ? (
              <section key={k} aria-labelledby={`lib-${k}`}><h2 id={`lib-${k}`} className="mb-3 flex items-baseline justify-between border-b-2 border-ink pb-1 text-lg">{t[k]}<span className="font-sans text-sm font-normal tabular-nums text-mute">{rows.length}</span></h2>
                <ul className="grid gap-3 md:grid-cols-2">{rows.map((i) => (
                  <li key={i.id} className="min-w-0"><Card className="flex h-full flex-col p-4 sm:p-4">
                    <h3 className="break-words text-lg leading-snug"><button type="button" className="min-h-11 text-left hover:underline" onClick={() => { setRefused(""); setOpenId(i.id); }}>{i.title}</button></h3>
                    <p className="prose-doc mb-3 line-clamp-3 break-words text-base">{i.body}</p>
                    <div className="mt-auto"><Facts item={i} /><p className="mt-2 break-words text-xs text-mute">{t.owner}: {person(i.owner)}. {t.source}: {i.source}</p></div>
                  </Card></li>))}</ul>
              </section>) : null; })}
          </div>
        </>
      )}
      <section className="mt-10" aria-labelledby="gaps"><Heading note={t.gapsNote}><span id="gaps">{t.gaps}</span></Heading>
        {gaps.length ? <ul className="divide-y rounded-md border bg-card">{gaps.map(({ bid, req, match }) => (
          <li key={req.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
            <div className="min-w-0 flex-1 basis-64"><p className="break-words text-sm font-medium">{req.title}</p><p className="text-xs text-mute">{bid.title}. {t.clause} {req.ref}</p>
              {match && <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs"><Pill tone="warn">{t.match}</Pill><button type="button" className="min-h-11 text-left text-stamp underline underline-offset-4" onClick={() => { setRefused(""); setOpenId(match.id); }}>{match.title}</button></p>}</div>
            <GuardButton verdict={edit} onClick={() => setForm(blank(req.title.replace(/…$/, "")))}>{t.add}</GuardButton>
          </li>))}</ul> : <Empty title={t.noGaps} />}
      </section>

      {opened && !form && !gone && (
        <Modal open onOpenChange={(v) => { if (!v) setOpenId(null); }} title={opened.title} description={`${t[opened.kind]}. ${t.source}: ${opened.source}`}>
          <Facts item={opened} />
          <p className="prose-doc my-4 whitespace-pre-line break-words">{opened.body}</p>
          <p className="text-xs text-mute">{t.owner}: {person(opened.owner)}. {opened.approved_by && `${t.approvedBy}: ${person(opened.approved_by)}. `}{opened.expires_on && `${t.fExpiry}: ${formatInZone(opened.expires_on, org.timezone, lang, false)}. `}{t.used}: {used(opened.id)} {t.sentences}.</p>
          {refused && <Notice tone="bad" className="mt-3">{refused}</Notice>}
          <div className="mt-4 flex flex-wrap gap-2">
            {!opened.approved && <GuardButton verdict={can("library.approve", opened.owner)} variant="primary" disabled={busy === opened.id} onClick={() => void approve(opened)}>{t.approve}</GuardButton>}
            <GuardButton verdict={edit} onClick={() => setForm({ id: opened.id, title: opened.title, kind: opened.kind, body: opened.body, owner: opened.owner, expires_on: opened.expires_on, class: opened.class, source: opened.source })}>{t.edit}</GuardButton>
            <GuardButton verdict={edit} variant="danger" onClick={() => setGone(opened)}>{t.del}</GuardButton>
          </div>
        </Modal>
      )}
      {form && <LibraryForm key={form.id ?? form.title} draft={form} onClose={() => setForm(null)} onSave={store} />}
      {gone && (
        <Modal open onOpenChange={(v) => { if (!v) setGone(null); }} title={t.delTitle} description={gone.title}>
          <p className="text-sm">{used(gone.id) ? `${used(gone.id)} ${t.delCited}` : t.delNone}</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2"><Button onClick={() => setGone(null)}>{t.cancel}</Button><Button variant="danger" onClick={() => drop(gone)}>{t.del}</Button></div>
        </Modal>
      )}
    </>
  );
}
