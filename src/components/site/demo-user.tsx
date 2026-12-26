"use client";
/** Persona picker and six-step tour. All six steps are always in the HTML; the state only marks where you are. */
import { ArrowLeft, ArrowRight, Check, RotateCcw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Block, PublicPage } from "@/components/public-page";
import { Button, LinkButton, Pill, cn } from "@/components/ui";
import { demoUser } from "@/i18n/demo-user";
import { ROLE_LABEL } from "@/lib/authorize";
import { SEED } from "@/lib/seed";
import { useStore, useT } from "@/lib/store";
import { formatInZone, zoneCity } from "@/lib/time";

export function DemoUser() {
  const t = useT(demoUser);
  const lang = useStore((s) => s.lang), session = useStore((s) => s.session), switchProfile = useStore((s) => s.switchProfile);
  const [step, setStep] = useState(0);
  const person = t.people.find((p) => p.id === session.profile_id) ?? t.people.find((p) => SEED.profiles.find((x) => x.id === p.id)?.org_id === session.org_id) ?? t.people[0];
  const last = t.steps.length - 1;
  return (
    <PublicPage title={t.title} intro={t.intro} lang wide>
      <Block id="people" title={t.pickTitle} note={t.pickNote}>
        <ul className="grid divide-y border-y md:grid-cols-3 md:divide-x md:divide-y-0">
          {t.people.map((p) => {
            const who = SEED.profiles.find((x) => x.id === p.id)!, org = SEED.organizations.find((x) => x.id === who.org_id)!, bid = SEED.opportunities.find((x) => x.id === p.bid)!;
            const on = session.profile_id === p.id;
            return (
              <li key={p.id} className={cn("flex min-w-0 flex-col gap-3 px-1 py-5 md:px-5", on && "bg-stamp-soft")}>
                <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h3 className="text-xl">{who.name}</h3><p className="text-sm text-mute">{ROLE_LABEL[who.role]}, {org.name}</p><p className="text-xs text-mute">{org.city}, {org.country}</p></div>{on && <Pill tone="info">{t.using}</Pill>}</div>
                <dl className="grid gap-2 text-sm">
                  <div><dt className="text-xs text-mute">{t.bid}</dt><dd lang="en" className="font-serif text-base">{bid.title}</dd></div>
                  {bid.deadline && <div><dt className="text-xs text-mute">{t.due}</dt><dd className="tabular-nums">{formatInZone(bid.deadline, bid.timezone, lang)} ({zoneCity(bid.timezone)})</dd></div>}
                  <div><dt className="text-xs text-mute">{t.needs}</dt><dd>{p.need}</dd></div>
                </dl>
                <Button className="mt-auto" variant={on ? "outline" : "primary"} aria-pressed={on} onClick={() => { void switchProfile(p.id); setStep(0); toast.success(`${t.switched} ${who.name}`); }}>{on ? <><Check aria-hidden className="size-4" />{who.name}</> : `${t.use} ${who.name}`}</Button>
              </li>
            );
          })}
        </ul>
      </Block>
      <Block id="tour" title={t.tourTitle} note={t.tourNote}>
        <div className="sticky top-14 z-10 -mx-4 flex flex-wrap items-center justify-between gap-2 border-y bg-paper px-4 py-2 sm:mx-0 sm:px-0">
          <p className="text-sm font-medium tabular-nums" aria-live="polite">{t.step} {step + 1} {t.of} {t.steps.length}: {t.steps[step].title}</p>
          <div className="flex gap-2">
            <Button disabled={step === 0} onClick={() => setStep(step - 1)}><ArrowLeft aria-hidden className="size-4" />{t.back}</Button>
            {step < last ? <Button variant="primary" onClick={() => setStep(step + 1)}>{t.next}<ArrowRight aria-hidden className="size-4" /></Button> : <Button variant="primary" onClick={() => setStep(0)}><RotateCcw aria-hidden className="size-4" />{t.restart}</Button>}
          </div>
        </div>
        <ol className="divide-y border-b">
          {t.steps.map((s, i) => (
            <li key={s.page} aria-current={i === step ? "step" : undefined} className={cn("grid gap-x-6 gap-y-3 border-l-4 border-l-transparent py-5 pl-3 sm:grid-cols-[3rem_1fr_auto] sm:items-start", i === step && "border-l-stamp bg-card")}>
              <p className="font-serif text-2xl tabular-nums text-mute">{i + 1}</p>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2"><h3 className="text-xl">{s.title}</h3>{i === step ? <Pill tone="info">{t.current}</Pill> : i < step ? <Pill tone="ok">{t.done}</Pill> : null}</div>
                <dl className="mt-2 grid gap-x-3 gap-y-2 text-sm sm:grid-cols-[6rem_1fr]"><dt className="text-mute">{t.do}</dt><dd>{s.todo}</dd><dt className="text-mute">{t.notice}</dt><dd>{s.see}</dd></dl>
              </div>
              <LinkButton href={`/app/${s.page}?bid=${person.bid}`} variant={i === step ? "primary" : "outline"} className="sm:mr-3">{s.open}</LinkButton>
            </li>
          ))}
        </ol>
      </Block>
    </PublicPage>
  );
}
