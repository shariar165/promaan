/** Reads PDF, DOCX and TXT files inside the browser. The file itself never leaves the device. */
import type { PageText } from "./tools/extract";

export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_PAGES = 150;
const PAGE_CHARS = 3000;
export type ReadProblem = "size" | "pages" | "type" | "scanned" | "empty" | "broken";
export class ReadError extends Error {
  constructor(public problem: ReadProblem) { super(problem); }
}

/** Cuts one very long paragraph at line ends, then at sentence ends, then at a space. */
function cutLong(para: string, size: number): string[] {
  const out: string[] = [];
  let buf = "";
  for (const bit of para.split(/(?<=\n)|(?<=[.!?।]\s)/)) {
    if (buf && buf.length + bit.length > size) { out.push(buf); buf = ""; }
    buf += bit;
    while (buf.length > size * 2) { const at = buf.lastIndexOf(" ", size); const cut = at > 0 ? at : size; out.push(buf.slice(0, cut)); buf = buf.slice(cut); }
  }
  if (buf.trim()) out.push(buf);
  return out;
}
/** Plain text has no pages: form feeds count as page ends, otherwise about 3,000 characters at a paragraph break. */
export function splitPages(text: string, size = PAGE_CHARS): PageText[] {
  const out: string[] = [];
  for (const sheet of text.replace(/\r\n?/g, "\n").split("\f")) {
    let buf = "";
    for (const para of sheet.split(/\n[ \t]*\n+/)) {
      const parts = para.length > size * 1.5 ? cutLong(para, size) : [para];
      for (const part of parts) {
        if (buf && buf.length + part.length > size) { out.push(buf); buf = ""; }
        buf = buf ? `${buf}\n\n${part}` : part;
      }
    }
    if (buf.trim()) out.push(buf);
  }
  return out.map((t, i) => ({ number: i + 1, text: t.trim() }));
}
/** Throws a ReadError with a plain problem code; the page turns it into words. */
export function checkPages(pages: PageText[], scannedLikely = false): PageText[] {
  if (pages.length > MAX_PAGES) throw new ReadError("pages");
  const letters = pages.reduce((n, p) => n + (p.text.match(/[\p{L}\p{N}]/gu)?.length ?? 0), 0);
  if (letters < 40) throw new ReadError(scannedLikely ? "scanned" : "empty");
  return pages;
}
export const readText = (text: string) => checkPages(splitPages(text));

export async function readFile(file: File): Promise<PageText[]> {
  if (file.size > MAX_BYTES) throw new ReadError("size");
  const kind = /\.pdf$/i.test(file.name) || file.type === "application/pdf" ? "pdf" : /\.docx$/i.test(file.name) ? "docx" : /\.(txt|text|md)$/i.test(file.name) || file.type.startsWith("text/") ? "txt" : null;
  if (!kind) throw new ReadError("type");
  if (kind === "txt") return readText(await file.text());
  let pages: PageText[];
  try {
    const arrayBuffer = await file.arrayBuffer();
    if (kind === "pdf") {
      const { getDocumentProxy, extractText } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(arrayBuffer));
      if (pdf.numPages > MAX_PAGES) throw new ReadError("pages");
      const { text } = await extractText(pdf, { mergePages: false });
      pages = text.map((t, i) => ({ number: i + 1, text: t.trim() }));
    } else {
      const { extractRawText } = await import("mammoth");
      pages = splitPages((await extractRawText({ arrayBuffer })).value);
    }
  } catch (e) {
    throw e instanceof ReadError ? e : new ReadError("broken");
  }
  return checkPages(pages, kind === "pdf");
}
