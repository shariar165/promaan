"use client";
/** Comments and versions of one section. */
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button, Field, GuardButton, Heading, Modal, Pill, Textarea } from "@/components/ui";
import { diffWords, unpackVersion } from "@/lib/diff";
import { newId } from "@/lib/hash";
import type { Section, Sentence, Version } from "@/lib/schema";
import { usePromaan, useT } from "@/lib/store";
import { formatInZone } from "@/lib/time";
import { splitSentences } from "@/lib/tools/words";
import { studio } from "@/i18n/studio";

export function Comments({ section }: { section: Section }) {
  const { db, org, session, save, can, person, lang } = usePromaan();
  const t = useT(studio);
  const [text, setText] = useState("");
  const rows = db.comments.filter((c) => c.section_id === section.id).sort((a, b) => Number(a.resolved) - Number(b.resolved) || Date.parse(b.at) - Date.parse(a.at));
  const verdict = can("section.edit");
  const post = () => {
    if (!text.trim()) return;
    save("comments", { id: newId("cm"), section_id: section.id, opportunity_id: section.opportunity_id, by: session.profile_id, at: new Date().toISOString(), text: text.trim().slice(0, 1000), resolved: false }, { action: "section.comment", target: section.title, detail: text.trim().slice(0, 200) });
    setText(""); toast.success(t.posted);
  };
  return (
    <section aria-label={t.comments}><Heading as="h3">{t.comments}</Heading>
      {rows.length ? <ul className="divide-y rounded-md border bg-card">{rows.map((c) => (
        <li key={c.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3"><div className="min-w-0 flex-1 basis-56"><p className="break-words text-sm">{c.text}</p><p className="mt-0.5 text-xs text-mute">{person(c.by)}, {formatInZone(c.at, org.timezone, lang)}</p></div>
          {c.resolved ? <Pill tone="ok">{t.resolved}</Pill> : <GuardButton verdict={verdict} onClick={() => { save("comments", { ...c, resolved: true }, { action: "section.comment", target: section.title, detail: "Comment resolved" }); toast.success(t.resolved); }}>{t.resolve}</GuardButton>}</li>))}</ul> : <p className="text-sm text-mute">{t.noComments}</p>}
      <form className="mt-3 grid gap-2" onSubmit={(e) => { e.preventDefault(); if (verdict.ok) post(); else toast.error(verdict.reason); }}>
        <Field label={t.comment}>{(id) => <Textarea id={id} rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
        <div><Button type="submit" disabled={!text.trim()}>{t.post}</Button></div>
      </form>
    </section>
  );
}
export function Versions({ section, rows, onSaveVersion, onRestore }: { section: Section; rows: Sentence[]; onSaveVersion: () => void; onRestore: (v: Version) => void }) {
  const { db, org, can, person, lang } = usePromaan();
  const t = useT(studio);
  const [open, setOpen] = useState<Version | null>(null);
  const list = db.versions.filter((x) => x.section_id === section.id).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const verdict = can("section.edit");
  const present = rows.map((s) => s.text).join(" ");
  const diff = useMemo(() => (open ? diffWords(unpackVersion(open.text, splitSentences).map((l) => l.text).join(" "), present) : []), [open, present]);
  return (
    <section aria-label={t.versions}><Heading as="h3" action={rows.length ? <GuardButton verdict={verdict} onClick={onSaveVersion}>{t.saveVersion}</GuardButton> : undefined}>{t.versions}</Heading>
      {list.length ? <ul className="divide-y rounded-md border bg-card">{list.map((x) => (
        <li key={x.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2"><div className="min-w-0"><p className="break-words text-sm font-medium">{x.label}</p><p className="text-xs text-mute">{person(x.by)}, {formatInZone(x.at, org.timezone, lang)}</p></div><Button onClick={() => setOpen(x)}>{t.compare}</Button></li>))}</ul> : <p className="text-sm text-mute">{t.noVersions}</p>}
      {open && (
        <Modal open onOpenChange={(v) => { if (!v) setOpen(null); }} title={open.label} description={`${t.compareTitle}. ${t.legend}`} wide>
          {diff.every((d) => d.kind === "same") ? <p className="text-sm">{t.same}</p> : <p className="prose-doc break-words">{diff.map((d, i) => d.kind === "same" ? <span key={i}>{d.text} </span> : d.kind === "del" ? <span key={i}><del className="bg-sunk text-mute">{d.text}</del> </span> : <span key={i}><ins className="bg-stamp-soft underline underline-offset-4">{d.text}</ins> </span>)}</p>}
          <div className="mt-5 flex flex-wrap justify-end gap-2"><Button onClick={() => setOpen(null)}>{t.cancel}</Button><GuardButton verdict={verdict} variant="primary" onClick={() => { onRestore(open); setOpen(null); }}>{t.restore}</GuardButton></div>
        </Modal>
      )}
    </section>
  );
}
