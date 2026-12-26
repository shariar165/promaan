"use client";
/** Plan: the schedule built backwards from the deadline, with owners, dates, status and a calendar file. */
import { CalendarPlus, Download, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PageHead } from "@/components/app-shell";
import { Button, Card, Empty, Field, GuardButton, Heading, Input, LinkButton, Modal, Notice, Pill, Select, Stat, cn } from "@/components/ui";
import { download } from "@/lib/download";
import { newId } from "@/lib/hash";
import { buildIcs } from "@/lib/ics";
import type { Task } from "@/lib/schema";
import { useBid, usePromaan, useT } from "@/lib/store";
import { HOUR, addDays, DEMO_NOW, daysLeft, formatInZone, nowMs, zoneCity, zonedToUtc } from "@/lib/time";
import { backPlan } from "@/lib/tools/scores";
import { common } from "@/i18n/common";
import { plan } from "@/i18n/plan";

const KINDS = ["questions", "evidence", "draft", "review", "signoff", "submit", "fix"] as const;
const STATUS = ["todo", "doing", "done"] as const;
/** UTC instant to the value of a datetime-local input in one zone, and back. */
export function toInput(iso: string, timeZone: string) {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
  const g = (k: string) => p.find((x) => x.type === k)?.value ?? "00";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}
export function fromInput(value: string, timeZone: string): string | null {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  return m ? zonedToUtc(+m[1], +m[2], +m[3], +m[4], +m[5], timeZone) : null;
}

