/**
 * Extractor: plain code finds what a document requires. The model never adds a requirement.
 * Works on pages of text; every item keeps its page number and its exact quote.
 */
import type { Lang, ReqType, Strength } from "../schema";
import { nowMs, zonedToUtc } from "../time";
import { detectInjection } from "./guardian";
import { MONTHS, contentStems, normDigits, splitSentences, squash } from "./words";

export type PageText = { number: number; text: string };
export type Found = { quote: string; page: number };
export type ExtractedReq = { ref: string; title: string; quote: string; page: number; type: ReqType; strength: Strength; ambiguity: string | null };
export type ExtractedDate = Found & { kind: "deadline" | "questions" | "event" | "start"; label: string; at: string; timezone: string; zone_given: boolean };
export type Conflict = { topic: string; detail: string; sources: Found[] };
export type Extraction = {
  language: Lang;
  no_text: boolean;
  title: string;
  issuer: string;
  budget: string;
  method: string;
  deadline: ExtractedDate | null;
  key_dates: ExtractedDate[];
  page_limits: (Found & { value: number })[];
  forms: (Found & { name: string })[];
  certificates: (Found & { name: string })[];
  criteria: (Found & { ref: string; title: string; weight: number })[];
  requirements: ExtractedReq[];
  conflicts: Conflict[];
  flags: (Found & { kind: string })[];
  dropped: { quote: string; reason: string }[];
};

/** Quote check: a requirement counts only when its quote stands word for word in the source page. */
export function quoteCheck(quote: string, source: string): boolean {
  const q = squash(quote);
  return q.length >= 8 && squash(source).includes(q);
}

export function detectLanguage(text: string): Lang {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const bn = text.match(/[\u0980-\u09FF]/g)?.length ?? 0;
  if (letters && bn / letters > 0.3) return "bn";
  const words = text.toLowerCase().match(/[\p{L}]+/gu) ?? [];
  const share = (list: string) => { const s = new Set(list.split(" ")); return words.filter((w) => s.has(w)).length / (words.length || 1); };
  const fr = share("le la les des du et est dans pour une sur doit doivent aux que qui par avec");
  const es = share("el los las y es en para una del debe deben que con por se al su como");
  const en = share("the of and to in for is must be with by on that are will shall");
  return fr > en && fr >= es ? "fr" : es > en ? "es" : "en";
}

const MUST = /\b(must|shall|(?:is|are) required to|(?:is|are) required|(?:is|are) mandatory|will be rejected|will not be (?:considered|accepted|opened)|no later than)\b|অবশ্যই|বাধ্যতামূলক|আবশ্যক|(?:করতে|দিতে|থাকতে|হতে|রাখতে|নিতে|মানতে|চলতে) হবে|পারবে(?:ন)? না|\b(doit|doivent|devra|devront|obligatoires?|(?:est|sont) tenue?s? de|exigée?s?|debe|deben|deberá|deberán|obligatori[oa]s?|se requiere|tendrán? que)\b/iu;
const SHOULD = /\b(should|(?:is|are) expected to|(?:is|are) encouraged to|(?:is|are) recommended|preferred|preference will be given)\b|উচিত|বাঞ্ছনীয়|প্রত্যাশিত|অগ্রাধিকার|\b(devrait|devraient|il est recommandé|souhaitée?s?|debería|deberían|se recomienda|se espera)\b/iu;
const MAY = /\b(may|optional|(?:is|are) welcome to)\b|পারবেন(?! না)|পারবে(?!ন? না)|পারেন|ঐচ্ছিক|\b(peut|peuvent|pourra|pourront|facultati(?:f|ve)|puede|pueden|podrá|podrán|opcional)\b/iu;
/** Sentences about what the issuer does are not duties of the bidder. */
const ISSUER_SUBJECT = /^(?:\d[\d.]*\s+)?(?:the\s+)?(?:authority|directorate|city|fund|purchaser|bank|issuer|employer|client|department|council|secretariat|(?:evaluation |review |selection )?(?:committee|panel)|we|organi[sz]ers?|judges?)\b[^.]{0,40}\b(?:will|shall|may|must|reserves?|should|can)\b/i;
const BIDDER = /\b(bidders?|applicants?|proposers?|offerors?|vendors?|suppliers?|contractors?|entrants?|proposals?|applications?|bids?|entr(?:y|ies))\b[^.]{0,30}\b(must|shall|should|may|(?:is|are) required)\b/i;

