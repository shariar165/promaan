/** Turns an extraction into a bid, and computes readiness and blockers from the current rows. */
import type { Criterion, DB, EvidenceItem, KeyDate, Opportunity, Page, Doc, Requirement, Section, Sentence } from "./schema";
import { sha256, shortId } from "./hash";
import { extractDocument, type Extraction, type PageText } from "./tools/extract";
import { MIN_SUPPORT, draftOffline, searchEvidence, supportFor } from "./tools/proof";
import { DEMO_NOW, isExpired } from "./time";
import { readiness, scoreBid, type Readiness, DEFAULT_WEIGHTS } from "./tools/scores";
import { contentStems, countWords, expandQuery, squash } from "./tools/words";

export type BidRows = Pick<DB, "opportunities" | "documents" | "pages" | "requirements" | "criteria" | "key_dates" | "sections" | "sentences">;
export type BuiltBid = BidRows & { extraction: Extraction };

const WORDS_PER_PAGE = 400;
const COMPLIANCE = { en: "Eligibility and compliance", bn: "যোগ্যতা ও শর্ত পালন", fr: "Éligibilité et conformité", es: "Elegibilidad y cumplimiento" } as const;

/** Outline from the criteria, target length by weight. A last section holds eligibility and compliance. */
export function outline(oppId: string, criteria: Criterion[], reqs: Requirement[], pageLimit: number | null, lang: Section["lang"], authorId: string): Section[] {
  const total = (pageLimit ?? 10) * WORDS_PER_PAGE;
  const base = criteria.length ? criteria.map((c) => ({ title: c.title, criterion_ids: [c.id], weight: c.weight })) : [{ title: "Understanding and approach", criterion_ids: [], weight: 50 }, { title: "Experience and team", criterion_ids: [], weight: 50 }];
  const all = [...base, { title: COMPLIANCE[lang], criterion_ids: [] as string[], weight: 12 }];
  const sum = all.reduce((s, a) => s + a.weight, 0);
  const sections: Section[] = all.map((a, i) => ({
    id: `${oppId}-s${i + 1}`, opportunity_id: oppId, title: a.title, order: i + 1, criterion_ids: a.criterion_ids, requirement_ids: [],
    max_words: Math.round((total * a.weight) / sum / 10) * 10, target_words: Math.round((total * a.weight * 0.6) / sum / 10) * 10,
    status: "empty", author_id: authorId, approved_by: null, lang, flagged: false, updated_at: DEMO_NOW,
  }));
  const last = sections[sections.length - 1];
  const titles = sections.slice(0, -1).map((s) => new Set(contentStems(expandQuery(s.title))));
  for (const r of reqs) {
    let best = -1, score = 0;
    if (r.type === "scored" || r.type === "mandatory") {
      const words = contentStems(expandQuery(r.quote));
      titles.forEach((t, i) => { const n = words.filter((w) => t.has(w)).length; if (n > score) { score = n; best = i; } });
      if (best < 0 && r.type === "scored" && titles.length) best = r.strength === "must" ? 0 : titles.length - 1;
      if (best < 0 && r.type === "mandatory" && titles.length > 1 && !/\b(form|annex)\b/i.test(r.quote)) best = Math.min(1, titles.length - 1);
    }
    const target = best >= 0 ? sections[best] : last;
    target.requirement_ids.push(r.id);
    r.section_id = target.id;
  }
  return sections;
}

