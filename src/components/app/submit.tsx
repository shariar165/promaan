"use client";
/** Submit: final checklist, reviewer sign-off, exports and the receipt. A person always submits. */
import { Download, FileText, PenLine } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { PageHead } from "@/components/app-shell";
import { Card, Empty, Field, GuardButton, Heading, Input, LinkButton, Notice, Pill, Select, Textarea } from "@/components/ui";
import type { Verdict } from "@/lib/authorize";
import { isForm, type BidView } from "@/lib/bid";
import { api } from "@/lib/client";
import type { ApproveResult } from "@/lib/contracts";
import { download, toCsv } from "@/lib/download";
import { buildCoverLetter, buildDocx, sourceNotes } from "@/lib/export-docx";
import { newId } from "@/lib/hash";
import { matrixCsv } from "@/lib/matrix-csv";
import { useBid, usePromaan, useT } from "@/lib/store";
import { DEMO_NOW, formatInZone, zoneCity } from "@/lib/time";
import { submit } from "@/i18n/submit";

type Item = { key: string; ok: boolean; label: string; detail?: string; href: string };
function checklist(v: BidView, signed: boolean, t: (typeof submit)["en"]): Item[] {
  const { bid, requirements, sections, sentences, words, maxWords } = v, q = `?bid=${bid.id}`;
  const live = requirements.filter((r) => r.status !== "not_applicable");
  const must = live.filter((r) => r.strength === "must"), openMust = must.filter((r) => r.status !== "answered");
  const forms = live.filter((r) => r.type === "format" || isForm(r)), openForms = forms.filter((r) => r.status !== "answered");
  const red = sentences.filter((s) => s.proof === "red"), waiting = sections.filter((s) => s.status !== "approved");
  return [
    { key: "deadline", ok: !!bid.deadline && bid.deadline_confirmed, label: t.deadline, detail: bid.deadline ? `${formatInZone(bid.deadline, bid.timezone)} (${zoneCity(bid.timezone)})` : undefined, href: `/app/intake${q}` },
    { key: "eligibility", ok: bid.eligibility_confirmed && !bid.eligibility_failed, label: t.eligibility, detail: bid.eligibility_failed ? t.failed : undefined, href: bid.eligibility_failed ? `/app/decision${q}` : `/app/intake${q}` },
    { key: "mandatory", ok: !openMust.length, label: t.mandatory, detail: `${must.length - openMust.length}/${must.length}`, href: `/app/matrix${q}${openMust[0] ? `&req=${openMust[0].id}` : ""}` },
    { key: "red", ok: sentences.length > 0 && !red.length, label: t.red, detail: `${red.length} ${t.redNote}`, href: `/app/studio${q}${red[0] ? `&section=${red[0].section_id}` : ""}` },
    { key: "length", ok: !maxWords || words <= maxWords, label: t.length, detail: maxWords ? `${words}/${maxWords} ${t.words}` : t.noLimit, href: `/app/studio${q}` },
    { key: "forms", ok: !openForms.length, label: t.forms, detail: `${forms.length - openForms.length}/${forms.length}`, href: `/app/matrix${q}${openForms[0] ? `&req=${openForms[0].id}` : ""}` },
    { key: "sections", ok: sections.length > 0 && !waiting.length, label: t.sections, detail: `${sections.length - waiting.length}/${sections.length}`, href: `/app/review${q}` },
    { key: "signoff", ok: signed, label: t.signoff, href: "#signoff" },
  ];
}
export function Submit() {
  const v = useBid();
  const t = useT(submit);
  if (!v) return <><PageHead title={t.title} intro={t.intro} /><Empty title={t.noBid} /></>;
  return <SubmitBid key={v.bid.id} v={v} />;
}
function SubmitBid({ v }: { v: BidView }) {
  const { db, org, session, chunks, can, save, log, person, lang } = usePromaan();
  const t = useT(submit);
  const { bid } = v;
  const approval = db.approvals.find((a) => a.opportunity_id === bid.id && a.kind === "signoff");
  const receipt = db.submissions.find((s) => s.opportunity_id === bid.id);
  const items = checklist(v, !!approval, t), done = items.filter((i) => i.ok).length;
  const open = items.filter((i) => !i.ok && i.key !== "signoff");
  const flag = db.feature_flags.some((f) => f.id === "ai_use_statement" && f.enabled);
  const [ai, setAi] = useState<boolean | null>(null);
  const [note, setNote] = useState("");
  const [method, setMethod] = useState<"portal" | "email" | "hand">("portal");
  const [number, setNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const withAi = ai ?? flag;
  const red = v.sentences.filter((s) => s.proof === "red").length;
  const reviewer = db.profiles.find((p) => p.role === "reviewer");
  const mayExport = can("export.run"), maySign = can("bid.signoff"), mayLog = can("submission.log");
  const logVerdict: Verdict = !mayLog.ok ? mayLog : approval ? mayLog : { ok: false, reason: t.needSign };

  const sign = async () => {
    if (open.length && note.trim().length < 5) return toast.error(t.needNote);
    setBusy(true);
    try {
      const r = await api<ApproveResult>("/api/approve", { kind: "signoff", target_id: bid.id, opportunity_id: bid.id, note: note.trim() });
      save("approvals", { id: newId("ap"), opportunity_id: bid.id, kind: "signoff", target_id: bid.id, by: session.profile_id, at: r.at, note: note.trim() }, { action: "bid.signoff", target: bid.title, detail: `${open.length} open checklist items. ${note.trim()}`.trim() });
      toast.success(t.signed);
    } catch (e) { toast.error(e instanceof Error ? e.message : t.failedExport); }
    setBusy(false);
  };
  const file = async (name: string, detail: string, make: () => string | Blob | Promise<Blob>, mime?: string) => {
    setBusy(true);
    try { download(name, await make(), mime); log("export.run", bid.title, detail); toast.success(t.saved); } catch { toast.error(t.failedExport); }
    setBusy(false);
  };
  const evidenceIndex = () => toCsv(["No.", "Evidence", "Kind", "Class", "Source", "Expires", "Approved by", "Cited in sections", "Clauses"], sourceNotes(v, chunks).map((n) => {
    const e = db.evidence_items.find((x) => x.id === n.evidence_id);
    const mine = v.sentences.filter((s) => s.evidence_ids.some((id) => chunks.find((c) => c.id === id)?.evidence_id === n.evidence_id));
    const where = v.sections.filter((s) => mine.some((x) => x.section_id === s.id)).map((s) => s.title);
    const refs = v.requirements.filter((r) => mine.some((x) => x.requirement_ids.includes(r.id))).map((r) => r.ref);
    return [n.n, n.title, e?.kind, e?.class, e?.source, e?.expires_on?.slice(0, 10) ?? "", e?.approved_by ? person(e.approved_by) : "", where.join("; "), refs.join("; ")];
  }));
  const logReceipt = () => {
    if (!number.trim()) return toast.error(t.needReceipt);
    save("submissions", { id: newId("sub"), opportunity_id: bid.id, method: submit.en[method], receipt: number.trim(), by: session.profile_id, at: DEMO_NOW }, { action: "submission.log", target: bid.title, detail: `${submit.en[method]}, receipt ${number.trim()}, submitted by ${session.name}` });
    save("opportunities", { ...bid, stage: "submitted" }, null);
    toast.success(t.logged);
  };
  return (
    <>
      <PageHead title={t.title} intro={t.intro} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section aria-labelledby="checklist" className="min-w-0">
          <Heading note={t.checkNote} action={<Pill tone={done === items.length ? "ok" : "warn"}>{done}/{items.length} {t.ready}</Pill>}><span id="checklist">{t.checklist}</span></Heading>
          <ul className="divide-y rounded-md border bg-card">{items.map((i) => (
            <li key={i.key} className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2">
              <div className="min-w-0 flex-1 basis-48"><p className="text-sm font-medium">{i.label}</p>{i.detail && <p className="text-xs tabular-nums text-mute">{i.detail}</p>}</div>
              <div className="flex items-center gap-2"><Pill tone={i.ok ? "ok" : "bad"}>{i.ok ? t.met : t.open}</Pill>{!i.ok && <Link href={i.href} aria-label={`${t.fix}: ${i.label}`} className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-stamp hover:underline">{t.fix}</Link>}</div>
            </li>))}</ul>
        </section>
        <div className="grid min-w-0 gap-6">
          <Card id="signoff" className="scroll-mt-20">
            <Heading note={t.signNote}>{t.signTitle}</Heading>
            {approval ? <Notice tone="ok" title={`${t.signedBy} ${person(approval.by)}, ${formatInZone(approval.at, org.timezone, lang)}`}>{approval.note}</Notice> : (
              <div className="grid gap-3">
                <Field label={t.note} hint={open.length ? t.noteHint : t.noteOk}>{(id) => <Textarea id={id} rows={3} maxLength={400} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
                <div><GuardButton verdict={maySign} variant="primary" disabled={busy} onClick={() => void sign()}><PenLine aria-hidden className="size-4" />{t.sign}</GuardButton></div>
                {!maySign.ok && <p className="text-sm text-mute">{maySign.reason}{reviewer && ` ${t.signAs} ${reviewer.name}.`}</p>}
              </div>)}
          </Card>
          <Card>
            <Heading note={t.exportNote}>{t.exports}</Heading>
            <p className="mb-3 text-sm">{t.never}</p>
            {red > 0 && <Notice tone="warn" className="mb-3">{red} {t.redWarn}</Notice>}
            <label className="mb-3 flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="size-5 shrink-0 accent-stamp" checked={withAi} onChange={(e) => setAi(e.target.checked)} /><span>{t.ai}<span className="block text-xs text-mute">{t.aiNote}</span></span></label>
            <div className="grid gap-2 sm:grid-cols-2">
              <GuardButton verdict={mayExport} variant="primary" disabled={busy} onClick={() => void file(`${bid.id}-proposal.docx`, `Proposal (.docx)${withAi ? " with AI-use statement" : ""}`, () => buildDocx(v, { bidder: org.name, chunks, aiStatement: withAi }))}><FileText aria-hidden className="size-4" />{t.word}</GuardButton>
              <GuardButton verdict={mayExport} disabled={busy} onClick={() => void file(`${bid.id}-matrix.csv`, "Compliance matrix (.csv)", () => matrixCsv(v, person, (id) => db.evidence_items.find((e) => e.id === id)?.title ?? id), "text/csv;charset=utf-8")}><Download aria-hidden className="size-4" />{t.csv}</GuardButton>
              <GuardButton verdict={mayExport} disabled={busy} onClick={() => void file(`${bid.id}-evidence-index.csv`, "Evidence index (.csv)", evidenceIndex, "text/csv;charset=utf-8")}><Download aria-hidden className="size-4" />{t.index}</GuardButton>
              <GuardButton verdict={mayExport} disabled={busy} onClick={() => void file(`${bid.id}-cover-letter.docx`, "Cover letter (.docx)", () => buildCoverLetter(v, org.name))}><FileText aria-hidden className="size-4" />{t.letter}</GuardButton>
            </div>
            <p className="mt-3 text-xs text-mute">{t.letterNote}</p>
          </Card>
          <Card>
            <Heading note={t.logNote}>{t.logTitle}</Heading>
            <blockquote className="prose-doc mb-4 border-l-2 border-line-strong pl-3 text-base"><p>{bid.method}</p><footer className="mt-1 font-sans text-xs text-mute">{t.how}</footer></blockquote>
            {receipt ? <Notice tone="ok" title={t.done}><p>{receipt.method}, {receipt.receipt}, {person(receipt.by)}, {formatInZone(receipt.at, org.timezone, lang)}</p><p className="mt-1">{t.outcome}</p><LinkButton href="/app/memory" className="mt-2">{t.toMemory}</LinkButton></Notice> : (
              <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (logVerdict.ok) logReceipt(); else toast.error(logVerdict.reason); }}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t.method}>{(id) => <Select id={id} value={method} onChange={(e) => setMethod(e.target.value as typeof method)}><option value="portal">{t.portal}</option><option value="email">{t.email}</option><option value="hand">{t.hand}</option></Select>}</Field>
                  <Field label={t.receipt} hint={t.receiptHint}>{(id) => <Input id={id} value={number} maxLength={180} onChange={(e) => setNumber(e.target.value)} />}</Field>
                </div>
                <p className="text-sm">{t.person}: <strong>{session.name}</strong></p>
                <div><GuardButton verdict={logVerdict} variant="primary" onClick={logReceipt}>{t.log}</GuardButton></div>
                {!logVerdict.ok && <p className="text-sm text-mute">{logVerdict.reason}</p>}
              </form>)}
          </Card>
        </div>
      </div>
    </>
  );
}