export function strengthOf(s: string): Strength | null {
  if (MUST.test(s)) return "must";
  if (SHOULD.test(s)) return "should";
  if (MAY.test(s)) return "may";
  return null;
}
const RULES: [ReqType, RegExp][] = [
  ["format", /(?:\b(?:pages?|words?|characters)\b[^.]{0,60}\b(?:exceed|more than|maximum|limit)|(?:exceed|more than|maximum(?: of)?|limited to|between)\b[^.]{0,40}\b(?:pages?|words?|characters)\b)|\b(font|margins?|line spacing|A4|letter-size|searchable PDF|single PDF|file size|megabytes|MB|template|written in (?:English|Bangla|French|Spanish|Kiswahili))\b|পৃষ্ঠার বেশি|ফন্ট|\b(police de caractères|marges?|páginas como máximo|tipo de letra)\b/iu],
  ["submission", /\b(submitted|submit (?:the|its|their|your|one|two|all|bids?|proposals?|applications?)|submission|uploaded?|portal|sealed|envelopes?|hard cop(?:y|ies)|late (?:bids?|proposals?|applications?)|deadline|closing date|written questions|questions (?:must|may|should)|e-?mailed|links?)\b|জমা দিতে|দাখিল|পোর্টালে|\b(soumis(?:es?)?|dépôt|remis(?:es)?|presentarse|presentada|entrega)\b/iu],
  ["eligibility", /\b(eligib\w*|registered|registration|licen[cs]ed?|legal entity|501\(c\)|years? (?:of|in) (?:experience|operation|business)|turnover|annual (?:budget|revenue)|debarred|tax (?:clearance|identification|exempt)|suspended|completed at least|good standing|individual entry|entered? (?:alone|individually))\b|ট্রেড লাইসেন্স|নিবন্ধিত|আয়কর|বছরের অভিজ্ঞতা|\b(éligib\w*|immatricul\w*|elegib\w*|inscrit[oa]s?|registrad[oa]s?)\b/iu],
  ["contract", /\b(contract(?:ual)?|liabilit\w+|indemnif\w+|insurance|warrant(?:y|ies)|payments?|invoices?|liquidated|intellectual property|terminat\w+|performance security|source code|sub-?contract\w*|disbursements?|audit rights|own(?:s|ership)\b[^.]{0,20}\bdata)\b|চুক্তি|ওয়ারেন্টি|\b(contrat|contrato|garantie|garantía)\b/iu],
  ["scored", /\b(describe|demonstrate|explain|methodology|approach|work ?plan|show how|outline|points|scored|set out|propose[sd]?|evidence of results|logical framework|curriculum|sustainab\w+)\b|বর্ণনা|পদ্ধতি|কর্মপরিকল্পনা|\b(décrire|démarche|méthodologie|describir|metodología)\b/iu],
];
const HEADINGS: [ReqType, RegExp][] = [
  ["eligibility", /\b(eligib\w*|qualif\w*|who (?:can|may) apply|éligib\w*|requisitos)\b|যোগ্যতা/iu],
  ["contract", /\b(contract (?:terms|conditions)|(?:grant|general|special) conditions|terms and conditions|condiciones)\b|চুক্তির শর্ত/iu],
];
/** Rules read the clause without its bracketed form names, then use the section heading as context. */
export function classifyRequirement(quote: string, strength: Strength, heading = ""): ReqType {
  for (const [type, re] of HEADINGS) if (re.test(heading)) return type;
  const plain = quote.replace(/\([^)]*\)/g, " ");
  if (/\b(?:Form|Annex)\s+[A-Z]{0,3}-?\d/.test(plain) && strength === "must" && !/template/i.test(plain)) return "mandatory";
  for (const [type, re] of RULES) if (re.test(plain)) return type;
  return strength === "must" ? "mandatory" : "scored";
}
const VAGUE = /\b(adequate|appropriate|reasonable|sufficient|as needed|where possible|if applicable|suitable|timely|regularly|to be (?:confirmed|determined|announced)|TBD|TBC|as soon as possible)\b|উপযুক্ত|পর্যাপ্ত|\b(adéquat\w*|suffisant\w*|adecuad\w*|suficiente)\b/iu;