export type BuildOptions = {
  id: string; org_id: string; org_name: string; name: string; pages: PageText[]; items: EvidenceItem[];
  timezone?: string; country?: string; kind?: Opportunity["kind"]; owner: string; owners?: string[]; synthetic?: boolean; now?: string;
};
/** The same code builds the samples and every document a visitor adds. */
export function buildBid(o: BuildOptions): BuiltBid {
  const x = extractDocument(o.pages, { timezone: o.timezone });
  const now = o.now ?? DEMO_NOW;
  const text = o.pages.map((p) => p.text).join("\n");
  const docId = `${o.id}-doc1`;
  const criteria: Criterion[] = x.criteria.map((c, i) => ({ id: `${o.id}-c${i + 1}`, opportunity_id: o.id, ref: c.ref, title: c.title, weight: c.weight, quote: c.quote, page: c.page }));
  const owners = o.owners?.length ? o.owners : [o.owner];
  const requirements: Requirement[] = x.requirements.map((r, i) => {
    const { hits } = searchEvidence(r.quote, o.items);
    const good = hits.map((h) => ({ h, s: supportFor(r, h) })).sort((a, b) => b.s - a.s).filter((q) => q.s >= MIN_SUPPORT).slice(0, 2);
    return { id: `${o.id}-r${i + 1}`, opportunity_id: o.id, document_id: docId, ref: r.ref, title: r.title, quote: r.quote, page: r.page, type: r.type, strength: r.strength, owner: owners[i % owners.length], status: good.length ? "in_progress" : "open", section_id: null, evidence_ids: good.map((g) => g.h.chunk.evidence_id), ambiguity: r.ambiguity, classified_by: "rules" };
  });
  const page_limit = x.page_limits.length ? Math.min(...x.page_limits.map((p) => p.value)) : null;
  const sections = outline(o.id, criteria, requirements, page_limit, x.language, o.owner);
  const opportunity: Opportunity = {
    id: o.id, org_id: o.org_id, title: x.title, issuer: x.issuer || "Issuer not stated", country: o.country ?? "", kind: o.kind ?? "rfp",
    deadline: x.deadline?.at ?? null, timezone: x.deadline?.timezone ?? o.timezone ?? "UTC", budget: x.budget || "Not stated", method: x.method || "Not stated",
    stage: "new", source_hash: sha256(squash(text)), language: x.language, page_limit, deadline_confirmed: false, eligibility_confirmed: false, eligibility_failed: false,
    outcome: "pending", outcome_reason: "", summary: "", synthetic: o.synthetic ?? false, created_at: now,
  };
  const document: Doc = { id: docId, opportunity_id: o.id, name: o.name, kind: "source", page_count: o.pages.length, chars: text.length, hash: opportunity.source_hash, language: x.language, flags: x.flags.map((f) => `${f.kind}: ${f.quote}`.slice(0, 390)), uploaded_at: now };
  const pages: Page[] = o.pages.map((p) => ({ id: `${docId}-p${p.number}`, document_id: docId, number: p.number, text: p.text }));
  const key_dates: KeyDate[] = x.key_dates.map((d, i) => ({ id: `${o.id}-d${i + 1}`, opportunity_id: o.id, kind: d.kind, label: d.label, at: d.at, timezone: d.timezone, quote: d.quote, page: d.page }));
  return { opportunities: [opportunity], documents: [document], pages, requirements, criteria, key_dates, sections, sentences: [], extraction: x };
}

/** Drafts one section offline and returns its rows, plus the requirements that change status. */
export function draftSectionRows(section: Section, reqs: Requirement[], items: EvidenceItem[], allow: string[]): { section: Section; sentences: Sentence[]; requirements: Requirement[]; unanswered: string[] } {
  const mine = reqs.filter((r) => section.requirement_ids.includes(r.id));
  const { sentences, unanswered } = draftOffline(section, mine, items, { allow });
  const rows: Sentence[] = sentences.map((s, i) => ({ ...s, id: shortId("sn", `${section.id}|${i}|${s.text}`), section_id: section.id, opportunity_id: section.opportunity_id, order: i + 1 }));
  return { section: { ...section, status: rows.length ? "draft" : "empty" }, sentences: rows, requirements: syncStatus(mine, rows), unanswered };
}
/** A requirement counts as answered when a proven sentence answers it. Confirmed items a person marked stay as they are. */
export function syncStatus(reqs: Requirement[], sentences: Sentence[]): Requirement[] {
  return reqs.map((r) => {
    if (r.status === "not_applicable") return r;
    const mine = sentences.filter((s) => s.requirement_ids.includes(r.id));
    if (!mine.length) return r;
    const status = mine.some((s) => s.proof === "green") && !mine.some((s) => s.proof === "red") ? "answered" : "in_progress";
    return status === r.status ? r : { ...r, status };
  });
}

