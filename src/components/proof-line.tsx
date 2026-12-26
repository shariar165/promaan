"use client";
/** The signature element: a sentence with its proof. Tap it to see requirement, sentence and source side by side. */
import { AlertTriangle, Check, X } from "lucide-react";
import { useState } from "react";
import type { EvidenceChunk, Proof, Requirement, Sentence } from "@/lib/schema";
import { useT } from "@/lib/store";
import { common } from "@/i18n/common";
import { Modal, Pill, cn } from "./ui";

const ICON = { green: Check, amber: AlertTriangle, red: X } as const;
const INK = { green: "text-ok-ink", amber: "text-warn-ink", red: "text-bad-ink" } as const;
export function ProofPill({ proof }: { proof: Proof }) {
  const t = useT(common);
  return <Pill tone={proof === "green" ? "ok" : proof === "amber" ? "warn" : "bad"}>{proof === "green" ? t.proven : proof === "amber" ? t.partly : t.needed}</Pill>;
}
type S = Pick<Sentence, "text" | "proof" | "reason" | "evidence_ids" | "requirement_ids"> & { ai_written?: boolean };
export function ProofLine({ sentence, requirements, chunks, className, onOpen }: { sentence: S; requirements: Pick<Requirement, "id" | "ref" | "quote" | "page">[]; chunks: EvidenceChunk[]; className?: string; onOpen?: () => void }) {
  const [open, setOpen] = useState(false);
  const t = useT(common);
  const I = ICON[sentence.proof];
  const reqs = requirements.filter((r) => sentence.requirement_ids.includes(r.id));
  const sources = chunks.filter((c) => sentence.evidence_ids.includes(c.id));
  const word = sentence.proof === "green" ? t.proven : sentence.proof === "amber" ? t.partly : t.needed;
  return (
    <>
      <button type="button" onClick={() => { setOpen(true); onOpen?.(); }} aria-label={`${word}: ${sentence.text}`} className={cn("inline rounded-sm text-left hover:bg-stamp-soft", className)}>
        <span className={cn("proof-line", `proof-${sentence.proof}`)}>{sentence.text}</span>
        <span className={cn("ml-1 inline-flex translate-y-0.5 items-center", INK[sentence.proof])}><I aria-hidden className="size-4" strokeWidth={2.5} /></span>
      </button>{" "}
      <Modal open={open} onOpenChange={setOpen} title={t.proofTitle} description={sentence.reason} wide>
        <div className="grid gap-4 md:grid-cols-3">
          <div><h3 className="mb-2 text-base">{t.requirement}</h3>{reqs.length ? reqs.map((r) => <blockquote key={r.id} className="prose-doc mb-3 border-l-2 border-line-strong pl-3 text-base"><p>{r.quote}</p><footer className="mt-1 font-sans text-xs text-mute">{t.clause} {r.ref}, {t.page} {r.page}</footer></blockquote>) : <p className="text-sm text-mute">{t.noRequirement}</p>}</div>
          <div><h3 className="mb-2 text-base">{t.sentence}</h3><p className="prose-doc text-base"><span className={cn("proof-line", `proof-${sentence.proof}`)}>{sentence.text}</span></p><div className="mt-3 flex flex-wrap gap-2"><ProofPill proof={sentence.proof} />{sentence.ai_written !== undefined && <Pill tone="mute" icon={false}>{sentence.ai_written ? t.aiWritten : t.humanWritten}</Pill>}</div></div>
          <div><h3 className="mb-2 text-base">{t.source}</h3>{sources.length ? sources.map((c) => <blockquote key={c.id} className="prose-doc mb-3 border-l-2 border-line-strong pl-3 text-base"><p>{c.text}</p><footer className="mt-1 font-sans text-xs text-mute">{c.title}, {c.class}</footer></blockquote>) : <p className="text-sm text-mute">{t.noSource}</p>}</div>
        </div>
      </Modal>
    </>
  );
}
