"use client";
/** Pipeline: the home of the app, and the style reference for every other page. */
import { ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { toast } from "sonner";
import { PageHead } from "@/components/app-shell";
import { ReadinessRing } from "@/components/readiness-ring";
import { Button, Card, Empty, Heading, LinkButton, Pill, Select, Stat } from "@/components/ui";
import { bidView, type BidView } from "@/lib/bid";
import { STAGES, type Stage } from "@/lib/schema";
import { usePromaan, useT } from "@/lib/store";
import { DAY, daysLeft, formatInZone, nowMs, zoneCity } from "@/lib/time";
import { common } from "@/i18n/common";
import { pipeline } from "@/i18n/pipeline";

function DaysLeft({ deadline }: { deadline: string | null }) {
  const c = useT(common);
  const d = daysLeft(deadline);
  if (d === null) return <Pill tone="warn">{c.noDeadline}</Pill>;
  if (d < 0) return <Pill tone="mute">{Math.abs(d)} {c.dayPast}</Pill>;
  return <Pill tone={d <= 7 ? "bad" : d <= 14 ? "warn" : "ok"}>{d} {c.daysLeft}</Pill>;
}
function BidCard({ v }: { v: BidView }) {
  const { can, save, lang } = usePromaan();
  const t = useT(pipeline), c = useT(common);
  const { bid, readiness, blockers, next } = v;
  if (bid.outcome !== "pending")
    return <li className="border-t py-3 first:border-t-0"><p className="font-serif text-base leading-snug">{bid.title}</p><p className="text-xs text-mute">{bid.issuer}</p><div className="mt-1.5 flex items-start gap-2"><Pill tone={bid.outcome === "won" ? "ok" : bid.outcome === "lost" ? "bad" : "mute"}>{bid.outcome === "won" ? t.won : bid.outcome === "lost" ? t.lost : t.noBid}</Pill></div><p className="mt-1.5 text-xs text-mute">{bid.outcome_reason}</p></li>;
  return (
    <li><Card className="p-4 sm:p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1"><h3 className="text-lg leading-snug"><Link href={`/app/matrix?bid=${bid.id}`} className="hover:underline">{bid.title}</Link></h3><p className="text-xs text-mute">{bid.issuer}</p></div>
        <ReadinessRing score={readiness.score} label={c.readiness} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5"><DaysLeft deadline={bid.deadline} /><Pill tone={blockers.length ? "bad" : "ok"}>{blockers.length ? `${blockers.length} ${t.blockers}` : t.noBlockers}</Pill></div>
      {bid.deadline && <p className="mt-2 text-xs text-mute">{formatInZone(bid.deadline, bid.timezone, lang)} ({zoneCity(bid.timezone)})</p>}
      {next && <Link href={next.href} className="mt-3 flex min-h-11 items-center justify-between gap-2 border-t pt-2 text-sm text-stamp hover:underline"><span><span className="block text-xs text-mute">{t.next}</span>{next.title}</span><ArrowRight aria-hidden className="size-4 shrink-0" /></Link>}
      <label className="mt-2 flex items-center gap-2 text-xs text-mute">{t.move}
        <Select className="min-h-11" value={bid.stage} onChange={(e) => { const ok = can("bid.intake"); if (!ok.ok) return toast.error(ok.reason); save("opportunities", { ...bid, stage: e.target.value as Stage }, { action: "bid.stage", target: bid.title, detail: `Moved to ${e.target.value}` }); toast.success(t.moved); }}>{STAGES.map((s) => <option key={s} value={s}>{t[s]}</option>)}</Select>
      </label>
    </Card></li>
  );
}
export function Pipeline() {
  const { db, save, can, person, lang } = usePromaan();
  const t = useT(pipeline), c = useT(common);
  const views = useMemo(() => db.opportunities.map((o) => bidView(db, o.id)!), [db]);
  const live = views.filter((v) => v.bid.outcome === "pending");
  const due = db.tasks.filter((x) => x.status !== "done" && Date.parse(x.due) < nowMs() + DAY / 2).sort((a, b) => Date.parse(a.due) - Date.parse(b.due));
  const sentences = live.flatMap((v) => v.sentences), green = sentences.filter((s) => s.proof === "green").length;
  const open = live.reduce((n, v) => n + v.requirements.filter((r) => r.strength === "must" && r.status !== "answered" && r.status !== "not_applicable").length, 0);
  const soon = live.map((v) => v.bid).filter((b) => b.deadline && Date.parse(b.deadline) > nowMs()).sort((a, b) => Date.parse(a.deadline!) - Date.parse(b.deadline!))[0];
  return (
    <>
      <PageHead title={t.title} intro={t.intro} bid={false} actions={<LinkButton href="/app/intake" variant="primary"><Plus aria-hidden className="size-4" />{t.newBid}</LinkButton>} />
      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label={t.live} value={live.length} /><Stat label={t.proven} value={sentences.length ? `${Math.round((100 * green) / sentences.length)}%` : "0%"} note={`${green}/${sentences.length}`} /><Stat label={t.open} value={open} /><Stat label={t.soon} value={soon ? `${daysLeft(soon.deadline)} ${c.daysLeft}` : c.noDeadline} note={soon?.title} />
      </div>
      <section aria-labelledby="tasks" className="mb-8"><Heading note={t.tasksNote}><span id="tasks">{t.tasks}</span></Heading>
        {due.length ? <ul className="divide-y rounded-md border bg-card">{due.map((x) => { const late = Date.parse(x.due) < nowMs(); return (
          <li key={x.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2"><div className="min-w-0"><p className="text-sm font-medium">{x.title}</p><p className="text-xs text-mute">{db.opportunities.find((o) => o.id === x.opportunity_id)?.title}, {person(x.owner)}, {formatInZone(x.due, "Asia/Dhaka", lang)}</p></div>
            <div className="flex items-center gap-2"><Pill tone={late ? "bad" : "warn"}>{late ? t.overdue : t.dueToday}</Pill><Button variant="ghost" onClick={() => { const ok = can("plan.edit"); if (!ok.ok) return toast.error(ok.reason); save("tasks", { ...x, status: "done" }, { action: "task.done", target: x.title, detail: "Marked as done" }); toast.success(t.doneToast); }}>{t.done}</Button></div></li>); })}</ul> : <Empty title={t.noTasks} />}
      </section>
      <div className="grid gap-x-5 gap-y-8 md:grid-cols-2 xl:grid-cols-5">
        {STAGES.map((stage) => { const rows = views.filter((v) => v.bid.stage === stage); return (
          <section key={stage} aria-labelledby={`st-${stage}`} className="min-w-0"><h2 id={`st-${stage}`} className="mb-3 flex items-baseline justify-between border-b-2 border-ink pb-1 text-lg">{t[stage]}<span className="font-sans text-sm font-normal tabular-nums text-mute">{rows.length}</span></h2>
            {rows.length ? <ul className={stage === "submitted" ? "" : "grid gap-3"}>{rows.map((v) => <BidCard key={v.bid.id} v={v} />)}</ul> : <p className="text-sm text-mute">{t.emptyStage}</p>}</section>); })}
      </div>
      <p className="mt-8 text-sm text-mute">{t.judge} <Link href="/self-audit" className="text-stamp underline underline-offset-4">{t.judgeLink}</Link>.</p>
    </>
  );
}