export type Blocker = { kind: "mandatory" | "unproven" | "expired" | "length" | "form" | "approval" | "confirm" | "eligibility" | "addendum"; title: string; detail: string; href: string };
export type BidView = {
  bid: Opportunity; requirements: Requirement[]; criteria: Criterion[]; sections: Section[]; sentences: Sentence[]; documents: Doc[]; key_dates: KeyDate[];
  readiness: Readiness; blockers: Blocker[]; next: Blocker | null; words: number; maxWords: number; provenShare: number;
};
export const isForm = (r: Pick<Requirement, "quote">) => /\b(?:Form|Annex)\s+[A-Z]{0,3}-?\d{0,2}|ফরম/u.test(r.quote);
export const sectionWords = (sentences: Sentence[], sectionId: string) => sentences.filter((s) => s.section_id === sectionId).reduce((n, s) => n + countWords(s.text), 0);

export function bidView(db: DB, id: string): BidView | null {
  const bid = db.opportunities.find((o) => o.id === id);
  if (!bid) return null;
  const of = <T extends { opportunity_id: string }>(rows: T[]) => rows.filter((r) => r.opportunity_id === id);
  const requirements = of(db.requirements), criteria = of(db.criteria), sections = of(db.sections).sort((a, b) => a.order - b.order);
  const sentences = of(db.sentences).sort((a, b) => a.order - b.order), documents = of(db.documents), key_dates = of(db.key_dates);
  const items = db.evidence_items.filter((e) => e.org_id === bid.org_id);
  const live = requirements.filter((r) => r.status !== "not_applicable");
  const must = live.filter((r) => r.strength === "must");
  const done = must.filter((r) => r.status === "answered");
  const green = sentences.filter((s) => s.proof === "green").length;
  const weight = criteria.reduce((s, c) => s + c.weight, 0);
  const covered = criteria.filter((c) => {
    const mine = sentences.filter((s) => sections.some((x) => x.id === s.section_id && x.criterion_ids.includes(c.id)));
    return mine.length > 0 && mine.filter((s) => s.proof === "green").length / mine.length >= 0.5;
  }).reduce((s, c) => s + c.weight, 0);
  const words = sentences.reduce((n, s) => n + countWords(s.text), 0);
  const maxWords = (bid.page_limit ?? 0) * WORDS_PER_PAGE;
  const formReqs = live.filter((r) => r.type === "format" || isForm(r));
  const lengthOk = !maxWords || words <= maxWords;
  const filled = sections.filter((s) => s.status !== "empty");
  const signed = db.approvals.some((a) => a.opportunity_id === id && a.kind === "signoff");
  const approved = sections.filter((s) => s.status === "approved").length;
  const ready = readiness({
    mandatory: { done: done.length, total: must.length }, sentences: { proven: green, total: sentences.length }, criteria: weight ? covered / weight : 0,
    format: { met: formReqs.filter((r) => r.status === "answered").length + (lengthOk ? 1 : 0), total: formReqs.length + 1 },
    approvals: { given: approved + (signed ? 1 : 0), needed: sections.length + 1 }, eligibilityFailed: bid.eligibility_failed,
  });
  const q = `?bid=${id}`;
  const blockers: Blocker[] = [];
  if (bid.eligibility_failed) blockers.push({ kind: "eligibility", title: "Eligibility failed", detail: "A gate is not met. The bid is a no-bid until it is fixed.", href: `/app/decision${q}` });
  if (!bid.deadline_confirmed || !bid.eligibility_confirmed) blockers.push({ kind: "confirm", title: bid.deadline_confirmed ? "Confirm eligibility" : "Confirm the deadline", detail: "A person must confirm what Promaan read.", href: `/app/intake${q}` });
  for (const r of must.filter((x) => x.status !== "answered")) {
    const blocked = searchEvidence(r.quote, items).blocked.find((b) => supportFor(r, { chunk: { id: "", evidence_id: b.item.id, org_id: "", title: b.item.title, text: b.item.body, class: b.item.class }, item: b.item, score: 0 }) > 0.4);
    if (blocked && isExpired(blocked.item.expires_on)) blockers.push({ kind: "expired", title: `Expired: ${blocked.item.title}`, detail: `Clause ${r.ref} needs it. ${blocked.why}.`, href: `/app/library${q}&item=${blocked.item.id}` });
    else if (isForm(r)) blockers.push({ kind: "form", title: `Form missing: clause ${r.ref}`, detail: r.title, href: `/app/matrix${q}&req=${r.id}` });
    else blockers.push({ kind: "mandatory", title: `Open mandatory item: clause ${r.ref}`, detail: r.title, href: `/app/matrix${q}&req=${r.id}` });
  }
  for (const s of filled) {
    const red = sentences.filter((x) => x.section_id === s.id && x.proof === "red").length;
    if (red) blockers.push({ kind: "unproven", title: `${red} unproven ${red === 1 ? "sentence" : "sentences"}: ${s.title}`, detail: "Add evidence, or change the sentence.", href: `/app/studio${q}&section=${s.id}` });
    if (sectionWords(sentences, s.id) > s.max_words) blockers.push({ kind: "length", title: `Over length: ${s.title}`, detail: `${sectionWords(sentences, s.id)} of ${s.max_words} words`, href: `/app/studio${q}&section=${s.id}` });
    if (s.flagged) blockers.push({ kind: "addendum", title: `Addendum affects: ${s.title}`, detail: "Check this draft against the changed clause.", href: `/app/studio${q}&section=${s.id}` });
  }
  for (const s of sections.filter((x) => x.status !== "approved")) blockers.push({ kind: "approval", title: `Not approved: ${s.title}`, detail: s.status === "empty" ? "No draft yet." : "A reviewer must approve it.", href: s.status === "empty" ? `/app/studio${q}&section=${s.id}` : `/app/review${q}` });
  return { bid, requirements, criteria, sections, sentences, documents, key_dates, readiness: ready, blockers, next: blockers[0] ?? null, words, maxWords, provenShare: sentences.length ? green / sentences.length : 0 };
}

