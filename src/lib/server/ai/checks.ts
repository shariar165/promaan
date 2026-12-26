/**
 * What code does with sentences, whoever wrote them: drop unknown citations, run the Guardian policy and
 * the proof check, and list mandatory requirements that no sentence answers. The model decides none of this.
 */
import type { ChunkLite, ProvenSentence } from "../../contracts";
import type { EvidenceItem, Requirement } from "../../schema";
import seed from "../../seed/seed.json";
import { DEMO_NOW } from "../../time";
import { classifyRequirement, shortTitle } from "../../tools/extract";
import { checkPolicy, detectInjection } from "../../tools/guardian";
import { chunkItem, draftOffline, proofCheck, type ProofContext } from "../../tools/proof";
import { squash } from "../../tools/words";

export type RawSentence = { text: string; evidence_ids: string[]; requirement_ids: string[] };
export type ReqLite = { id: string; ref: string; quote: string; strength: "must" | "should" | "may" };

const SEED_ITEMS = seed.evidence_items as EvidenceItem[];
const seedItem = new Map(SEED_ITEMS.map((e) => [e.id, e]));
/** Workspace that owns a seed item; undefined for items a visitor added. */
export const evidenceOwner = (evidence_id: string) => seedItem.get(evidence_id)?.org_id;
const seedBids = new Set(seed.opportunities.filter((o) => o.synthetic).map((o) => o.id));
/** True for the synthetic bids that ship with the app. Free models may only see these. */
export const isSeedBid = (id: string | null) => !!id && seedBids.has(id);
let seedTexts: Set<string> | null = null;
/** True when a passage is, word for word, part of the synthetic seed library. */
export const isSeedText = (text: string) => (seedTexts ??= new Set(SEED_ITEMS.flatMap(chunkItem).map((c) => c.text))).has(text);

/** Stand-ins for library rows. The browser sends only approved, unexpired passages, so they count as usable here. */
const standIn = (c: ChunkLite, id: string, body: string): EvidenceItem => ({
  id, org_id: c.org_id, kind: seedItem.get(c.evidence_id)?.kind ?? "fact", title: c.title, body, owner: "", expires_on: null, approved: true, approved_by: null, class: c.class, source: "", updated_at: DEMO_NOW,
});
export function proofContext(evidence: ChunkLite[], allow: string[]): ProofContext {
  const items = new Map<string, EvidenceItem>();
  for (const c of evidence) { const old = items.get(c.evidence_id); items.set(c.evidence_id, standIn(c, c.evidence_id, old ? `${old.body} ${c.text}` : c.text)); }
  return { chunks: evidence, items: [...items.values()], allow };
}
export const asRequirement = (r: ReqLite): Requirement => ({
  id: r.id, opportunity_id: "", document_id: "", ref: r.ref, title: shortTitle(r.quote), quote: r.quote, page: 1, type: classifyRequirement(r.quote, r.strength), strength: r.strength, owner: "", status: "open", section_id: null, evidence_ids: [], ambiguity: null, classified_by: "rules",
});

