"use client";
/** Intake: what a document asks for. Every fact shows its quote and page; a person confirms deadline and eligibility. */
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { PageHead } from "@/components/app-shell";
import { Bar, Button, Card, Empty, Field, GuardButton, Heading, Input, LinkButton, Notice, Pill, Select } from "@/components/ui";
import type { BidView } from "@/lib/bid";
import { usePromaan, useBid, useT } from "@/lib/store";
import { formatInZone, nowMs, timeInZone, zoneCity, zonedToUtc } from "@/lib/time";
import { extractDocument } from "@/lib/tools/extract";
import { fill, intake } from "@/i18n/intake";
import { AddDocument } from "./intake-add";
import { SourceViewer, locate } from "./intake-source";

type Src = { quote: string; page: number };
const ZONES = ["Asia/Dhaka", "Africa/Nairobi", "America/New_York", "America/Chicago", "America/Los_Angeles", "Europe/London", "Europe/Paris", "Asia/Kolkata", "Asia/Manila", "Africa/Dakar", "America/Bogota", "UTC"];
const dateInZone = (iso: string, timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

function Quote({ src, onPage }: { src: Src; onPage: (n: number) => void }) {
  const t = useT(intake);
  return <blockquote className="prose-doc mt-2 border-l-2 border-line-strong pl-3 text-base leading-relaxed"><p className="break-words">{src.quote}</p><PageLink n={src.page} onPage={onPage}>{t.page} {src.page}</PageLink></blockquote>;
}
function PageLink({ n, onPage, children }: { n: number; onPage: (n: number) => void; children: ReactNode }) {
  return <button type="button" onClick={() => onPage(n)} className="inline-flex min-h-11 items-center font-sans text-xs text-stamp underline underline-offset-4 sm:min-h-8">{children}</button>;
}
function DeadlineCard({ view, src, onPage }: { view: BidView; src: Src | null; onPage: (n: number) => void }) {
  const { org, can, save, lang } = usePromaan();
  const t = useT(intake);
  const { bid } = view;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<{ date?: string; time?: string; zone?: string }>({});
  const zone = draft.zone ?? bid.timezone;
  const date = draft.date ?? (bid.deadline ? dateInZone(bid.deadline, bid.timezone) : ""), time = draft.time ?? (bid.deadline ? timeInZone(bid.deadline, bid.timezone) : "");
  const confirm = () => {
    const [y, m, d] = date.split("-").map(Number), [h, min] = time.split(":").map(Number);
    if (!y || !m || !d || Number.isNaN(h) || Number.isNaN(min)) { toast.error(t.needDate); return; }
    const deadline = zonedToUtc(y, m, d, h, min, zone);
    save("opportunities", { ...bid, deadline, timezone: zone, deadline_confirmed: true }, { action: "bid.confirm", target: bid.title, detail: `Deadline confirmed: ${formatInZone(deadline, zone)} (${zoneCity(zone)})${deadline === bid.deadline ? "" : ", changed by a person"}` });
    setEditing(false); setDraft({});
    toast.success(t.deadlineDone);
  };
  return (
    <Card>
      <Heading action={<Pill tone={bid.deadline_confirmed ? "ok" : "warn"}>{bid.deadline_confirmed ? t.confirmed : t.notConfirmed}</Pill>}>{t.deadline}</Heading>
      {bid.deadline ? (
        <dl className="grid gap-3 sm:grid-cols-2">
          <div><dt className="text-xs text-mute">{t.issuerTime} ({zoneCity(bid.timezone)})</dt><dd className="font-serif text-xl">{formatInZone(bid.deadline, bid.timezone, lang)}</dd></div>
          <div><dt className="text-xs text-mute">{t.yourTime} ({zoneCity(org.timezone)})</dt><dd className="font-serif text-xl">{org.timezone === bid.timezone ? t.sameTime : formatInZone(bid.deadline, org.timezone, lang)}</dd></div>
        </dl>
      ) : <Notice tone="warn">{t.noDeadline}</Notice>}
      {bid.deadline && Date.parse(bid.deadline) < nowMs() && <Notice tone="bad" className="mt-3">{t.past}</Notice>}
      {src ? <Quote src={src} onPage={onPage} /> : bid.deadline && <p className="mt-2 text-sm text-mute">{t.byHand}</p>}
      {bid.deadline_confirmed && !editing ? <Button className="mt-3" onClick={() => setEditing(true)}>{t.changeDeadline}</Button> : (
        <div className="mt-4 border-t pt-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t.date}>{(id) => <Input id={id} type="date" value={date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />}</Field>
            <Field label={t.time}>{(id) => <Input id={id} type="time" value={time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} />}</Field>
            <Field label={t.zone}>{(id) => <Select id={id} value={zone} onChange={(e) => setDraft({ ...draft, zone: e.target.value })}>{[...new Set([bid.timezone, org.timezone, ...ZONES])].map((z) => <option key={z} value={z}>{zoneCity(z)}</option>)}</Select>}</Field>
          </div>
          <p className="my-3 text-sm text-mute">{t.who}</p>
          <GuardButton verdict={can("bid.intake")} variant="primary" onClick={confirm}>{t.confirmDeadline}</GuardButton>
        </div>
      )}
    </Card>
  );
}
function Facts({ view }: { view: BidView }) {
  const { db, can, save, lang } = usePromaan();
  const t = useT(intake);
  const { bid, requirements, criteria, key_dates } = view;
  const doc = view.documents.find((d) => d.kind === "source");
  const pages = useMemo(() => db.pages.filter((p) => p.document_id === doc?.id).sort((a, b) => a.number - b.number), [db.pages, doc?.id]);
  const x = useMemo(() => (pages.length ? extractDocument(pages, { timezone: bid.timezone }) : null), [pages, bid.timezone]);
  const [at, setAt] = useState<number | null>(null);
  const eligibility = requirements.filter((r) => r.type === "eligibility" && r.status !== "not_applicable");
  const must = requirements.filter((r) => r.strength === "must").length;
  const deadlineSrc = [...key_dates, ...(x?.key_dates ?? [])].find((d) => d.at === bid.deadline) ?? null;
  const heaviest = Math.max(1, ...criteria.map((c) => c.weight));
  const setEligibility = (on: boolean) => {
    save("opportunities", { ...bid, eligibility_confirmed: on }, { action: "bid.confirm", target: bid.title, detail: on ? `Eligibility confirmed: ${eligibility.length} clauses read` : "Eligibility confirmation taken back" });
    toast.success(on ? t.eligibilityDone : t.undone);
  };
  const facts: { label: string; value: ReactNode; src: Src[] }[] = [
    { label: t.issuer, value: bid.issuer, src: [locate(pages, bid.issuer)].filter((s) => !!s) },
    { label: t.budget, value: bid.budget === "Not stated" ? t.notStated : bid.budget, src: bid.budget === "Not stated" ? [] : [locate(pages, bid.budget)].filter((s) => !!s) },
    { label: t.method, value: bid.method === "Not stated" ? t.notStated : null, src: bid.method === "Not stated" ? [] : [locate(pages, bid.method) ?? { quote: bid.method, page: 1 }] },
    { label: t.pageLimit, value: bid.page_limit ? `${bid.page_limit} ${t.pagesWord}` : t.notStated, src: x?.page_limits ?? [] },
  ];
  const named = (list: { name: string; page: number }[]) => list.length ? <ul className="flex flex-wrap gap-x-4 gap-y-1">{list.map((f) => <li key={f.name} className="text-sm">{f.name} <PageLink n={f.page} onPage={setAt}>{t.page} {f.page}</PageLink></li>)}</ul> : <p className="text-sm text-mute">{t.none}</p>;
  return (
    <section aria-labelledby="asks">
      <Heading note={`${bid.title}, ${bid.issuer}`} action={pages.length > 0 && <Button onClick={() => setAt(pages[0].number)}>{t.view}</Button>}><span id="asks">{t.asks}</span></Heading>
      <div className="grid gap-4">
        {!pages.length && <Notice tone="warn">{t.noSource}</Notice>}
        {(doc?.flags ?? []).map((f) => <Notice key={f} tone="bad" title={t.injection}><p className="prose-doc break-words text-base">{f.replace(/^[^:]{1,40}:\s*/, "")}</p></Notice>)}
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <DeadlineCard key={`${bid.id}-${bid.deadline}-${bid.timezone}`} view={view} src={deadlineSrc} onPage={setAt} />
          <Card>
            <Heading note={t.eligibilityNote} action={<Pill tone={bid.eligibility_confirmed ? "ok" : "warn"}>{bid.eligibility_confirmed ? t.confirmed : t.notConfirmed}</Pill>}>{t.eligibility}</Heading>
            {eligibility.length ? <ul className="divide-y border-y">{eligibility.map((r) => <li key={r.id} className="py-2"><p className="prose-doc break-words text-base leading-relaxed">{r.quote}</p><p className="text-xs text-mute">{t.clause} {r.ref}, <PageLink n={r.page} onPage={setAt}>{t.page} {r.page}</PageLink></p></li>)}</ul> : <p className="text-sm text-mute">{t.noEligibility}</p>}
            {bid.eligibility_confirmed ? <GuardButton verdict={can("bid.intake")} className="mt-3" onClick={() => setEligibility(false)}>{t.undo}</GuardButton>
              : <><p className="my-3 text-sm text-mute">{t.who}</p><GuardButton verdict={can("bid.intake")} variant="primary" onClick={() => setEligibility(true)}>{t.confirmEligibility}</GuardButton></>}
          </Card>
        </div>
        {!!x?.conflicts.length && (
          <Notice tone="warn" title={t.conflicts}>
            <ul className="mt-1 grid gap-3">{x.conflicts.map((c, i) => <li key={i}><p className="font-medium">{c.topic}</p><p>{c.detail}</p>{c.sources.slice(0, 3).map((s, j) => <Quote key={j} src={s} onPage={setAt} />)}</li>)}</ul>
            <LinkButton href={`/app/matrix?bid=${bid.id}&tab=questions`} className="mt-3">{t.toQuestions}</LinkButton>
          </Notice>
        )}
        <Card>
          <dl className="divide-y">
            {facts.map((f) => <div key={f.label} className="grid gap-x-4 gap-y-1 py-3 first:pt-0 sm:grid-cols-[10rem_minmax(0,1fr)]"><dt className="text-sm font-medium">{f.label}</dt><dd className="min-w-0">{f.value && <p className="break-words">{f.value}</p>}{f.src.map((s, i) => <Quote key={i} src={s} onPage={setAt} />)}</dd></div>)}
            <div className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[10rem_minmax(0,1fr)]"><dt className="text-sm font-medium">{t.forms}</dt><dd className="min-w-0">{named(x?.forms ?? [])}</dd></div>
            <div className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[10rem_minmax(0,1fr)]"><dt className="text-sm font-medium">{t.certificates}</dt><dd className="min-w-0">{named(x?.certificates ?? [])}</dd></div>
            <div className="grid gap-x-4 gap-y-2 py-3 last:pb-0 sm:grid-cols-[10rem_minmax(0,1fr)]"><dt className="text-sm font-medium">{t.requirements}</dt><dd className="flex min-w-0 flex-wrap items-center justify-between gap-3"><p>{fill(t.reqCount, { n: requirements.length, m: must })}</p><LinkButton href={`/app/matrix?bid=${bid.id}`} variant="primary">{t.seeMatrix}</LinkButton></dd></div>
          </dl>
        </Card>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Card><Heading note={criteria.length ? fill(t.criteriaNote, { n: criteria.reduce((s, c) => s + c.weight, 0) }) : undefined}>{t.criteria}</Heading>
            {criteria.length ? <ul className="grid gap-3">{criteria.map((c) => <li key={c.id}><div className="flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0 break-words">{c.ref} {c.title}</span><span className="shrink-0 tabular-nums">{c.weight} {t.points}</span></div><Bar value={c.weight} max={heaviest} label={c.title} /><PageLink n={c.page} onPage={setAt}>{t.page} {c.page}</PageLink></li>)}</ul> : <p className="text-sm text-mute">{t.noCriteria}</p>}</Card>
          <Card><Heading>{t.dates}</Heading>
            {key_dates.length ? <ul className="divide-y">{key_dates.map((d) => <li key={d.id} className="py-3 first:pt-0"><div className="flex flex-wrap items-center gap-2"><Pill tone="mute" icon={false}>{t.kind[d.kind]}</Pill><span className="font-medium">{formatInZone(d.at, d.timezone, lang)} ({zoneCity(d.timezone)})</span></div><Quote src={d} onPage={setAt} /></li>)}</ul> : <p className="text-sm text-mute">{t.noDates}</p>}</Card>
        </div>
      </div>
      <SourceViewer pages={pages} requirements={requirements.filter((r) => r.document_id === doc?.id)} at={at} onPage={setAt} onClose={() => setAt(null)} />
    </section>
  );
}
export function Intake() {
  const t = useT(intake);
  const view = useBid();
  return (
    <>
      <PageHead title={t.title} intro={t.intro} />
      <AddDocument />
      {view ? <Facts key={view.bid.id} view={view} /> : <Empty title={t.noBid}>{t.noBidText}</Empty>}
    </>
  );
}