/** Suggested factors for the bid score, from code only. A person can change every one. */
export function suggestFactors(v: BidView, daysLeft: number | null, wins: number, losses: number) {
  const must = v.requirements.filter((r) => r.strength === "must");
  const backed = must.filter((r) => r.evidence_ids.length > 0).length;
  const elig = v.requirements.filter((r) => r.type === "eligibility");
  const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 50);
  const factors = {
    fit: pct(elig.filter((r) => r.evidence_ids.length).length, elig.length), evidence: pct(backed, must.length),
    capacity: daysLeft === null ? 40 : Math.max(0, Math.min(100, Math.round((daysLeft / 28) * 100))), value: v.bid.budget && v.bid.budget !== "Not stated" ? 70 : 50,
    competition: pct(wins, wins + losses),
  };
  return { factors, ...scoreBid(factors, DEFAULT_WEIGHTS) };
}
/** Eligibility gates: each eligibility clause passes, fails or needs a person. */
export function gates(v: BidView, items: EvidenceItem[]): { req: Requirement; state: "pass" | "fail" | "check"; why: string }[] {
  return v.requirements.filter((r) => r.type === "eligibility" && r.strength === "must").map((req) => {
    const { hits, blocked } = searchEvidence(req.quote, items);
    const best = hits.map((h) => ({ h, s: supportFor(req, h) })).sort((a, b) => b.s - a.s)[0];
    const bad = blocked.find((b) => isExpired(b.item.expires_on) && supportFor(req, { chunk: { id: "", evidence_id: "", org_id: "", title: b.item.title, text: b.item.body, class: b.item.class }, item: b.item, score: 0 }) > Math.max(0.4, best?.s ?? 0));
    if (bad) return { req, state: "fail" as const, why: `${bad.item.title} has expired` };
    if (best && best.s >= MIN_SUPPORT) return { req, state: "pass" as const, why: `Backed by ${best.h.item.title}` };
    return { req, state: "check" as const, why: "No evidence found. A person must check this." };
  });
}
