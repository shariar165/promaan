/** Shared word handling: digits, stems, stop words and a small tender glossary for cross-language search. */
const BN = "০১২৩৪৫৬৭৮৯";
export const normDigits = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN.indexOf(d)));
export const squash = (s: string) => s.replace(/\u00AD/g, "").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\s+/g, " ").trim();

const STOP = new Set(
  ("a an the and or of to in on at by for from with as is are was were be been being it its this that these those we our us you your they their he she his her will shall must should may can could would has have had do does did not no any all each every than then so if when where which who whom into over under per also such more most other between within during after before about against up out only same both own through " +
    "bidder bidders applicant applicants proposer proposers offeror tender proposal application submit provide include required requirement " +
    "এবং ও বা এই সেই করে হবে করতে জন্য থেকে একটি এর তার আমাদের আমরা যে কোনো " +
    "le la les un une des du de et ou en au aux pour par sur dans est sont doit doivent el los las una unos y o para por con es son debe deben").split(/\s+/),
);
export const stem = (w: string) => (w.length > 4 ? w.replace(/(ations?|ingly|ments?|ness|ings?|ies|ied|ers?|ed|es|ly|s)$/i, "") || w : w);
export const rawWords = (s: string) => normDigits(s).toLowerCase().match(/[\p{L}\p{M}\p{N}]+(?:['’][\p{L}]+)?/gu) ?? [];
export const contentStems = (s: string) => rawWords(s).filter((w) => !STOP.has(w) && (w.length > 2 || /\d/.test(w))).map(stem);
export const isStop = (w: string) => STOP.has(w);
export const countWords = (s: string) => rawWords(s).length;

export const MONTHS: Record<string, number> = {};
[
  "january february march april may june july august september october november december",
  "jan feb mar apr may jun jul aug sep oct nov dec",
  "janvier février mars avril mai juin juillet août septembre octobre novembre décembre",
  "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre",
  "জানুয়ারি ফেব্রুয়ারি মার্চ এপ্রিল মে জুন জুলাই আগস্ট সেপ্টেম্বর অক্টোবর নভেম্বর ডিসেম্বর",
].forEach((row) => row.split(" ").forEach((m, i) => (MONTHS[m.normalize("NFC")] = i + 1)));
MONTHS["sept"] = 9;

const NUM_WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
/** Every number in a text as a plain string: digits, Bangla digits, number words, commas removed. */
export function numbersIn(s: string): string[] {
  const t = normDigits(s);
  const out: string[] = [];
  for (const m of t.matchAll(/\d+(?:,\d{2,3})*(?:\.\d+)?/g)) out.push(m[0].replace(/,/g, "").replace(/^0+(?=\d)/, ""));
  for (const w of rawWords(t)) if (NUM_WORDS[w]) out.push(String(NUM_WORDS[w]));
  return out;
}
export const monthsIn = (s: string) => {
  const t = s.normalize("NFC");
  const out = rawWords(t).filter((w) => MONTHS[w] && (w !== "may" || /\bMay\s+\d|\d\s+May\b/.test(t)) && !(w === "mars" && !/\d/.test(t)) && w !== "dec" ).map((w) => MONTHS[w]);
  for (const m of normDigits(t).matchAll(/\b\d{4}-(\d{2})-\d{2}\b/g)) out.push(Number(m[1]));
  return out;
};

const GLOSSARY: Record<string, string> = {
  সফটওয়্যার: "software", অভিজ্ঞতা: "experience project", স্বাস্থ্য: "health", প্রশিক্ষণ: "training", নিরাপত্তা: "security", সনদ: "certificate", নিবন্ধন: "registration", নিবন্ধিত: "registered legal",
  ট্রেড: "trade", লাইসেন্স: "licence", কর: "tax", আয়কর: "tax", ভ্যাট: "tax VAT", প্রকল্প: "project", প্রকল্পের: "project", দল: "team staff", জনবল: "team staff", সহায়তা: "support", তথ্য: "data", ব্যাকআপ: "backup", অভিগম্যতা: "accessibility",
  পদ্ধতি: "method approach", কর্মপরিকল্পনা: "work plan", বাংলা: "bangla", মোবাইল: "mobile offline", ব্যবস্থাপক: "manager", বছরের: "years", পোর্টাল: "portal web", সুরক্ষা: "protection security", সুরক্ষিত: "security data", পরিবর্তনের: "change", হিসাব: "audit trail", ইংরেজি: "english", কর্মীকে: "workers", ব্যক্তিগত: "patient privacy", রক্ষণাবেক্ষণ: "maintenance support",
  expérience: "experience", formation: "training", sécurité: "security", données: "data", santé: "health", équipe: "team", projet: "project", projets: "project", certificat: "certificate", enregistrement: "registration", calendrier: "work plan", logiciel: "software", maintenance: "support",
  experiencia: "experience", capacitación: "training", seguridad: "security", datos: "data", salud: "health", equipo: "team", proyecto: "project", proyectos: "project", certificado: "certificate", registro: "registration", cronograma: "work plan", soporte: "support",
};
/** Adds English search words for known Bangla, French and Spanish tender terms. */
export function expandQuery(q: string): string {
  const extra = (q.normalize("NFC").toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []).flatMap((w) => {
    const hit = GLOSSARY[w] ?? Object.entries(GLOSSARY).find(([k]) => k.length > 3 && w.startsWith(k))?.[1];
    return hit ? [hit] : [];
  });
  return extra.length ? `${q} ${extra.join(" ")}` : q;
}
/** Splits text into sentences without breaking on "No. 5" or "e.g.". */
export function splitSentences(t: string): string[] {
  const parts = t.split(/(?<=[.!?।])\s+(?=[\p{Lu}\p{Lo}¿¡"“(\d])/u);
  const out: string[] = [];
  for (const p of parts) {
    if (out.length && /\b(?:No|Nos|e\.g|i\.e|Ltd|Dr|Mr|Ms|Mrs|St|Inc|vs|approx|Art|Tk)\.$/.test(out[out.length - 1])) out[out.length - 1] += ` ${p}`;
    else if (p.trim()) out.push(p.trim());
  }
  return out;
}
