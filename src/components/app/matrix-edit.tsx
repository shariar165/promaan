"use client";
/** One requirement: owner, status, type, section and evidence. Opens from the table or from ?req= in the address. */
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Field, GuardButton, LinkButton, Modal, Notice, Pill, Select } from "@/components/ui";
import type { BidView } from "@/lib/bid";
import { REQ_STATUS, REQ_TYPES, type ReqStatus, type ReqType, type Requirement, type Section } from "@/lib/schema";
import { usePromaan, useT } from "@/lib/store";
import { searchEvidence, usable } from "@/lib/tools/proof";
import { fill } from "@/i18n/intake";
import { matrix } from "@/i18n/matrix";

/** A requirement and its section point at each other, so both sides move together. */
export function moveSections(sections: Section[], reqIds: string[], to: string | null): Section[] {
  const ids = new Set(reqIds);
  return sections.flatMap((s) => {
    const rest = s.requirement_ids.filter((x) => !ids.has(x)), next = s.id === to ? [...rest, ...reqIds] : rest;
    return next.length === s.requirement_ids.length && next.every((x) => s.requirement_ids.includes(x)) ? [] : [{ ...s, requirement_ids: next }];
  });
}
function EditForm({ req, view, onDone }: { req: Requirement; view: BidView; onDone: () => void }) {
  const { db, can, save, person, session } = usePromaan();
  const t = useT(matrix);
  const [d, setD] = useState({ owner: req.owner, status: req.status, type: req.type, section_id: req.section_id, evidence_ids: req.evidence_ids });
  const hits = useMemo(() => new Set(searchEvidence(req.quote, db.evidence_items).hits.map((h) => h.item.id)), [req.quote, db.evidence_items]);
  const items = db.evidence_items.filter((i) => usable(i).ok || req.evidence_ids.includes(i.id)).sort((a, b) => Number(hits.has(b.id)) - Number(hits.has(a.id)));
  const people = db.profiles;
  const submit = () => {
    const notes = [
      d.status !== req.status && `status ${req.status} to ${d.status}, decided by ${session.name}`, d.owner !== req.owner && `owner ${person(d.owner)}`, d.type !== req.type && `type ${req.type} to ${d.type}`,
      d.section_id !== req.section_id && "section moved", d.evidence_ids.join() !== req.evidence_ids.join() && `${d.evidence_ids.length} evidence links`,
    ].filter(Boolean);
    if (!notes.length) { toast.info(t.noChange); return; }
    save("requirements", { ...req, ...d, classified_by: d.type === req.type ? req.classified_by : "person" }, { action: "matrix.edit", target: `Clause ${req.ref}, ${view.bid.title}`, detail: notes.join("; ") });
    if (d.section_id !== req.section_id) save("sections", moveSections(view.sections, [req.id], d.section_id), null);
    toast.success(t.saved);
    onDone();
  };
  return (
    <div className="grid gap-4">
      <blockquote className="prose-doc break-words border-l-2 border-line-strong pl-3 text-base">{req.quote}<footer className="mt-1 font-sans text-xs text-mute">{t.page} {req.page}, {t.strengths[req.strength]}, {req.classified_by === "model" ? t.byModel : req.classified_by === "person" ? t.byPerson : t.byRules}</footer></blockquote>
      {req.ambiguity && <Notice tone="warn" title={t.ambiguity}>{req.ambiguity}</Notice>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t.owner}>{(id) => <Select id={id} value={d.owner} onChange={(e) => setD({ ...d, owner: e.target.value })}>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>}</Field>
        <Field label={t.status} hint={d.status === "answered" || d.status === "not_applicable" ? t.decision : undefined}>{(id) => <Select id={id} value={d.status} onChange={(e) => setD({ ...d, status: e.target.value as ReqStatus })}>{REQ_STATUS.map((s) => <option key={s} value={s}>{t.statuses[s]}</option>)}</Select>}</Field>
        <Field label={t.type}>{(id) => <Select id={id} value={d.type} onChange={(e) => setD({ ...d, type: e.target.value as ReqType })}>{REQ_TYPES.map((s) => <option key={s} value={s}>{t.types[s]}</option>)}</Select>}</Field>
        <Field label={t.section}>{(id) => <Select id={id} value={d.section_id ?? ""} onChange={(e) => setD({ ...d, section_id: e.target.value || null })}><option value="">{t.noSection}</option>{view.sections.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</Select>}</Field>
      </div>
      <fieldset className="min-w-0"><legend className="mb-1 text-sm font-medium">{t.evidence}</legend><p className="mb-2 text-xs text-mute">{t.evidenceHint}</p>
        <ul className="max-h-64 divide-y overflow-y-auto rounded-md border bg-card">{items.map((i) => { const u = usable(i); return (
          <li key={i.id}><label className="flex min-h-11 items-center gap-3 px-3 py-1 text-sm"><input type="checkbox" className="size-5 shrink-0 accent-[var(--stamp)]" checked={d.evidence_ids.includes(i.id)} onChange={(e) => setD({ ...d, evidence_ids: e.target.checked ? [...d.evidence_ids, i.id] : d.evidence_ids.filter((x) => x !== i.id) })} /><span className="min-w-0 flex-1 break-words">{i.title}</span>{!u.ok ? <Pill tone="bad">{t.blocked}</Pill> : hits.has(i.id) && <Pill tone="info">{t.suggested}</Pill>}</label></li>); })}</ul>
      </fieldset>
      <div className="flex flex-wrap gap-2"><GuardButton verdict={can("matrix.edit")} variant="primary" onClick={submit}>{t.save}</GuardButton>{req.section_id && <LinkButton href={`/app/studio?bid=${view.bid.id}&section=${req.section_id}`}>{t.openStudio}</LinkButton>}</div>
    </div>
  );
}
/** Sits inside Suspense: it reads the address. The table itself stays outside, in the server HTML. */
export function EditHost({ view, open, onClose, onTab }: { view: BidView; open: string | null; onClose: () => void; onTab: (tab: string) => void }) {
  const t = useT(matrix);
  const params = useSearchParams();
  const linked = params.get("req"), tab = params.get("tab");
  const [closed, setClosed] = useState<string | null>(null);
  const id = open ?? (linked !== closed ? linked : null);
  const req = view.requirements.find((r) => r.id === id);
  useEffect(() => { if (tab === "questions" || tab === "addendum") onTab(tab); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [tab]);
  const done = () => { setClosed(linked); onClose(); };
  return <Modal open={!!req} onOpenChange={(v) => { if (!v) done(); }} title={fill(t.editTitle, { ref: req?.ref ?? "" })}>{req && <EditForm key={req.id} req={req} view={view} onDone={done} />}</Modal>;
}
