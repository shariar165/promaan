"use client";
/** Shows the document page by page, with every sentence that became a requirement marked. */
import type { ReactNode } from "react";
import { Button, Modal } from "@/components/ui";
import type { Page, Requirement } from "@/lib/schema";
import { useT } from "@/lib/store";
import { squash } from "@/lib/tools/words";
import { fill, intake } from "@/i18n/intake";

/** Line breaks and curly quotes may differ between the quote and the page, so the search allows for both. */
const quoteRe = (quote: string) => new RegExp(quote.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/['‘’]/g, "['‘’]").replace(/["“”]/g, '["“”]')).join("\\s+"), "u");
export function markQuotes(text: string, reqs: Pick<Requirement, "ref" | "quote">[], clause: string): ReactNode[] {
  const hits = reqs.flatMap((r) => { const m = quoteRe(r.quote).exec(text); return m ? [{ from: m.index, to: m.index + m[0].length, ref: r.ref }] : []; }).sort((a, b) => a.from - b.from);
  const out: ReactNode[] = [];
  let pos = 0;
  for (const h of hits) {
    if (h.from < pos) continue;
    out.push(text.slice(pos, h.from), <mark key={h.from} title={`${clause} ${h.ref}`} className="rounded-sm bg-stamp-soft px-0.5 text-ink underline decoration-stamp decoration-1 underline-offset-4">{text.slice(h.from, h.to)}</mark>);
    pos = h.to;
  }
  out.push(text.slice(pos));
  return out;
}
/** The line of the source that holds a fact, with its page. */
export function locate(pages: Page[], needle: string): { quote: string; page: number } | null {
  const want = squash(needle).toLowerCase();
  if (want.length < 3) return null;
  for (const p of pages) for (const line of p.text.split("\n")) if (squash(line).toLowerCase().includes(want)) return { quote: squash(line).slice(0, 400), page: p.number };
  for (const p of pages) { const all = squash(p.text), at = all.toLowerCase().indexOf(want); if (at >= 0) return { quote: all.slice(Math.max(0, at - 60), at + want.length + 60), page: p.number }; }
  return null;
}

export function SourceViewer({ pages, requirements, at, onPage, onClose }: { pages: Page[]; requirements: Requirement[]; at: number | null; onPage: (n: number) => void; onClose: () => void }) {
  const t = useT(intake);
  const i = Math.max(0, pages.findIndex((p) => p.number === at)), page = pages[i];
  if (!page) return null;
  const nav = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Button disabled={i === 0} onClick={() => onPage(pages[i - 1].number)}>{t.prev}</Button>
      <p className="text-sm tabular-nums text-mute">{fill(t.pageOf, { n: page.number, total: pages.length })}</p>
      <Button disabled={i === pages.length - 1} onClick={() => onPage(pages[i + 1].number)}>{t.next}</Button>
    </div>
  );
  return (
    <Modal open={at !== null} onOpenChange={(v) => { if (!v) onClose(); }} title={t.source} description={t.sourceNote} wide>
      {nav}
      <div className="prose-doc my-4 whitespace-pre-wrap break-words rounded-md border bg-card p-4 sm:p-6">{markQuotes(page.text, requirements.filter((r) => r.page === page.number), t.clause)}</div>
      {nav}
    </Modal>
  );
}
