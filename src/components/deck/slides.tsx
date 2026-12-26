"use client";
/** Slide viewer: arrow keys, buttons and swipe-free paging. Every slide stays in the HTML. */
import { ChevronLeft, ChevronRight, Printer } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Button, cn } from "@/components/ui";
export type Slide = { title: string; body: ReactNode };
export function SlideViewer({ slides, label }: { slides: Slide[]; label: string }) {
  const [i, setI] = useState(0);
  const go = useCallback((d: number) => setI((x) => Math.max(0, Math.min(slides.length - 1, x + d))), [slides.length]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); go(1); }
      if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go(-1); }
      if (e.key === "Home") setI(0);
      if (e.key === "End") setI(slides.length - 1);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [go, slides.length]);
  return (
    <div role="region" aria-roledescription="carousel" aria-label={label}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm text-mute" aria-live="polite">Slide {i + 1} of {slides.length}. Use the arrow keys.</p>
        <div className="flex gap-2"><Button onClick={() => go(-1)} disabled={i === 0} aria-label="Previous slide" className="px-3"><ChevronLeft aria-hidden className="size-5" /></Button><Button variant="primary" onClick={() => go(1)} disabled={i === slides.length - 1} aria-label="Next slide" className="px-3"><ChevronRight aria-hidden className="size-5" /></Button></div>
      </div>
      {slides.map((s, n) => (
        <section key={s.title} aria-label={`Slide ${n + 1}: ${s.title}`} className={cn("min-h-[26rem] flex-col justify-center rounded-md border bg-card px-6 py-10 sm:px-14 sm:py-14 lg:min-h-[32rem]", n === i ? "flex" : "hidden")}>
          <p className="font-serif text-sm tabular-nums text-mute">{String(n + 1).padStart(2, "0")}</p><h2 className="mt-2 max-w-3xl text-3xl sm:text-5xl">{s.title}</h2><div className="mt-6 max-w-3xl space-y-4 text-base sm:text-lg [&_a]:text-stamp [&_a]:underline [&_a]:underline-offset-4 [&_li]:ml-5 [&_li]:list-disc [&_ol_li]:list-decimal">{s.body}</div>
        </section>
      ))}
      <div className="mt-3 flex flex-wrap gap-1">{slides.map((s, n) => <button key={s.title} type="button" onClick={() => setI(n)} aria-current={n === i ? "true" : undefined} aria-label={`Go to slide ${n + 1}: ${s.title}`} className="inline-flex size-11 items-center justify-center rounded-md text-sm tabular-nums text-mute hover:bg-stamp-soft aria-[current=true]:bg-stamp-soft aria-[current=true]:font-semibold aria-[current=true]:text-stamp">{n + 1}</button>)}</div>
    </div>
  );
}
export function PrintButton() { return <Button className="no-print" onClick={() => window.print()}><Printer aria-hidden className="size-4" />Print or save as PDF</Button>; }
