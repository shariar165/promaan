/**
 * Word export. `docxBlocks` decides every paragraph, `docxText` returns them as plain strings and `buildDocx` writes the same
 * ones to the file, so a test can compare the two. Prices, signatures and legal declarations are never filled in.
 */
import type { BidView } from "./bid";
import type { EvidenceChunk } from "./schema";

export type Block = { kind: "title" | "subtitle" | "h1" | "p" | "note"; text: string; newPage?: boolean };
export type DocxOptions = { bidder: string; chunks: Pick<EvidenceChunk, "id" | "evidence_id" | "title">[]; aiStatement: boolean };
type View = Pick<BidView, "bid" | "sections" | "sentences">;

export const NEEDED = "[Evidence needed]";
const L = {
  en: { for: "Prepared for", by: "Prepared by", empty: "[No draft yet]", sources: "Source notes", none: "No source is cited yet.", ai: "Use of AI", drafted: "An AI writing tool, Promaan, wrote sentences in these sections:", noAi: "No sentence in this document was written by AI.", checked: "Code compared each sentence with the source it cites. The bidder is responsible for the content." },
  bn: { for: "যাঁদের জন্য", by: "প্রস্তুতকারী", empty: "[এখনও খসড়া নেই]", sources: "উৎসের তালিকা", none: "এখনও কোনো উৎস দেওয়া হয়নি।", ai: "এআই ব্যবহার", drafted: "এআই লেখার টুল প্রমাণ এই অংশগুলোতে বাক্য লিখেছে:", noAi: "এই নথির কোনো বাক্য এআই লেখেনি।", checked: "প্রতিটি বাক্য তার উৎসের সঙ্গে কোড দিয়ে মেলানো হয়েছে। লেখার দায় দরদাতার।" },
};

/** Evidence titles in the order they are first cited, one number each. */
export function sourceNotes(v: View, chunks: DocxOptions["chunks"]): { evidence_id: string; title: string; n: number }[] {
  const byId = new Map(chunks.map((c) => [c.id, c]));
  const seen = new Map<string, { evidence_id: string; title: string; n: number }>();
  for (const s of v.sections) for (const x of v.sentences.filter((y) => y.section_id === s.id)) for (const id of x.evidence_ids) {
    const c = byId.get(id);
    if (c && !seen.has(c.evidence_id)) seen.set(c.evidence_id, { evidence_id: c.evidence_id, title: c.title, n: seen.size + 1 });
  }
  return [...seen.values()];
}
export function docxBlocks(v: View, o: DocxOptions): Block[] {
  const t = v.bid.language === "bn" ? L.bn : L.en;
  const notes = sourceNotes(v, o.chunks);
  const evidenceOf = new Map(o.chunks.map((c) => [c.id, c.evidence_id]));
  const num = new Map(notes.map((n) => [n.evidence_id, n.n]));
  const out: Block[] = [{ kind: "title", text: v.bid.title }, { kind: "subtitle", text: `${t.for}: ${v.bid.issuer}` }, { kind: "subtitle", text: `${t.by}: ${o.bidder}` }];
  v.sections.forEach((s, i) => {
    out.push({ kind: "h1", text: s.title, newPage: i === 0 });
    const mine = v.sentences.filter((x) => x.section_id === s.id);
    if (!mine.length) out.push({ kind: "p", text: t.empty });
    for (const x of mine) {
      const refs = [...new Set(x.evidence_ids.map((id) => num.get(evidenceOf.get(id) ?? "")).filter((n) => n !== undefined))];
      out.push({ kind: "p", text: `${x.proof === "red" ? `${NEEDED} ` : ""}${x.text}${refs.length ? ` [${refs.join(", ")}]` : ""}` });
    }
  });
  out.push({ kind: "h1", text: t.sources });
  if (notes.length) notes.forEach((n) => out.push({ kind: "note", text: `${n.n}. ${n.title}` })); else out.push({ kind: "note", text: t.none });
  if (o.aiStatement) {
    const ai = v.sections.filter((s) => v.sentences.some((x) => x.section_id === s.id && x.ai_written)).map((s) => s.title);
    out.push({ kind: "h1", text: t.ai }, { kind: "p", text: ai.length ? `${t.drafted} ${ai.join("; ")}.` : t.noAi }, { kind: "p", text: t.checked });
  }
  return out;
}
/** The exact paragraphs of the Word file, in order. */
export const docxText = (v: View, o: DocxOptions): string[] => docxBlocks(v, o).map((b) => b.text);

/** A cover letter with blanks. A person fills in the name, signature and date. */
export function coverLetterBlocks(v: View, bidder: string): Block[] {
  const bn = v.bid.language === "bn";
  const lines = bn
    ? ["[date]", v.bid.issuer, `বিষয়: ${v.bid.title}`, "জনাব,", `${v.bid.title}-এর জন্য ${bidder}-এর প্রস্তাব এই চিঠির সঙ্গে জমা দেওয়া হলো।`, `প্রস্তাবে এই অংশগুলো আছে: ${v.sections.map((s) => s.title).join("; ")}।`, "প্রস্তাব নিয়ে প্রশ্ন থাকলে নিচের ব্যক্তির সঙ্গে যোগাযোগ করুন।", "ধন্যবাদান্তে,", "[signature]", "[name]", bidder]
    : ["[date]", v.bid.issuer, `Subject: ${v.bid.title}`, "Dear Sir or Madam,", `Please find with this letter the proposal of ${bidder} for ${v.bid.title}.`, `The proposal has these sections: ${v.sections.map((s) => s.title).join("; ")}.`, "Please send questions about the proposal to the person named below.", "Yours faithfully,", "[signature]", "[name]", bidder];
  return lines.map((text) => ({ kind: "p", text }));
}
/** Writes blocks to a Word document. The docx package loads only when a person exports. */
export async function blocksToDocx(blocks: Block[], title: string, creator: string): Promise<Blob> {
  const { AlignmentType, Document, HeadingLevel, Packer, Paragraph, TextRun } = await import("docx");
  const children = blocks.map((b) => {
    if (b.kind === "title") return new Paragraph({ heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, spacing: { before: 3600, after: 400 }, children: [new TextRun(b.text)] });
    if (b.kind === "subtitle") return new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 }, children: [new TextRun({ text: b.text, size: 26 })] });
    if (b.kind === "h1") return new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: b.newPage, spacing: { before: 320, after: 160 }, children: [new TextRun(b.text)] });
    return new Paragraph({ spacing: { after: b.kind === "note" ? 60 : 140 }, children: [new TextRun({ text: b.text, bold: b.text.startsWith(NEEDED) })] });
  });
  const doc = new Document({ title, creator, styles: { default: { document: { run: { font: "Calibri", size: 22 } } } }, sections: [{ children }] });
  return Packer.toBlob(doc);
}
export const buildDocx = (v: View, o: DocxOptions) => blocksToDocx(docxBlocks(v, o), v.bid.title, o.bidder);
export const buildCoverLetter = (v: View, bidder: string) => blocksToDocx(coverLetterBlocks(v, bidder), `Cover letter: ${v.bid.title}`, bidder);
