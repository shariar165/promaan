/** Scores are computed here, in code. No model output ever sets a number on this page. */
import type { Weights } from "../schema";
import { DAY, HOUR, nowMs } from "../time";

export type ReadinessInput = {
  mandatory: { done: number; total: number };
  sentences: { proven: number; total: number };
  /** Share of criteria covered, by weight, 0 to 1. */
  criteria: number;
  format: { met: number; total: number };
  approvals: { given: number; needed: number };
  eligibilityFailed?: boolean;
};
export type ReadinessPart = { key: "mandatory" | "sentences" | "criteria" | "format" | "approvals"; label: string; weight: number; share: number; points: number; detail: string };
export type Readiness = { raw: number; score: number; capped: boolean; capReason: string; parts: ReadinessPart[] };

const share = (a: number, b: number, empty = 0) => (b > 0 ? Math.min(1, a / b) : empty);
const r1 = (n: number) => Math.round(n * 10) / 10;
export const READINESS_FORMULA =
  "40 × mandatory items answered + 25 × sentences proven + 20 × criteria covered by weight + 10 × format and forms met + 5 × approvals given. An open mandatory item or failed eligibility caps the score at 59.";

export function readiness(i: ReadinessInput): Readiness {
  const rows: Omit<ReadinessPart, "points">[] = [
    { key: "mandatory", label: "Mandatory items answered", weight: 40, share: share(i.mandatory.done, i.mandatory.total, 0), detail: `${i.mandatory.done}/${i.mandatory.total}` },
    { key: "sentences", label: "Sentences proven", weight: 25, share: share(i.sentences.proven, i.sentences.total, 0), detail: `${i.sentences.proven}/${i.sentences.total}` },
    { key: "criteria", label: "Criteria covered by weight", weight: 20, share: Math.max(0, Math.min(1, i.criteria)), detail: `${Math.round(i.criteria * 100)}%` },
    { key: "format", label: "Format and forms met", weight: 10, share: share(i.format.met, i.format.total, 1), detail: `${i.format.met}/${i.format.total}` },
    { key: "approvals", label: "Approvals given", weight: 5, share: share(i.approvals.given, i.approvals.needed, 0), detail: `${i.approvals.given}/${i.approvals.needed}` },
  ];
  const parts = rows.map((p) => ({ ...p, points: r1(p.weight * p.share) }));
  const raw = Math.round(rows.reduce((s, p) => s + p.weight * p.share, 0) + 1e-9);
  const open = i.mandatory.total - i.mandatory.done;
  const capReason = i.eligibilityFailed ? "Eligibility failed" : open > 0 ? `${open} mandatory ${open === 1 ? "item" : "items"} open` : "";
  const score = capReason ? Math.min(raw, 59) : raw;
  return { raw, score, capped: !!capReason && raw > 59, capReason, parts };
}

export const DEFAULT_WEIGHTS: Weights = { fit: 30, evidence: 25, capacity: 20, value: 15, competition: 10 };
export const BID_FORMULA = "30% fit + 25% evidence + 20% capacity for the days left + 15% value for effort + 10% competition. 70 or more: bid. 50 to 69: consider. Below 50: no-bid. A failed gate means no-bid until fixed.";
export type Verdict = "bid" | "consider" | "no_bid";
export function scoreBid(f: Weights, weights: Weights = DEFAULT_WEIGHTS, failedGates: string[] = []): { total: number; verdict: Verdict; gated: boolean } {
  const sum = weights.fit + weights.evidence + weights.capacity + weights.value + weights.competition || 1;
  const total = r1((f.fit * weights.fit + f.evidence * weights.evidence + f.capacity * weights.capacity + f.value * weights.value + f.competition * weights.competition) / sum);
  const verdict: Verdict = failedGates.length ? "no_bid" : total >= 70 ? "bid" : total >= 50 ? "consider" : "no_bid";
  return { total, verdict, gated: failedGates.length > 0 };
}

export type PlanStep = { key: string; title: string; kind: "questions" | "evidence" | "draft" | "review" | "signoff" | "submit"; due: string; overdue: boolean; ownerRole: "proposal_manager" | "contributor" | "reviewer" };
/** Builds the schedule backwards from the deadline, with a 24-hour buffer before it. */
export function backPlan(deadline: string, opts: { from?: number; questionCutoff?: string | null } = {}): { steps: PlanStep[]; past: boolean; tight: boolean } {
  const from = opts.from ?? nowMs();
  const end = Date.parse(deadline);
  const submit = end - 24 * HOUR;
  const span = Math.max(0, submit - from);
  const at = (part: number) => new Date(from + span * part).toISOString();
  const steps: Omit<PlanStep, "overdue">[] = [
    { key: "questions", title: "Send questions to the issuer", kind: "questions", due: opts.questionCutoff ?? at(0.15), ownerRole: "proposal_manager" },
    { key: "evidence", title: "Close evidence gaps", kind: "evidence", due: at(0.3), ownerRole: "contributor" },
    { key: "draft1", title: "First drafts of every section", kind: "draft", due: at(0.5), ownerRole: "contributor" },
    { key: "draft2", title: "Final drafts, all claims proven", kind: "draft", due: at(0.68), ownerRole: "proposal_manager" },
    { key: "review", title: "Reviewer checks and approvals", kind: "review", due: at(0.85), ownerRole: "reviewer" },
    { key: "signoff", title: "Sign-off by a named person", kind: "signoff", due: at(0.94), ownerRole: "reviewer" },
    { key: "submit", title: "Submit, 24 hours before the deadline", kind: "submit", due: new Date(submit).toISOString(), ownerRole: "proposal_manager" },
  ];
  steps.sort((a, b) => Date.parse(a.due) - Date.parse(b.due));
  return { steps: steps.map((s) => ({ ...s, overdue: Date.parse(s.due) < from })), past: end < from, tight: end >= from && end - from < 5 * DAY };
}