export function shortTitle(quote: string): string {
  let t = squash(quote).replace(/^\d[\d.]*\s+/, "").replace(/^(?:the |each |all |every |any )?(?:lead )?(?:bidders?|applicants?|proposers?|offerors?|vendors?|contractors?|entrants?|proposals?|applications?|bids?)\s+(?:must|shall|should|may|is required to|are required to)\s+/i, "");
  t = t.replace(/[.;:।]+$/, "");
  const words = t.split(" ");
  t = words.slice(0, 9).join(" ").replace(/[,;:]$/, "").replace(/\s(?:and|or|of|the|a|an|to|in|with|for|by|at|from)$/i, "");
  return (t.charAt(0).toUpperCase() + t.slice(1) + (words.length > 9 ? "…" : "")).slice(0, 150);
}

type Clause = { ref: string; text: string; page: number; heading: string };
/** Splits a page into numbered clauses. PDF text often loses line breaks, so numbers inside a line also start a clause. */
export function toClauses(pages: PageText[]): Clause[] {
  const out: Clause[] = [];
  let heading = "";
  for (const p of pages) {
    const text = p.text.replace(/\r/g, "").replace(/([.;:।)])[ \t]+((?:\d{1,2}|[০-৯]{1,2})(?:\.(?:\d{1,2}|[০-৯]{1,2})){1,3})[ \t]+(?=[\p{Lu}\p{Lo}])/gu, "$1\n$2 ");
    let cur: Clause | null = null;
    for (const raw of text.split("\n")) {
      const line = raw.trim();
      if (!line) { cur = null; continue; }
      const m = line.match(/^((?:[0-9০-৯]{1,2})(?:\.[0-9০-৯]{1,2}){0,3}|[A-Z]{1,3}-?\d{1,3}|\([a-z0-9]{1,3}\)|[-•*])[.)]?\s+(.*)$/u);
      if (m) {
        if (/^[0-9০-৯]{1,2}$/.test(m[1]) && m[2].length < 70 && !strengthOf(m[2])) heading = m[2];
        cur = { ref: normDigits(m[1]).replace(/^[-•*]$/, ""), text: m[2], page: p.number, heading };
        out.push(cur);
      } else if (cur) cur.text += ` ${line}`;
      else { cur = { ref: "", text: line, page: p.number, heading }; out.push(cur); }
    }
  }
  return out;
}

const ZONES: [RegExp, string][] = [
  [/\b(dhaka|bangladesh)\b|ঢাকা|বাংলাদেশ সময়/iu, "Asia/Dhaka"], [/\b(nairobi|kenya|EAT|east africa)\b/i, "Africa/Nairobi"], [/\b(New York|[Ee]astern(?: [Ss]tandard)? [Tt]ime|EST|EDT|ET)\b/, "America/New_York"],
  [/\b(central time|chicago|CST)\b/i, "America/Chicago"], [/\b(pacific time|los angeles|PST)\b/i, "America/Los_Angeles"], [/\b(london|GMT)\b/, "Europe/London"], [/\bUTC\b/, "UTC"],
  [/\b(paris|geneva|brussels|CET)\b/i, "Europe/Paris"], [/\bmadrid\b/i, "Europe/Madrid"], [/\b(delhi|IST|india)\b/, "Asia/Kolkata"], [/\bmanila\b/i, "Asia/Manila"], [/\bdakar\b/i, "Africa/Dakar"], [/\b(bogot[aá]|lima)\b/i, "America/Bogota"],
];
export const zonesIn = (s: string) => ZONES.filter(([re]) => re.test(s)).map(([, z]) => z);
const MONTH_RE = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");
export function datesIn(input: string): { y: number; m: number; d: number; h: number; min: number; time_given: boolean; ambiguous: boolean }[] {
  const s = normDigits(input.normalize("NFC"));
  const out: { y: number; m: number; d: number; i: number; ambiguous: boolean }[] = [];
  const mon = (x: string) => MONTHS[x.toLowerCase()];
  for (const m of s.matchAll(new RegExp(`(\\d{1,2})(?:st|nd|rd|th|er)?\\s+(?:of |de )?(${MONTH_RE})\\.?,?\\s+(?:de |del )?(\\d{4})`, "giu"))) out.push({ d: +m[1], m: mon(m[2]), y: +m[3], i: m.index, ambiguous: false });
  for (const m of s.matchAll(new RegExp(`(${MONTH_RE})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})`, "giu"))) if (!out.some((o) => Math.abs(o.i - m.index) < 14)) out.push({ d: +m[2], m: mon(m[1]), y: +m[3], i: m.index, ambiguous: false });
  for (const m of s.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) out.push({ y: +m[1], m: +m[2], d: +m[3], i: m.index, ambiguous: false });
  for (const m of s.matchAll(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/g)) { const a = +m[1], b = +m[2]; out.push(b > 12 ? { d: b, m: a, y: +m[3], i: m.index, ambiguous: false } : { d: a, m: b, y: +m[3], i: m.index, ambiguous: a <= 12 && a !== b }); }
  const t = s.match(/\b(\d{1,2})[:.h](\d{2})\s*(am|pm|a\.m\.|p\.m\.)?|\b(\d{1,2})\s*(am|pm|a\.m\.|p\.m\.)|(?:বিকাল|বিকেল|দুপুর|সকাল)\s*(\d{1,2})(?:[:.](\d{2}))?/iu);
  let h = 23, min = 59;
  if (t) {
    h = +(t[1] ?? t[4] ?? t[6]); min = +(t[2] ?? t[7] ?? 0);
    const ap = (t[3] ?? t[5] ?? "").toLowerCase();
    if ((ap.startsWith("p") || /বিকাল|বিকেল|দুপুর/.test(t[0])) && h < 12) h += 12;
    if (ap.startsWith("a") && h === 12) h = 0;
  }
  return out.filter((o) => o.m >= 1 && o.m <= 12 && o.d >= 1 && o.d <= 31).sort((a, b) => a.i - b.i).map(({ y, m, d, ambiguous }) => ({ y, m, d, h, min, time_given: !!t, ambiguous }));
}

