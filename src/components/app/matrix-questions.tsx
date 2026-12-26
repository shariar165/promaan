"use client";
/** Contradictions and unclear words become questions to the issuer, in the language of the document. */
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button, Card, Empty, Field, GuardButton, Heading, Notice, Textarea } from "@/components/ui";
import type { BidView } from "@/lib/bid";
import { download } from "@/lib/download";
import type { Page } from "@/lib/schema";
import { usePromaan, useT } from "@/lib/store";
import { formatInZone, nowMs, zoneCity } from "@/lib/time";
import { extractDocument, type Conflict } from "@/lib/tools/extract";
import { fill } from "@/i18n/intake";
import { matrix, questionText } from "@/i18n/matrix";

export function buildQuestions(view: BidView, pages: Page[]): string[] {
  const q = questionText[view.bid.language === "bn" ? "bn" : "en"];
  const cite = (c: Conflict) => c.sources.slice(0, 4).map((s) => fill(q.quote, s)).join(q.and);
  const found = pages.length ? extractDocument(pages, { timezone: view.bid.timezone }).conflicts : [];
  const fromConflicts = found.map((c) => {
    if (c.topic === "Page limit") return fill(q.pageLimit, { quotes: cite(c) });
    if (c.topic === "Deadline") return c.sources.length === 0 ? q.noDeadline : fill(c.sources.length > 1 ? q.deadlines : q.past, { quotes: cite(c) });
    if (c.topic === "Time zone") return fill(q.zone, { quotes: cite(c) });
    if (c.topic === "Criteria weights") return fill(q.weights, { detail: c.detail });
    return fill(q.dateFormat, { quotes: cite(c) });
  });
  const unclear = view.requirements.filter((r) => r.ambiguity && r.status !== "not_applicable").map((r) => {
    const word = r.ambiguity!.match(/“([^”]+)”/)?.[1];
    return fill(word ? q.vague : q.unclear, { ref: r.ref, page: r.page, quote: r.quote, word: word ?? "" });
  });
  return [...fromConflicts, ...unclear];
}
export function QuestionsTab({ view }: { view: BidView }) {
  const { db, can, log, lang } = usePromaan();
  const t = useT(matrix);
  const { bid } = view;
  const source = view.documents.find((d) => d.kind === "source")?.id;
  const questions = useMemo(() => buildQuestions(view, db.pages.filter((p) => p.document_id === source)), [view, db.pages, source]);
  const suggested = `${fill(questionText[bid.language === "bn" ? "bn" : "en"].hello, { title: bid.title })}\n\n${questions.map((q, i) => `${i + 1}. ${q}`).join("\n\n")}`;
  const [own, setOwn] = useState<string | null>(null);
  const text = own ?? suggested;
  const cutoff = view.key_dates.find((d) => d.kind === "questions");
  const when = cutoff ? `${formatInZone(cutoff.at, cutoff.timezone, lang)} (${zoneCity(cutoff.timezone)})` : "";
  if (!questions.length) return <Empty title={t.qNone} />;
  const copy = async () => { try { await navigator.clipboard.writeText(text); toast.success(t.copied); } catch { toast.error(t.copyFail); } };
  return (
    <Card>
      <Heading note={t.qNote}>{t.tabQuestions}</Heading>
      {cutoff && <Notice tone={Date.parse(cutoff.at) < nowMs() ? "bad" : "info"} className="mb-4">{fill(Date.parse(cutoff.at) < nowMs() ? t.cutoffPast : t.sendBy, { date: when })}</Notice>}
      <Field label={t.qText}>{(id) => <Textarea id={id} rows={Math.min(22, 6 + questions.length * 4)} className="prose-doc text-base" value={text} onChange={(e) => setOwn(e.target.value)} />}</Field>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => void copy()}>{t.copy}</Button>
        <GuardButton verdict={can("export.run")} onClick={() => { download(`questions-${bid.id}.txt`, text); log("export.run", bid.title, `Questions to the issuer, ${questions.length} suggested`); toast.success(t.txtDone); }}>{t.txt}</GuardButton>
        {own !== null && <Button variant="ghost" onClick={() => setOwn(null)}>{t.qReset}</Button>}
      </div>
    </Card>
  );
}
