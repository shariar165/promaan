/**
 * Proof check and evidence search. No proof, no claim:
 * every name, number, date and certificate in a sentence must stand in the source it cites.
 */
import MiniSearch from "minisearch";
import type { EvidenceChunk, EvidenceItem, Proof, Requirement, Section, Sentence } from "../schema";
import { isExpired, nowMs } from "../time";
import { detectLanguage } from "./extract";
import { checkPolicy } from "./guardian";
import { contentStems, countWords, expandQuery, isStop, monthsIn, numbersIn, rawWords, splitSentences, squash, stem } from "./words";

export type ProofResult = { proof: Proof; reason: string; missing: string[] };
export type ProofContext = {
  chunks: EvidenceChunk[];
  items: EvidenceItem[];
  /** Names that need no evidence: the bidder, the issuer and words quoted from the requirement. */
  allow?: string[];
  now?: number;
};

const CERT = /\bISO(?:\/IEC)?\s?\d{4,5}(?::\d{4})?|\b(?:SOC ?2|PCI ?DSS|HL7|FHIR|HIPAA|CMMI)\b/gi;
const normCert = (s: string) => s.toUpperCase().replace(/\/IEC|\s/g, "").replace(/:\d{4}$/, "");
const COMMON = new Set("we our us the a an in on at each all every this these that those for to with during after before when as it its they their both any no not staff team teams users user data support training project projects work services service system systems clinics schools students young people farmers communities every one evidence if while from by under over since once where how what who many most some new local daily weekly monthly field health program programme programs programmes software trained independent".split(" "));

/** Can this evidence be cited today? */
export function usable(item: EvidenceItem | undefined, now = nowMs()): { ok: boolean; why: string } {
  if (!item) return { ok: false, why: "The source was removed from the library" };
  if (!item.approved) return { ok: false, why: "The source is not approved yet" };
  if (isExpired(item.expires_on, now)) return { ok: false, why: "The source has expired" };
  return { ok: true, why: "" };
}