function TaskRow({ task, zone, editable }: { task: Task; zone: string; editable: boolean }) {
  const { db, save, remove, person, lang } = usePromaan();
  const t = useT(plan);
  const [draft, setDraft] = useState<string | null>(null);
  const late = task.status !== "done" && Date.parse(task.due) < nowMs();
  const change = (next: Partial<Task>, detail: string) => { save("tasks", { ...task, ...next }, { action: "task.edit", target: task.title, detail }); toast.success(t.changed); };
  const commit = () => { const iso = draft ? fromInput(draft, zone) : null; if (iso && iso !== task.due && draft !== toInput(task.due, zone)) change({ due: iso }, `Due ${iso}`); setDraft(null); };
  const known = db.profiles.some((p) => p.id === task.owner);
  return (
    <li className="relative pb-5 pl-6">
      <span aria-hidden className={cn("absolute -left-[7px] top-2 size-3 rounded-full border-2 border-paper", task.status === "done" ? "bg-ok" : late ? "bg-bad" : task.status === "doing" ? "bg-stamp" : "bg-line-strong")} />
      <Card className="p-3 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0"><h3 className={cn("break-words text-lg leading-snug", task.status === "done" && "text-mute line-through")}>{task.title}</h3><p className="text-xs text-mute">{t[task.kind]}, {formatInZone(task.due, zone, lang)}, {person(task.owner)}</p></div>
          <div className="flex flex-wrap items-center gap-1.5">{late && <Pill tone="bad">{t.overdue}</Pill>}<Pill tone={task.status === "done" ? "ok" : task.status === "doing" ? "info" : "mute"}>{t[task.status]}</Pill></div>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Field label={t.owner}>{(id) => <Select id={id} disabled={!editable} value={task.owner} onChange={(e) => change({ owner: e.target.value }, `Owner is now ${person(e.target.value)}`)}>{!known && <option value={task.owner}>{person(task.owner)}</option>}{db.profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>}</Field>
          <Field label={t.due}>{(id) => <Input id={id} type="datetime-local" disabled={!editable} value={draft ?? toInput(task.due, zone)} onChange={(e) => setDraft(e.target.value)} onBlur={commit} />}</Field>
          <Field label={t.status}>{(id) => <Select id={id} disabled={!editable} value={task.status} onChange={(e) => change({ status: e.target.value as Task["status"] }, `Status is now ${e.target.value}`)}>{STATUS.map((s) => <option key={s} value={s}>{t[s]}</option>)}</Select>}</Field>
        </div>
        {editable && !task.id.startsWith(`${task.opportunity_id}-t-`) && <Button variant="ghost" className="mt-2 px-2" onClick={() => { remove("tasks", task.id, { action: "task.delete", target: task.title, detail: "Task deleted" }); toast.success(t.removed); }}><Trash2 aria-hidden className="size-4" />{t.remove}</Button>}
      </Card>
    </li>
  );
}
function AddTask({ bidId, zone }: { bidId: string; zone: string }) {
  const { db, save, can, session } = usePromaan();
  const t = useT(plan), c = useT(common);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<Task["kind"]>("fix");
  const [owner, setOwner] = useState(session.profile_id);
  const [due, setDue] = useState(toInput(addDays(DEMO_NOW, 2), zone));
  const submit = () => {
    const iso = fromInput(due, zone);
    if (!title.trim()) return toast.error(t.needText);
    if (!iso) return toast.error(t.needDate);
    save("tasks", { id: newId("task"), opportunity_id: bidId, title: title.trim().slice(0, 200), kind, due: iso, owner: db.profiles.some((p) => p.id === owner) ? owner : session.profile_id, status: "todo" }, { action: "task.add", target: title.trim(), detail: `Due ${iso}` });
    toast.success(t.saved); setTitle(""); setOpen(false);
  };
  return (
    <>
      <GuardButton verdict={can("plan.edit")} onClick={() => setOpen(true)}><CalendarPlus aria-hidden className="size-4" />{t.add}</GuardButton>
      <Modal open={open} onOpenChange={setOpen} title={t.addTitle} description={t.addNote}>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <Field label={t.task}>{(id) => <Input id={id} value={title} maxLength={200} required onChange={(e) => setTitle(e.target.value)} />}</Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t.kind}>{(id) => <Select id={id} value={kind} onChange={(e) => setKind(e.target.value as Task["kind"])}>{KINDS.map((k) => <option key={k} value={k}>{t[k]}</option>)}</Select>}</Field>
            <Field label={t.owner}>{(id) => <Select id={id} value={owner} onChange={(e) => setOwner(e.target.value)}>{db.profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>}</Field>
          </div>
          <Field label={t.due} hint={`${t.timelineNote} ${zoneCity(zone)}`}>{(id) => <Input id={id} type="datetime-local" value={due} required onChange={(e) => setDue(e.target.value)} />}</Field>
          <div className="flex justify-end gap-2"><Button onClick={() => setOpen(false)}>{c.cancel}</Button><Button type="submit" variant="primary">{t.save}</Button></div>
        </form>
      </Modal>
    </>
  );
}
export function Plan() {
  const { db, org, save, can, log, lang, person } = usePromaan();
  const v = useBid();
  const t = useT(plan), c = useT(common);
  if (!v) return <><PageHead title={t.title} intro={t.intro} /><Empty title={t.noBid} /></>;
  const { bid } = v;
  const zone = org.timezone, edit = can("plan.edit");
  const tasks = db.tasks.filter((x) => x.opportunity_id === bid.id).sort((a, b) => Date.parse(a.due) - Date.parse(b.due));
  const cutoff = v.key_dates.find((d) => d.kind === "questions")?.at ?? null;
  const built = bid.deadline ? backPlan(bid.deadline, { questionCutoff: cutoff }) : null;
  const left = daysLeft(bid.deadline);
  const ownerFor = (role: string) => (db.profiles.find((p) => p.role === role) ?? db.profiles.find((p) => p.role === "proposal_manager") ?? db.profiles[0]).id;
  const rebuild = () => {
    if (!built) return toast.error(t.missing);
    if (built.past) return toast.error(t.past);
    save("tasks", built.steps.map((s) => { const id = `${bid.id}-t-${s.key}`, old = db.tasks.find((x) => x.id === id); return { id, opportunity_id: bid.id, title: s.title, kind: s.kind, due: s.due, owner: old?.owner ?? ownerFor(s.ownerRole), status: old?.status ?? "todo" }; }), { action: "plan.build", target: bid.title, detail: `Built backwards from ${bid.deadline}` });
    toast.success(t.rebuilt);
  };
  const calendar = () => {
    const events = tasks.map((x) => ({ uid: x.id, title: `${x.title} (${bid.title})`, start: x.due, description: `${t.owner}: ${person(x.owner)}` }));
    if (bid.deadline) events.push({ uid: `${bid.id}-deadline`, title: `${t.deadline}: ${bid.title}`, start: bid.deadline, description: `${bid.issuer}\n${formatInZone(bid.deadline, bid.timezone)} (${zoneCity(bid.timezone)})` });
    download(`${bid.id}-schedule.ics`, buildIcs(bid.title, events), "text/calendar;charset=utf-8");
    log("export.run", bid.title, "Calendar file (.ics)");
    toast.success(t.icsDone);
  };
  return (
    <>
      <PageHead title={t.title} intro={t.intro} actions={<><GuardButton verdict={edit} variant="primary" onClick={rebuild}><RefreshCw aria-hidden className="size-4" />{t.rebuild}</GuardButton>{(tasks.length > 0 || bid.deadline) && <GuardButton verdict={can("export.run")} onClick={calendar}><Download aria-hidden className="size-4" />{t.ics}</GuardButton>}</>} />
      <div className="mb-6 grid gap-3">
        {!edit.ok && <Notice title={t.readOnly}>{edit.reason}</Notice>}
        {!bid.deadline && <Notice tone="warn" title={t.missing}><p>{t.missingText}</p><LinkButton href={`/app/intake?bid=${bid.id}`} className="mt-2">{t.toIntake}</LinkButton></Notice>}
        {built?.past && <Notice tone="bad" title={t.past}>{t.pastText}</Notice>}
        {built?.tight && <Notice tone="warn" title={t.tight}>{t.tightText}</Notice>}
        {bid.deadline && !built?.past && !bid.deadline_confirmed && <Notice tone="warn" title={t.unconfirmed}><p>{t.unconfirmedText}</p><LinkButton href={`/app/intake?bid=${bid.id}`} className="mt-2">{c.intake}</LinkButton></Notice>}
      </div>
      {bid.deadline && (
        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat label={`${t.deadline}, ${t.local.toLowerCase()} (${zoneCity(zone)})`} value={<span className="text-xl">{formatInZone(bid.deadline, zone, lang)}</span>} />
          <Stat label={`${t.deadline}, ${t.issuer.toLowerCase()} (${zoneCity(bid.timezone)})`} value={<span className="text-xl">{formatInZone(bid.deadline, bid.timezone, lang)}</span>} />
          <Stat label={t.left} value={<span className="text-xl">{left === null ? c.noDeadline : left < 0 ? `${Math.abs(left)} ${c.dayPast}` : `${left} ${c.daysLeft}`}</span>} />
          <Stat label={t.buffer} value={<span className="text-xl">{formatInZone(new Date(Date.parse(bid.deadline) - 24 * HOUR).toISOString(), zone, lang)}</span>} note={t.bufferNote} />
        </div>
      )}
      <section aria-labelledby="timeline">
        <Heading note={`${t.timelineNote} ${zoneCity(zone)}`} action={<AddTask key={`${bid.id}-${db.profiles[0]?.id}`} bidId={bid.id} zone={zone} />}><span id="timeline">{t.timeline}</span></Heading>
        {tasks.length || bid.deadline ? (
          <ol className="ml-2 border-l-2 border-line-strong">
            {tasks.map((x) => <TaskRow key={x.id} task={x} zone={zone} editable={edit.ok} />)}
            {bid.deadline && <li className="relative pl-6"><span aria-hidden className="absolute -left-[7px] top-1.5 size-3 rounded-full border-2 border-paper bg-ink" /><p className="font-serif text-lg font-semibold">{t.deadline}: {formatInZone(bid.deadline, zone, lang)}</p><p className="text-sm text-mute">{t.final} {formatInZone(bid.deadline, bid.timezone, lang)} ({zoneCity(bid.timezone)})</p></li>}
          </ol>
        ) : <Empty title={t.none}>{t.noneText}</Empty>}
      </section>
    </>
  );
}
