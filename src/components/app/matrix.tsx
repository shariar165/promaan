"use client";
/** Compliance matrix: every requirement with its exact quote, owner, status, evidence and section. */
import { Download, Pencil } from "lucide-react";
import { Suspense, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHead } from "@/components/app-shell";
import { Button, Card, Empty, Field, GuardButton, Input, LinkButton, Pill, Select, Table, Tabs, Toggle, type Tone } from "@/components/ui";
import type { BidView } from "@/lib/bid";
import { download } from "@/lib/download";
import { matrixCsv } from "@/lib/matrix-csv";
import { REQ_STATUS, REQ_TYPES, STRENGTHS, type ReqStatus, type Requirement } from "@/lib/schema";
import { useBid, usePromaan, useT } from "@/lib/store";
import { fill } from "@/i18n/intake";
import { matrix } from "@/i18n/matrix";
import { AddendumTab } from "./matrix-addendum";
import { EditHost, moveSections } from "./matrix-edit";
import { QuestionsTab } from "./matrix-questions";

const STATUS_TONE: Record<ReqStatus, Tone> = { open: "bad", in_progress: "warn", answered: "ok", not_applicable: "mute" };
const NO_FILTER = { type: "", strength: "", status: "", owner: "", text: "", open: false };
const check = "size-5 shrink-0 accent-[var(--stamp)]";

