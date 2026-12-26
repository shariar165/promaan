"use client";
/** Add or edit one evidence item. Private data is found before saving and can only be saved redacted. */
import { useState } from "react";
import { Button, Field, Input, Modal, Notice, Select, Textarea } from "@/components/ui";
import { CLASSES, EVIDENCE_KINDS, type DataClass, type EvidenceItem, type EvidenceKind } from "@/lib/schema";
import { usePromaan, useT } from "@/lib/store";
import { redact } from "@/lib/tools/guardian";
import { library } from "@/i18n/library";

export type Draft = Pick<EvidenceItem, "title" | "kind" | "body" | "owner" | "expires_on" | "class" | "source"> & { id: string | null };
const PASSWORD = /\b(password|passcode|pin code)\b\s*(?:is|:|=)?\s*\S+/gi;
function clean(text: string) {
  const r = redact(text);
  let n = 0;
  const out = r.text.replace(PASSWORD, () => { n++; return "[redacted password]"; });
  return { text: out, found: [...r.found.map((f) => f.kind), ...(n ? ["password"] : [])] };
}
export function LibraryForm({ draft, onClose, onSave }: { draft: Draft; onClose: () => void; onSave: (d: Draft) => void }) {
  const { db } = usePromaan();
  const t = useT(library);
  const [d, setD] = useState(draft);
  const [error, setError] = useState("");
  const [warned, setWarned] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => { setD({ ...d, [k]: v }); setError(""); setWarned(false); };
  const parts = { title: clean(d.title), body: clean(d.body), source: clean(d.source) };
  const found = [...new Set([...parts.title.found, ...parts.body.found, ...parts.source.found])];
  const submit = (redacted: boolean) => {
    if (!d.title.trim()) return setError(t.needTitle);
    if (d.body.trim().length < 12) return setError(t.needText);
    if (found.length && !redacted) return setWarned(true);
    onSave(redacted ? { ...d, title: parts.title.text, body: parts.body.text, source: parts.source.text } : d);
  };
  return (
    <Modal open onOpenChange={(v) => { if (!v) onClose(); }} title={d.id ? t.editTitle : t.addTitle} description={t.formNote}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); submit(false); }}>
        <Field label={t.fTitle}>{(id) => <Input id={id} value={d.title} maxLength={200} onChange={(e) => set("title", e.target.value)} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t.kind}>{(id) => <Select id={id} value={d.kind} onChange={(e) => set("kind", e.target.value as EvidenceKind)}>{EVIDENCE_KINDS.map((k) => <option key={k} value={k}>{t[k]}</option>)}</Select>}</Field>
          <Field label={t.klass} hint={d.class === "Restricted" ? t.restrictedNote : undefined}>{(id) => <Select id={id} value={d.class} onChange={(e) => set("class", e.target.value as DataClass)}>{CLASSES.map((k) => <option key={k} value={k}>{t[k]}</option>)}</Select>}</Field>
        </div>
        <Field label={t.fText} hint={t.fTextHint}>{(id) => <Textarea id={id} rows={6} maxLength={6000} value={d.body} onChange={(e) => set("body", e.target.value)} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t.owner}>{(id) => <Select id={id} value={d.owner} onChange={(e) => set("owner", e.target.value)}>{db.profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>}</Field>
          <Field label={t.fExpiry} hint={t.fExpiryHint}>{(id) => <Input id={id} type="date" value={d.expires_on?.slice(0, 10) ?? ""} onChange={(e) => set("expires_on", e.target.value ? `${e.target.value}T17:59:00.000Z` : null)} />}</Field>
        </div>
        <Field label={t.fSource} hint={t.fSourceHint}>{(id) => <Input id={id} value={d.source} maxLength={200} onChange={(e) => set("source", e.target.value)} />}</Field>
        {error && <Notice tone="bad">{error}</Notice>}
        {warned && found.length > 0 && <Notice tone="warn" title={t.piiTitle}><p>{t.piiText} {found.join(", ")}.</p><Button className="mt-2" onClick={() => submit(true)}>{t.redact}</Button></Notice>}
        <div className="flex flex-wrap justify-end gap-2"><Button onClick={onClose}>{t.cancel}</Button><Button type="submit" variant="primary">{t.save}</Button></div>
      </form>
    </Modal>
  );
}