export function proofCheck(s: { text: string; evidence_ids: string[] }, ctx: ProofContext): ProofResult {
  const red = (reason: string, missing: string[] = []): ProofResult => ({ proof: "red", reason, missing });
  const text = squash(s.text);
  if (!text) return red("Empty sentence");
  if (/^evidence needed\b/i.test(text) || /^প্রমাণ দরকার/.test(text)) return red("Evidence needed: nothing in the library answers this yet");
  if (!s.evidence_ids.length) return red("Evidence needed: this sentence cites no source");
  const chunks = s.evidence_ids.map((id) => ctx.chunks.find((c) => c.id === id)).filter((c): c is EvidenceChunk => !!c);
  if (!chunks.length) return red("Evidence needed: the cited source is not in the library");
  for (const c of chunks) {
    const u = usable(ctx.items.find((i) => i.id === c.evidence_id), ctx.now);
    if (!u.ok) return red(`Evidence needed: ${u.why.toLowerCase()} (${c.title})`);
  }
  const source = chunks.map((c) => `${c.title}. ${c.text}`).join(" ");
  const allow = (ctx.allow ?? []).join(" ");
  const missing: string[] = [];

  const certs = text.match(CERT) ?? [];
  const srcCerts = new Set((source.match(CERT) ?? []).map(normCert));
  for (const c of certs) if (!srcCerts.has(normCert(c))) missing.push(c);
  const srcNums = new Set(numbersIn(source));
  const plain = text.replace(CERT, " ");
  for (const n of numbersIn(plain)) if (!srcNums.has(n)) missing.push(n);
  const srcMonths = new Set(monthsIn(source));
  for (const m of monthsIn(text)) if (!srcMonths.has(m)) missing.push(`month ${m}`);

  const known = new Set([...rawWords(source), ...rawWords(allow)].flatMap((w) => [w, stem(w)]));
  let unsureFirst = "";
  const tokens = plain.match(/[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}'’&-]*/gu) ?? [];
  tokens.forEach((tok, i) => {
    if (!/^\p{Lu}/u.test(tok) || tok === "I") return;
    const low = tok.toLowerCase().replace(/['’]s$/, "");
    if (known.has(low) || known.has(stem(low)) || low.split("-").every((p) => known.has(p) || known.has(stem(p))) || monthsIn(`1 ${tok} 2026`).length) return;
    if (i === 0 && !/^\p{Lu}/u.test(tokens[1] ?? "")) { if (!COMMON.has(low) && !isStop(low)) unsureFirst = tok; return; }
    if (i === 0 && (COMMON.has(low) || isStop(low))) return;
    missing.push(tok);
  });
  const uniq = [...new Set(missing)];
  if (uniq.length) return red(`Evidence needed: ${uniq.slice(0, 4).map((m) => `“${m}”`).join(", ")} ${uniq.length === 1 ? "is" : "are"} not in the cited source`, uniq);

  const words = contentStems(text);
  const src = new Set(contentStems(source));
  const shared = words.length ? words.filter((w) => src.has(w)).length / words.length : 0;
  if (unsureFirst) return { proof: "amber", reason: `Partly proven: check the name “${unsureFirst}” against the source`, missing: [] };
  if (/[\u0980-\u09FF]/.test(text) !== /[\u0980-\u09FF]/.test(source) || (shared < 0.2 && /[àâçéèêëîïôûùüñáíóú]/i.test(text)))
    return { proof: "amber", reason: "Partly proven: numbers match, but the wording is translated. A person should check it", missing: [] };
  if (shared < 0.5) return { proof: "amber", reason: `Partly proven: only ${Math.round(shared * 100)}% of the wording is backed by the source`, missing: [] };
  return { proof: "green", reason: `Proven by ${chunks.map((c) => c.title).join("; ")}`, missing: [] };
}

/** Splits an evidence item into short passages that can be cited. */
export function chunkItem(item: EvidenceItem): EvidenceChunk[] {
  const out: EvidenceChunk[] = [];
  let buf: string[] = [];
  const flush = () => { if (buf.length) out.push({ id: `${item.id}#${out.length + 1}`, evidence_id: item.id, org_id: item.org_id, title: item.title, text: buf.join(" ").slice(0, 1500), class: item.class }); buf = []; };
  for (const s of splitSentences(item.body)) {
    if (buf.length && countWords([...buf, s].join(" ")) > 95) flush();
    buf.push(s);
  }
  flush();
  return out;
}

/** `rarity` tells how telling a word is in this library: words found nowhere weigh most. */
export type Hit = { chunk: EvidenceChunk; item: EvidenceItem; score: number; rarity?: (stem: string) => number };
type Index = { mini: MiniSearch; map: Map<string, { chunk: EvidenceChunk; item: EvidenceItem }>; rarity: (stem: string) => number };
const cache = new WeakMap<EvidenceItem[], Index>();
function indexOf(items: EvidenceItem[]): Index {
  const hit = cache.get(items);
  if (hit) return hit;
  const map: Index["map"] = new Map();
  for (const item of items) for (const chunk of chunkItem(item)) map.set(chunk.id, { chunk, item });
  const mini = new MiniSearch({ fields: ["title", "text", "kind"], processTerm: (t) => { const w = t.toLowerCase(); return isStop(w) || w.length < 2 ? null : stem(w); }, searchOptions: { boost: { title: 2 }, prefix: (t) => t.length > 4, fuzzy: false } });
  mini.addAll([...map.values()].map(({ chunk, item }) => ({ id: chunk.id, title: chunk.title, text: chunk.text, kind: item.kind })));
  const df = new Map<string, number>();
  for (const { chunk, item } of map.values()) for (const w of new Set(contentStems(`${item.kind} ${chunk.title} ${chunk.text}`))) df.set(w, (df.get(w) ?? 0) + 1);
  const rarity = (w: string) => Math.log((map.size + 1) / ((df.get(w) ?? 0) + 1)) + 0.3;
  const idx = { mini, map, rarity };
  cache.set(items, idx);
  return idx;
}
/** Top passages from approved, unexpired items. `blocked` names good matches that may not be cited, and why. */
export function searchEvidence(query: string, items: EvidenceItem[], opts: { limit?: number; now?: number; publicOnly?: boolean } = {}): { hits: Hit[]; blocked: { item: EvidenceItem; why: string }[] } {
  if (!items.length || !query.trim()) return { hits: [], blocked: [] };
  const { mini, map, rarity } = indexOf(items);
  const hits: Hit[] = [];
  const blocked: { item: EvidenceItem; why: string }[] = [];
  for (const r of mini.search(expandQuery(query))) {
    const row = map.get(String(r.id));
    if (!row) continue;
    const u = usable(row.item, opts.now);
    if (!u.ok) { if (blocked.length < 3 && r.score > 6 && !blocked.some((b) => b.item.id === row.item.id)) blocked.push({ item: row.item, why: u.why }); continue; }
    if (opts.publicOnly && row.item.class !== "Public") continue;
    if (hits.length < (opts.limit ?? 5)) hits.push({ ...row, score: Math.round(r.score * 10) / 10, rarity });
  }
  return { hits, blocked };
}
/** How strongly a passage answers a requirement: share of the requirement's key words it holds, rare words counting more. */
export function supportFor(req: Pick<Requirement, "quote" | "title">, hit: Hit | undefined): number {
  if (!hit) return 0;
  const body = `${hit.item.kind} ${hit.chunk.title} ${hit.chunk.text}`;
  // A named certificate is all or nothing: ISO 9001 never supports a clause that asks for ISO/IEC 27001.
  const certs = req.quote.match(CERT) ?? [];
  if (certs.length && !certs.some((c) => (body.match(CERT) ?? []).map(normCert).includes(normCert(c)))) return 0;
  const have = new Set(contentStems(body));
  // Clauses in another language are compared through the glossary, and need at least two shared terms.
  const extra = expandQuery(req.quote).slice(req.quote.length).trim();
  const foreign = !!extra && detectLanguage(req.quote) !== "en" && /[\u0980-\u09FF]/.test(req.quote) !== /[\u0980-\u09FF]/.test(body);
  const need = [...new Set(contentStems(foreign ? extra : expandQuery(req.quote)))].filter((w) => !/^\d+$/.test(w));
  if (foreign && need.filter((x) => have.has(x)).length < 2) return 0;
  const w = hit.rarity ?? (() => 1);
  const total = need.reduce((s, x) => s + w(x), 0);
  return total ? need.filter((x) => have.has(x)).reduce((s, x) => s + w(x), 0) / total : 0;
}
export const MIN_SUPPORT = 0.3;

export type DraftSentence = Pick<Sentence, "text" | "evidence_ids" | "requirement_ids" | "proof" | "reason" | "ai_written">;
/** Offline Proposal Writer: assembles a section from approved library passages, each with its citation. */
export function draftOffline(section: Pick<Section, "title">, reqs: Requirement[], items: EvidenceItem[], opts: { allow?: string[]; now?: number; perRequirement?: number } = {}): { sentences: DraftSentence[]; unanswered: string[] } {
  const chunks = items.flatMap(chunkItem);
  const out: DraftSentence[] = [];
  const unanswered: string[] = [];
  for (const r of reqs) {
    const { hits } = searchEvidence(`${r.quote} ${section.title}`, items, { now: opts.now });
    const ranked = hits.map((h) => ({ h, s: supportFor(r, h) })).sort((a, b) => b.s - a.s);
    const best = ranked[0];
    if (!best || best.s < MIN_SUPPORT) {
      // Forms, limits and delivery rules are done by a person, so they never become a sentence in the draft.
      const process = r.type === "submission" || r.type === "format" || /\b(?:Form|Annex)\s+[A-Z]{0,3}-?\d/.test(r.quote);
      if (r.strength === "must") unanswered.push(r.id);
      if (r.strength === "must" && !process) { out.push({ text: `Evidence needed: ${r.title.replace(/…$/, "")}.`, evidence_ids: [], requirement_ids: [r.id], proof: "red", reason: "Evidence needed: nothing in the library answers this yet", ai_written: true }); }
      continue;
    }
    const need = new Set(contentStems(expandQuery(r.quote)));
    const lines = splitSentences(best.h.chunk.text).map((t) => ({ t, n: contentStems(t).filter((w) => need.has(w)).length })).sort((a, b) => b.n - a.n).slice(0, opts.perRequirement ?? 2);
    for (const { t } of lines) {
      const old = out.find((o) => o.text === t);
      if (old) { if (!old.requirement_ids.includes(r.id)) old.requirement_ids.push(r.id); continue; }
      if (checkPolicy(t, best.h.chunk.text).length) continue;
      const check = proofCheck({ text: t, evidence_ids: [best.h.chunk.id] }, { chunks, items, allow: opts.allow, now: opts.now });
      out.push({ text: t, evidence_ids: [best.h.chunk.id], requirement_ids: [r.id], proof: check.proof, reason: check.reason, ai_written: true });
    }
  }
  return { sentences: out, unanswered };
}
