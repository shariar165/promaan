"use client";
/** Landing page: an editor's desk. The promise on the left, a live Proof Line on the right, then ruled sections. */
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ProofLine, ProofPill } from "@/components/proof-line";
import { PublicHeader } from "@/components/public-page";
import { landing } from "@/i18n/landing";
import type { Sentence } from "@/lib/schema";
import { SEED } from "@/lib/seed";
import { useT } from "@/lib/store";
import { formatInZone, zoneCity } from "@/lib/time";
import { PasteRfp } from "./paste-rfp";

const BID = "bid-health";
const own = SEED.sentences.filter((s) => s.opportunity_id === BID);
const pick = (proof: Sentence["proof"], n: number) => own.filter((s) => s.proof === proof && !s.text.startsWith("Evidence needed")).slice(0, n);
/** Two proven sentences, one partly proven and one that needs evidence, all from the seed draft. */
const SAMPLE = [...pick("green", 2), ...pick("amber", 1), ...pick("red", 1)];
const REQS = SEED.requirements.filter((r) => r.opportunity_id === BID);
const CHUNKS = SEED.evidence_chunks.filter((c) => SAMPLE.some((s) => s.evidence_ids.includes(c.id)));

function ProofSample() {
  const t = useT(landing);
  return (
    <section aria-labelledby="proof-live" className="min-w-0">
      <h2 id="proof-live" className="text-2xl">{t.proofTitle}</h2>
      <p className="mt-1 text-sm text-mute">{t.proofIntro}</p>
      <div lang="en" className="prose-doc mt-4 border-y border-line-strong bg-card px-4 py-4 text-lg leading-loose">
        {SAMPLE.map((s) => <ProofLine key={s.id} sentence={s} requirements={REQS} chunks={CHUNKS} />)}
      </div>
      <h3 className="mt-5 text-base">{t.legendTitle}</h3>
      <dl className="mt-2 divide-y text-sm">
        {(["green", "amber", "red"] as const).map((p) => <div key={p} className="grid gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[9rem_1fr]"><dt><ProofPill proof={p} /></dt><dd className="text-mute">{t[p]}</dd></div>)}
      </dl>
    </section>
  );
}

export function Landing() {
  const t = useT(landing);
  return (
    <>
      <PublicHeader lang />
      <main id="main" className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="grid gap-x-12 gap-y-10 border-b-2 border-ink pb-12 pt-8 sm:pt-12 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7">
            <h1 className="text-5xl sm:text-6xl lg:text-7xl">{t.h1}</h1>
            <p className="prose-doc mt-5 max-w-2xl">{t.promise}</p>
            <p className="mt-2 text-sm text-mute">{t.name}</p>
            <PasteRfp />
          </div>
          <div className="min-w-0 lg:col-span-5 lg:border-l lg:pl-12"><ProofSample /></div>
        </div>

        <section aria-labelledby="how" className="border-b py-10">
          <h2 id="how" className="text-3xl">{t.howTitle}</h2>
          <ol className="mt-6 grid gap-y-6 md:grid-cols-4 md:divide-x">
            {t.steps.map((s, i) => <li key={s.title} className="min-w-0 border-t pt-4 first:border-t-0 md:border-t-0 md:px-5 md:pt-0 md:first:pl-0"><p className="font-serif text-lg text-mute tabular-nums">{i + 1}</p><h3 className="text-xl">{s.title}</h3><p className="mt-2 text-sm">{s.text}</p></li>)}
          </ol>
        </section>

        <div className="grid gap-x-12 lg:grid-cols-12">
          <section aria-labelledby="who" className="min-w-0 border-b py-10 lg:col-span-7">
            <h2 id="who" className="text-3xl">{t.whoTitle}</h2><p className="mt-1 text-sm text-mute">{t.whoNote}</p>
            <ul className="mt-5 divide-y border-t">
              {t.who.map((w) => {
                const p = SEED.profiles.find((x) => x.id === w.id)!, b = SEED.opportunities.find((x) => x.id === w.bid)!;
                return (
                  <li key={w.id} className="grid gap-x-6 gap-y-2 py-5 sm:grid-cols-[11rem_1fr]">
                    <div><h3 className="text-lg">{p.name}</h3><p className="text-xs text-mute">{w.role}</p></div>
                    <div className="min-w-0"><p className="text-sm">{w.need}</p><p className="mt-2 text-sm"><span lang="en" className="font-serif text-base">{b.title}</span>{b.deadline && <span className="block text-xs text-mute">{formatInZone(b.deadline, b.timezone)} ({zoneCity(b.timezone)})</span>}</p></div>
                  </li>
                );
              })}
            </ul>
            <Link href="/demo-user" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-stamp underline-offset-4 hover:underline">{t.tour[0].look}<ArrowRight aria-hidden className="size-4 shrink-0" /></Link>
          </section>
          <section aria-labelledby="never" className="min-w-0 border-b py-10 lg:col-span-5 lg:border-l lg:pl-12">
            <h2 id="never" className="text-3xl">{t.neverTitle}</h2>
            <dl className="mt-5 divide-y border-t">{t.never.map((n) => <div key={n.title} className="grid gap-x-4 py-3 sm:grid-cols-[9rem_1fr]"><dt className="font-serif text-base font-semibold">{n.title}</dt><dd className="text-sm">{n.text}</dd></div>)}</dl>
          </section>
        </div>

        <section aria-labelledby="tour" className="py-10">
          <h2 id="tour" className="text-3xl">{t.tourTitle}</h2><p className="mt-1 text-sm text-mute">{t.tourNote}</p>
          <ol className="mt-5 border-t lg:columns-2 lg:gap-12">
            {t.tour.map((s, i) => (
              <li key={s.href} className="break-inside-avoid border-b"><Link href={s.href} className="group grid min-h-11 grid-cols-[2rem_1fr] gap-x-2 py-3 hover:bg-stamp-soft"><span className="font-serif text-lg tabular-nums text-mute">{i + 1}</span><span className="min-w-0"><span className="font-medium text-stamp underline-offset-4 group-hover:underline">{s.title}</span><span className="block text-sm text-ink">{s.look}</span></span></Link></li>
            ))}
          </ol>
        </section>
      </main>
    </>
  );
}