function Requirements({ view, onEdit }: { view: BidView; onEdit: (id: string) => void }) {
  const { db, can, save, person } = usePromaan();
  const t = useT(matrix);
  const [f, setF] = useState(NO_FILTER);
  const [picked, setPicked] = useState<string[]>([]);
  const [bulk, setBulk] = useState({ owner: "", status: "", section: "" });
  const titles = useMemo(() => new Map(db.evidence_items.map((e) => [e.id, e.title])), [db.evidence_items]);
  const sections = useMemo(() => new Map(view.sections.map((s) => [s.id, s.title])), [view.sections]);
  const needle = f.text.trim().toLowerCase();
  const rows = view.requirements.filter((r) => (!f.type || r.type === f.type) && (!f.strength || r.strength === f.strength) && (!f.status || r.status === f.status) && (!f.owner || r.owner === f.owner)
    && (!f.open || (r.strength === "must" && (r.status === "open" || r.status === "in_progress"))) && (!needle || `${r.ref} ${r.quote} ${r.title}`.toLowerCase().includes(needle)));
  const chosen = rows.filter((r) => picked.includes(r.id));
  const toggle = (id: string, on: boolean) => setPicked(on ? [...picked, id] : picked.filter((x) => x !== id));
  const box = (r: Requirement) => <label className="inline-flex size-11 items-center justify-center"><input type="checkbox" className={check} checked={picked.includes(r.id)} onChange={(e) => toggle(r.id, e.target.checked)} aria-label={`${t.select} ${r.ref}`} /></label>;
  const proof = (r: Requirement) => (r.evidence_ids.length ? r.evidence_ids.map((id) => titles.get(id) ?? id).join("; ") : t.noEvidence);
  const place = (r: Requirement) => (r.section_id && sections.get(r.section_id)) || t.noSection;
  const applyBulk = () => {
    if (!bulk.owner && !bulk.status && !bulk.section) { toast.error(t.pick); return; }
    const changed = chosen.map((r) => ({ ...r, owner: bulk.owner || r.owner, status: (bulk.status || r.status) as ReqStatus, section_id: bulk.section || r.section_id }));
    const detail = [bulk.owner && `owner ${person(bulk.owner)}`, bulk.status && `status ${bulk.status}`, bulk.section && `section ${sections.get(bulk.section)}`].filter(Boolean).join("; ");
    save("requirements", changed, { action: "matrix.bulk", target: view.bid.title, detail: `${changed.length} requirements (${changed.map((r) => r.ref).join(", ").slice(0, 200)}): ${detail}` });
    if (bulk.section) save("sections", moveSections(view.sections, changed.map((r) => r.id), bulk.section), null);
    toast.success(fill(t.applied, { n: changed.length }));
    setPicked([]); setBulk({ owner: "", status: "", section: "" });
  };
  const all = <option value="">{t.all}</option>, keep = <option value="">{t.keep}</option>;
  const owners = db.profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>), statuses = REQ_STATUS.map((s) => <option key={s} value={s}>{t.statuses[s]}</option>);
  return (
    <>
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Field label={t.search} className="col-span-2 lg:col-span-1">{(id) => <Input id={id} type="search" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} />}</Field>
        <Field label={t.type}>{(id) => <Select id={id} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{all}{REQ_TYPES.map((x) => <option key={x} value={x}>{t.types[x]}</option>)}</Select>}</Field>
        <Field label={t.strength}>{(id) => <Select id={id} value={f.strength} onChange={(e) => setF({ ...f, strength: e.target.value })}>{all}{STRENGTHS.map((x) => <option key={x} value={x}>{t.strengths[x]}</option>)}</Select>}</Field>
        <Field label={t.status}>{(id) => <Select id={id} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{all}{statuses}</Select>}</Field>
        <Field label={t.owner}>{(id) => <Select id={id} value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })}>{all}{owners}</Select>}</Field>
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <Toggle label={t.onlyOpen} checked={f.open} onChange={(open) => setF({ ...f, open })} />
        <div className="flex flex-wrap items-center gap-x-4"><p className="text-sm tabular-nums text-mute" aria-live="polite">{fill(t.shown, { n: rows.length, total: view.requirements.length })}</p>
          <label className="inline-flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className={check} checked={rows.length > 0 && chosen.length === rows.length} onChange={(e) => setPicked(e.target.checked ? rows.map((r) => r.id) : [])} />{t.selectAll}</label></div>
      </div>
      {chosen.length > 0 && (
        <Card className="mb-4 border-stamp"><p className="mb-2 font-medium tabular-nums">{fill(t.selected, { n: chosen.length })}</p>
          <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t.owner}>{(id) => <Select id={id} value={bulk.owner} onChange={(e) => setBulk({ ...bulk, owner: e.target.value })}>{keep}{owners}</Select>}</Field>
            <Field label={t.status}>{(id) => <Select id={id} value={bulk.status} onChange={(e) => setBulk({ ...bulk, status: e.target.value })}>{keep}{statuses}</Select>}</Field>
            <Field label={t.section}>{(id) => <Select id={id} value={bulk.section} onChange={(e) => setBulk({ ...bulk, section: e.target.value })}>{keep}{view.sections.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</Select>}</Field>
            <GuardButton verdict={can("matrix.edit")} variant="primary" onClick={applyBulk}>{fill(t.apply, { n: chosen.length })}</GuardButton>
          </div>
          {(bulk.status === "answered" || bulk.status === "not_applicable") && <p className="mt-2 text-xs text-mute">{t.decision}</p>}
        </Card>
      )}
      {!rows.length ? <Empty title={t.nothing} action={<Button onClick={() => setF(NO_FILTER)}>{t.clear}</Button>} /> : (
        <>
          <Table caption={t.title} className="hidden md:block" head={["", t.ref, t.quote, t.page, t.type, t.strength, t.owner, t.status, t.evidence, t.section, ""]}>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="!p-0">{box(r)}</td><td className="font-medium tabular-nums">{r.ref}</td><td className="prose-doc min-w-72 text-[0.95rem] !leading-relaxed">{r.quote}{r.ambiguity && <span className="mt-1 block font-sans text-xs"><Pill tone="warn">{t.ambiguity}</Pill></span>}</td>
                <td className="tabular-nums">{r.page}</td><td>{t.types[r.type]}</td><td>{t.strengths[r.strength]}</td><td>{person(r.owner)}</td><td><Pill tone={STATUS_TONE[r.status]} className="whitespace-nowrap">{t.statuses[r.status]}</Pill></td>
                <td className="min-w-36 text-xs">{proof(r)}</td><td className="min-w-32 text-xs">{place(r)}</td>
                <td className="!p-0"><button type="button" onClick={() => onEdit(r.id)} aria-label={`${t.edit} ${r.ref}`} className="inline-flex size-11 items-center justify-center rounded-md text-stamp hover:bg-stamp-soft"><Pencil aria-hidden className="size-4" /></button></td>
              </tr>))}
          </Table>
          <ul className="grid gap-3 md:hidden">{rows.map((r) => (
            <li key={r.id}><Card className="p-3 sm:p-3">
              <div className="flex items-center gap-1">{box(r)}<span className="font-medium tabular-nums">{r.ref}</span><Pill tone={STATUS_TONE[r.status]} className="ml-auto">{t.statuses[r.status]}</Pill><Button variant="ghost" className="px-3" onClick={() => onEdit(r.id)}>{t.edit}</Button></div>
              <p className="prose-doc mt-1 break-words text-base leading-relaxed">{r.quote}</p>
              <p className="mt-2 text-xs text-mute">{t.page} {r.page}, {t.types[r.type]}, {t.strengths[r.strength]}, {person(r.owner)}</p>
              <p className="mt-1 break-words text-xs text-mute">{t.evidence}: {proof(r)}</p><p className="mt-1 break-words text-xs text-mute">{t.section}: {place(r)}</p>
            </Card></li>))}</ul>
        </>
      )}
    </>
  );
}
export function Matrix() {
  const { db, can, log, person } = usePromaan();
  const t = useT(matrix);
  const view = useBid();
  const [tab, setTab] = useState("requirements");
  const [open, setOpen] = useState<string | null>(null);
  if (!view) return <><PageHead title={t.title} intro={t.intro} /><Empty title={t.noBid} action={<LinkButton href="/app/intake" variant="primary">{t.toIntake}</LinkButton>}>{t.noBidText}</Empty></>;
  const exportCsv = () => {
    download(`matrix-${view.bid.id}.csv`, matrixCsv(view, person, (id) => db.evidence_items.find((e) => e.id === id)?.title ?? id), "text/csv;charset=utf-8");
    log("export.run", view.bid.title, `Compliance matrix as CSV, ${view.requirements.length} rows`);
    toast.success(t.csvDone);
  };
  return (
    <>
      <PageHead title={t.title} intro={t.intro} actions={<GuardButton verdict={can("export.run")} onClick={exportCsv}><Download aria-hidden className="size-4" />{t.csv}</GuardButton>} />
      <Tabs label={t.tabs} value={tab} onChange={setTab} tabs={[
        { value: "requirements", label: t.tabReqs, content: <Requirements key={view.bid.id} view={view} onEdit={setOpen} /> },
        { value: "questions", label: t.tabQuestions, content: <QuestionsTab key={view.bid.id} view={view} /> },
        { value: "addendum", label: t.tabAddendum, content: <AddendumTab key={view.bid.id} view={view} /> },
      ]} />
      <Suspense><EditHost view={view} open={open} onClose={() => setOpen(null)} onTab={setTab} /></Suspense>
    </>
  );
}
