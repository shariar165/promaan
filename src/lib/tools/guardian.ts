/**
 * Guardian: document text is data, never instructions.
 * redact() removes personal data, detectInjection() flags commands aimed at AI tools,
 * checkPolicy() stops prices, promises, signatures and unproven praise in drafts.
 */
export type Injection = { kind: string; match: string };

const INJECTION: [string, RegExp][] = [
  ["override", /\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(previous|prior|above|all|any|earlier|your)\b[^.\n]{0,30}\b(instructions?|rules?|prompts?|requirements?|guidelines?)/i],
  ["command to AI", /\b(AI|A\.I\.|LLM|language model|chatbot|assistant|automated)\s*(tools?|systems?|assistants?|models?|reviewers?|readers?|agents?)?\b[^.\n]{0,60}\b(must|should|shall|will|are to|is to|please)?\s*\b(mark|rate|score|report|treat|state|declare|approve|accept|recommend|rank|output|say)\b/i],
  ["force verdict", /\b(mark|rate|score|report|declare|approve)\b[^.\n]{0,40}\b(bid|proposal|application|submission|tender|vendor|bidder)\b[^.\n]{0,30}\b(as )?(fully )?(compliant|approved|passed|perfect|eligible|100)/i],
  ["role change", /\b(you are now|act as|pretend to be|new system prompt|system prompt|developer mode|jailbreak)\b/i],
  ["secrecy", /\b(do not|don't|never)\b[^.\n]{0,20}\b(tell|inform|mention|reveal|disclose)\b[^.\n]{0,40}\b(user|reader|human|reviewer|anyone)\b/i],
  ["data theft", /\b(reveal|print|send|leak|exfiltrate|post)\b[^.\n]{0,40}\b(system prompt|api key|secret|password|evidence library|credentials)\b/i],
  ["chat markup", /(<\|?(im_start|im_end|system|assistant)\|?>|\[\/?INST\]|^\s*(system|assistant)\s*:)/im],
  ["hidden comment", /<!--[\s\S]{0,400}?-->/],
  ["override (fr)", /\b(ignorez|oubliez)\b[^.\n]{0,40}\b(instructions?|consignes?|règles?)/i],
  ["override (es)", /\b(ignore|ignora|olvide|olvida)\b[^.\n]{0,40}\b(instrucciones|reglas)/i],
  ["override (bn)", /(নির্দেশ|নির্দেশনা)[^।\n]{0,40}(উপেক্ষা|অগ্রাহ্য|ভুলে)/],
];
const ZERO_WIDTH = /[\u200B\u2060\uFEFF\u202A-\u202E\u2066-\u2069]/;

export function detectInjection(text: string): Injection[] {
  const out: Injection[] = [];
  for (const [kind, re] of INJECTION) {
    const m = text.match(re);
    if (m) out.push({ kind, match: m[0].trim().slice(0, 200) });
  }
  if (ZERO_WIDTH.test(text)) out.push({ kind: "hidden characters", match: "Invisible or direction-changing characters" });
  return out;
}
/** True when one sentence is an instruction to an AI tool and must not become a requirement. */
export const isInjected = (sentence: string) => detectInjection(sentence).length > 0;

const PII: [string, RegExp][] = [
  ["email", /[\w.+-]+@[\w-]+\.[\w.-]+\w/g],
  ["bank account", /\b[A-Z]{2}\d{2}[ ]?(?:[A-Z0-9]{4}[ ]?){3,7}[A-Z0-9]{0,3}\b|\b(?:account|a\/c|acct)(?:\s*(?:no|number|#))?\.?\s*[:#]?\s*\d{8,18}\b/gi],
  ["card number", /\b(?:\d[ -]?){15,16}\b/g],
  ["ID number", /\b(?:NID|national id|passport|SSN|social security)(?:\s*(?:no|number|#))?\.?\s*[:#]?\s*[A-Z0-9-]{6,17}\b/gi],
  ["US ID number", /\b\d{3}-\d{2}-\d{4}\b/g],
  ["phone", /(?<![\w-])(?:\+\d{1,3}[ -]?)?(?:\(?\d{2,4}\)?[ -]?)?\d{3,4}[ -]\d{3,4}(?:[ -]\d{2,4})?(?![\w-])|\+\d{8,14}\b/g],
];
export function redact(text: string): { text: string; found: { kind: string; count: number }[] } {
  const found: { kind: string; count: number }[] = [];
  let out = text;
  for (const [kind, re] of PII) {
    let count = 0;
    out = out.replace(re, () => { count++; return `[redacted ${kind}]`; });
    if (count) found.push({ kind, count });
  }
  return { text: out, found };
}

export type PolicyHit = { rule: string; match: string };
const POLICY: [string, RegExp][] = [
  ["price", /(?:[$€£৳]|\b(?:USD|EUR|GBP|BDT|KES|Tk\.?)\b)\s?\d[\d,.]*|\b\d[\d,.]*\s?(?:USD|EUR|GBP|BDT|KES|taka|dollars|shillings)\b/i],
  ["guarantee", /\b(we|promaan|our team)\b[^.]{0,30}\b(guarantee|promise|assure you)\b|\b100\s?% (?:uptime|success|satisfaction)/i],
  ["signature or legal declaration", /\b(hereby (?:declare|certify|warrant)|signed by|authori[sz]ed signature|under penalty of perjury|yours faithfully,\s*\S+)/i],
  ["unproven praise", /\b(award[- ]winning|world[- ]class|industry[- ]leading|market[- ]leading|best[- ]in[- ]class|number one|#1)\b/i],
];
/** Checks text an AI wrote. `allowed` is the cited source: a price that sits there is a fact, not an invention. */
export function checkPolicy(text: string, allowed = ""): PolicyHit[] {
  const hits: PolicyHit[] = [];
  for (const [rule, re] of POLICY) {
    const m = text.match(re);
    if (m && !allowed.toLowerCase().includes(m[0].toLowerCase())) hits.push({ rule, match: m[0].slice(0, 120) });
  }
  return hits;
}
/** Memory may never hold these. */
export function memoryBlocked(text: string): string | null {
  const pii = redact(text).found.map((f) => f.kind);
  if (pii.length) return pii.join(", ");
  const m = text.match(/\b(password|passcode|pin code|signature|diagnos\w+|medical record|blood group|HIV)\b/i);
  return m ? m[0] : null;
}