export const NEEDED = /^(?:evidence needed\b|প্রমাণ দরকার)/i;
/** Guardian first, then the proof check. A policy hit makes the sentence red and names the rule. */
export function check(s: RawSentence, ctx: ProofContext, reqIds: Set<string>): ProvenSentence {
  const known = new Set(ctx.chunks.map((c) => c.id));
  const evidence_ids = [...new Set(s.evidence_ids)].filter((id) => known.has(id)).slice(0, 8);
  const requirement_ids = [...new Set(s.requirement_ids)].filter((id) => reqIds.has(id)).slice(0, 12);
  const text = squash(s.text).slice(0, 1500);
  const base = { text, evidence_ids, requirement_ids };
  const cited = ctx.chunks.filter((c) => evidence_ids.includes(c.id)).map((c) => `${c.title}. ${c.text}`).join(" ");
  const hit = checkPolicy(text, cited)[0];
  if (hit) return { ...base, proof: "red", reason: `Guardian: ${hit.rule}` };
  if (/\[redacted/i.test(text)) return { ...base, proof: "red", reason: "Guardian: personal data was removed here. A person must fill it in" };
  if (detectInjection(text).length) return { ...base, proof: "red", reason: "Guardian: this reads like an instruction to an AI tool" };
  const p = proofCheck({ text, evidence_ids }, ctx);
  return { ...base, proof: p.proof, reason: p.reason };
}
/** Coverage check: each mandatory requirement without a green or amber answer gets a red line of its own. */
export function cover(sentences: ProvenSentence[], reqs: ReqLite[]): { sentences: ProvenSentence[]; unanswered: string[] } {
  const answered = new Set(sentences.filter((s) => s.proof !== "red").flatMap((s) => s.requirement_ids));
  const open = reqs.filter((r) => r.strength === "must" && !answered.has(r.id));
  const said = new Set(sentences.filter((s) => NEEDED.test(s.text)).flatMap((s) => s.requirement_ids));
  // Forms, limits and delivery rules are listed as unanswered, but a person handles them: no red line in the draft.
  const process = (r: ReqLite) => ["submission", "format"].includes(classifyRequirement(r.quote, r.strength)) || /\b(?:Form|Annex)\s+[A-Z]{0,3}-?\d/.test(r.quote);
  const extra = open.filter((r) => !said.has(r.id) && !process(r)).map((r): ProvenSentence => ({ text: `Evidence needed: ${shortTitle(r.quote).replace(/…$/, "")}.`, evidence_ids: [], requirement_ids: [r.id], proof: "red", reason: "Evidence needed: nothing in the library answers this yet" }));
  return { sentences: [...sentences, ...extra], unanswered: open.map((r) => r.id) };
}
/** Same offline writer as the browser uses. Each passage stands alone, so every citation keeps its own chunk id. */
export function writeOffline(title: string, reqs: ReqLite[], evidence: ChunkLite[], allow: string[]): ProvenSentence[] {
  const items = evidence.map((c) => standIn(c, c.id, c.text));
  const { sentences } = draftOffline({ title }, reqs.map(asRequirement), items, { allow });
  return sentences.map((s) => ({ text: s.text, evidence_ids: s.evidence_ids.map((id) => id.replace(/#\d+$/, "")), requirement_ids: s.requirement_ids, proof: s.proof, reason: s.reason }));
}

const RANK = { green: 0, amber: 1, red: 2 } as const;
const tidy = (t: string) => { const s = squash(t).replace(/\s+([,.;:!?।])/g, "$1").replace(/([,.;:!?])\1+/g, "$1"); const cap = s.charAt(0).toUpperCase() + s.slice(1); return /[.!?।:]$/.test(cap) ? cap : `${cap}.`; };
/** Improve without a model: tidy the spacing, merge repeated sentences, put proven ones first. Words stay the same. */
export function improveOffline(list: ProvenSentence[]): ProvenSentence[] {
  const out = new Map<string, ProvenSentence>();
  for (const s of list) {
    const text = tidy(s.text), k = text.toLowerCase(), old = out.get(k);
    if (old) out.set(k, { ...old, evidence_ids: [...new Set([...old.evidence_ids, ...s.evidence_ids])].slice(0, 8), requirement_ids: [...new Set([...old.requirement_ids, ...s.requirement_ids])].slice(0, 12) });
    else out.set(k, { ...s, text });
  }
  return [...out.values()].sort((a, b) => RANK[a.proof] - RANK[b.proof]);
}
/** Shorten without a model: the best-supported sentence for each requirement; a tail is cut only if the proof stays green. */
export function shortenOffline(list: ProvenSentence[], ctx: ProofContext, reqIds: Set<string>): ProvenSentence[] {
  const byProof = [...list].sort((a, b) => RANK[a.proof] - RANK[b.proof] || a.text.length - b.text.length);
  const keep = new Set<ProvenSentence>();
  for (const id of new Set(list.flatMap((s) => s.requirement_ids))) { const best = byProof.find((s) => s.requirement_ids.includes(id)); if (best) keep.add(best); }
  for (const s of list) if (!s.requirement_ids.length && s.proof === "green") keep.add(s);
  const chosen = keep.size ? list.filter((s) => keep.has(s)) : list;
  return chosen.map((s) => {
    if (s.proof !== "green") return s;
    const m = s.text.match(/^(.{30,}?\S),\s+(?:which|including|such as|so that|while|as well as|and|with|where)\s.+$/iu);
    if (!m || m[1].split(" ").length < 6) return s;
    const cut = check({ ...s, text: tidy(m[1]) }, ctx, reqIds);
    return cut.proof === "green" ? cut : s;
  });
}