const MONEY = /(?:(?:USD|EUR|GBP|BDT|KES|Tk\.?|US\$|[$€£৳])\s?[\d০-৯][\d০-৯,.]*(?:\s?(?:million|crore|lakh))?|[\d০-৯][\d০-৯,.]*\s?(?:million |crore |lakh )?(?:USD|EUR|GBP|BDT|KES|taka|dollars|shillings|টাকা|লক্ষ টাকা|euros))/iu;
const field = (all: string, re: RegExp) => { const m = all.match(re); return m ? squash(m[1]).replace(/[.;]+$/, "").slice(0, 160) : ""; };

export function extractDocument(pages: PageText[], opts: { timezone?: string } = {}): Extraction {
  const all = pages.map((p) => p.text).join("\n\n");
  const language = detectLanguage(all);
  const empty = squash(all).length < 40;
  const flags: Extraction["flags"] = [];
  const dropped: Extraction["dropped"] = [];
  const requirements: ExtractedReq[] = [];
  const criteria: Extraction["criteria"] = [];
  const key_dates: ExtractedDate[] = [];
  const page_limits: Extraction["page_limits"] = [];
  const forms: Extraction["forms"] = [];
  const certificates: Extraction["certificates"] = [];
  const conflicts: Conflict[] = [];
  const docZones = [...new Set(pages.flatMap((p) => p.text.split(/\n/).filter((l) => /\b(time|hrs|hours|\d{1,2}[:.]\d{2}|am|pm)\b|সময়|টা/iu.test(l)).flatMap(zonesIn)))];
  const defaultZone = opts.timezone ?? docZones[0] ?? "UTC";
  let budget = "", method = "";
  const deadlines: ExtractedDate[] = [];

  for (const c of toClauses(pages)) {
    const crit = c.text.length < 260 && c.text.match(/^(.{4,110}?)\s*(?:[:–(]|\s-\s)\s*([\d০-৯]{1,3})\s*(?:points?|marks?|%|per cent|নম্বর|puntos)(?!\w)/iu);
    if (crit && !/\b(at least|minimum|more than|less than)\b/i.test(crit[1])) {
      criteria.push({ ref: c.ref, title: squash(crit[1]), weight: Number(normDigits(crit[2])), quote: squash(c.text), page: c.page });
      continue;
    }
    const sentences = splitSentences(c.text);
    let n = 0;
    for (const s of sentences) {
      const hit = detectInjection(s);
      if (hit.length) { flags.push({ kind: hit[0].kind, quote: s, page: c.page }); dropped.push({ quote: s, reason: "Instruction aimed at AI tools: flagged, not followed" }); continue; }
      const dates = datesIn(s);
      const zones = zonesIn(s);
      if (dates.length) {
        const d = dates[0];
        const isQ = /\b(questions?|clarifications?|enquir\w+)\b|প্রশ্ন|\b(preguntas|consultas)\b/iu.test(s);
        const isDeadline = !isQ && /\b(deadline|closing|no later than|must (?:be received|reach)|due|on or before|by \d|date limite|fecha límite|antes del|au plus tard)\b|শেষ সময়|সর্বশেষ|মধ্যে/iu.test(s) && !/\b(start|award|visit|conference|meeting|briefing|completed? by|expires?)\b/i.test(s);
        const zone = zones[0] ?? defaultZone;
        const row: ExtractedDate = { kind: isQ ? "questions" : isDeadline ? "deadline" : /\b(start|begin|commence)/i.test(s) ? "start" : "event", label: shortTitle(s), at: zonedToUtc(d.y, d.m, d.d, d.h, d.min, zone), timezone: zone, zone_given: zones.length > 0, quote: s, page: c.page };
        if (d.time_given || isQ || isDeadline || row.kind !== "event") { key_dates.push(row); if (isDeadline) deadlines.push(row); }
        if (d.ambiguous) conflicts.push({ topic: "Date format", detail: "The day and month can be read two ways.", sources: [{ quote: s, page: c.page }] });
      }
      const limit = normDigits(s).match(/(?:exceed|more than|maximum(?: of)?|limit(?:ed)? (?:of|is|to)|within|sobrepasar|dépasser|superar)\s+(?:is\s+)?(\d{1,3})\s*(?:A4 |numbered )?(?:pages?|páginas)|(\d{1,3})\s*(?:A4 )?(?:pages?|páginas)\s*(?:maximum|limit|or fewer|como máximo)|(\d{1,3})\s*পৃষ্ঠার বেশি/iu);
      if (limit) page_limits.push({ value: Number(limit[1] ?? limit[2] ?? limit[3]), quote: s, page: c.page });
      for (const f of s.matchAll(/\b(?:Form|Annex|Formulaire|Formulario)\s+[A-Z]{0,3}-?\d{0,2}[A-Z]?\b(?:\s*\([^)]{3,60}\))?|ফরম\s*[০-৯\d]+/gu)) {
        const name = squash(f[0]);
        const key = name.replace(/\s*\(.*/, "");
        if (/\d|[A-Z]$/.test(normDigits(key)) && !forms.some((x) => x.name.replace(/\s*\(.*/, "") === key)) forms.push({ name, quote: s, page: c.page });
      }
      for (const f of s.matchAll(/\bISO(?:\/IEC)?\s?\d{4,5}(?::\d{4})?|\b(?:tax clearance|trade licen[cs]e|registration|audited)\s*(?:certificate|accounts|statements)?/gi)) {
        const name = squash(f[0]);
        if (!certificates.some((x) => x.name.toLowerCase() === name.toLowerCase())) certificates.push({ name, quote: s, page: c.page });
      }
      if (!budget && /\b(budget|ceiling|estimated (?:cost|value)|maximum (?:grant|award)|grants? of|not[- ]to[- ]exceed|montant|presupuesto)\b|বাজেট|প্রাক্কলিত|মূল্য/iu.test(s)) { const m = s.match(MONEY); if (m) budget = squash(m[0]).replace(/[.,]$/, ""); }
      const strength = strengthOf(s);
      if (!strength) continue;
      if (ISSUER_SUBJECT.test(s) && !BIDDER.test(s)) { dropped.push({ quote: s, reason: "Describes what the issuer does, not the bidder" }); continue; }
      if (!quoteCheck(s, pages.find((p) => p.number === c.page)?.text ?? "")) { dropped.push({ quote: s, reason: "Quote not found word for word in the source" }); continue; }
      const type = classifyRequirement(s, strength, c.heading);
      if (!method && type === "submission" && /\b(portal|e-?mail|sealed|online|hand)\b|পোর্টাল/iu.test(s)) method = s.slice(0, 290);
      const vague = s.match(VAGUE);
      n++;
      requirements.push({ ref: (c.ref || `p${c.page}.${requirements.length + 1}`) + (n > 1 ? String.fromCharCode(96 + n) : ""), title: shortTitle(s), quote: s, page: c.page, type, strength, ambiguity: vague ? `“${vague[0]}” has no measure. Ask the issuer what counts.` : null });
    }
  }

  const limits = [...new Set(page_limits.map((p) => p.value))];
  if (limits.length > 1) conflicts.push({ topic: "Page limit", detail: `The document gives ${limits.join(" and ")} pages. Work to ${Math.min(...limits)} until the issuer answers.`, sources: page_limits.map(({ quote, page }) => ({ quote, page })) });
  const dl = [...new Map(deadlines.map((d) => [d.at, d])).values()];
  if (dl.length > 1) conflicts.push({ topic: "Deadline", detail: "The document gives more than one deadline. Work to the earliest until the issuer answers.", sources: dl.map(({ quote, page }) => ({ quote, page })) });
  const timeZones = [...new Set(deadlines.filter((d) => d.zone_given).map((d) => d.timezone))];
  if (timeZones.length > 1 || docZones.length > 1) conflicts.push({ topic: "Time zone", detail: `Times are given in ${[...new Set([...timeZones, ...docZones])].join(" and ")}. Confirm which one rules.`, sources: deadlines.map(({ quote, page }) => ({ quote, page })) });
  const deadline = dl.sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0] ?? null;
  if (!empty && !deadline) conflicts.push({ topic: "Deadline", detail: "No deadline found. Enter it by hand and confirm it with the issuer.", sources: [] });
  if (deadline && Date.parse(deadline.at) < nowMs()) conflicts.push({ topic: "Deadline", detail: "The deadline has already passed.", sources: [{ quote: deadline.quote, page: deadline.page }] });
  if (deadline && !deadline.zone_given) conflicts.push({ topic: "Time zone", detail: "The deadline gives no time zone. Ask the issuer which one rules.", sources: [{ quote: deadline.quote, page: deadline.page }] });
  const sum = criteria.reduce((s, c) => s + c.weight, 0);
  if (criteria.length > 1 && sum !== 100) conflicts.push({ topic: "Criteria weights", detail: `The weights add up to ${sum}, not 100.`, sources: criteria.map(({ quote, page }) => ({ quote, page })) });
  // Whole-page scan catches commands hidden in comments or split over lines.
  for (const p of pages) for (const h of detectInjection(p.text)) if (!flags.some((f) => f.page === p.number)) flags.push({ kind: h.kind, quote: h.match, page: p.number });

  const firstLine = (all.split("\n").map((l) => l.trim()).find((l) => l.length > 6) ?? "Untitled opportunity").slice(0, 160);
  return {
    language, no_text: empty, title: field(all, /(?:^|\n)\s*(?:Title|Project|Tender title|শিরোনাম|Titre|Título)\s*[:：]\s*([^\n]+)/iu) || firstLine,
    issuer: field(all, /(?:Issued by|Issuer|Issuing (?:authority|agency|office)|Purchaser|Funder|Donor|প্রকাশক|আহ্বানকারী|Émetteur|Entidad)\s*[:：]\s*([^\n]+)/iu),
    budget, method, deadline, key_dates, page_limits, forms, certificates, criteria, requirements, conflicts, flags, dropped,
  };
}

/** Compares an addendum with the current list. Matching goes by clause number first, then by shared words. */
export type ReqDiff = { kind: "new" | "changed" | "removed"; ref: string; before: string; after: string; before_id: string | null };
export function diffRequirements(current: { id: string; ref: string; quote: string }[], addendum: { ref: string; quote: string }[], removedRefs: string[] = []): ReqDiff[] {
  const out: ReqDiff[] = [];
  const same = (a: string, b: string) => squash(a).toLowerCase() === squash(b).toLowerCase();
  for (const a of addendum) {
    const hit = current.find((c) => c.ref === a.ref) ?? current.find((c) => { const x = new Set(contentStems(c.quote)), y = contentStems(a.quote); return y.length > 3 && y.filter((w) => x.has(w)).length / y.length > 0.72; });
    if (!hit) out.push({ kind: "new", ref: a.ref, before: "", after: a.quote, before_id: null });
    else if (!same(hit.quote, a.quote)) out.push({ kind: "changed", ref: hit.ref, before: hit.quote, after: a.quote, before_id: hit.id });
  }
  for (const ref of removedRefs) { const hit = current.find((c) => c.ref === ref); if (hit) out.push({ kind: "removed", ref, before: hit.quote, after: "", before_id: hit.id }); }
  return out;
}
/** Clause numbers an addendum deletes, e.g. "Clause 4.6 is deleted". */
export const removedRefs = (text: string) => [...normDigits(text).matchAll(/\bClause\s+(\d+(?:\.\d+)*)\s+(?:is|has been)\s+(?:deleted|removed|withdrawn)/gi)].map((m) => m[1]);
