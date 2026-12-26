"use client";
/** Admin console. Every edit is checked twice: by the policy table here and by /api/admin on the server. */
import { Play } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Bar as RBar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { PageHead } from "@/components/app-shell";
import { Button, Card, Empty, Field, GuardButton, Heading, LinkButton, Modal, Notice, Pill, Select, Stat, Table, Tabs, Textarea, Toggle } from "@/components/ui";
import { ROLE_LABEL, type Verdict } from "@/lib/authorize";
import { runAutomation } from "@/lib/automations";
import { api } from "@/lib/client";
import type { AdminRequest, Health } from "@/lib/contracts";
import { newId } from "@/lib/hash";
import { ROLES, type Agent, type DataRequest, type Role } from "@/lib/schema";
import { usePromaan } from "@/lib/store";
import { formatInZone, nowMs } from "@/lib/time";
import { Diff } from "./diff";

const msg = (e: unknown) => (e instanceof Error ? e.message : "The change was not saved. Please try again.");
/** Asks the policy table, then the server, and only then saves the change. */
function useAdminSave() {
  const { can } = usePromaan();
  return async (action: AdminRequest["action"], target: string, detail: string, apply: () => void, done: string, verdict: Verdict = can("admin.edit")) => {
    if (!verdict.ok) { toast.error(verdict.reason); return false; }
    try { await api("/api/admin", { action, target, detail }); apply(); toast.success(done); return true; } catch (e) { toast.error(msg(e)); return false; }
  };
}
const when = (iso: string | null) => (iso ? formatInZone(iso, "Asia/Dhaka") : "Never");

function Overview() {
  const { db } = usePromaan();
  const green = db.sentences.filter((s) => s.proof === "green").length;
  const open = db.data_requests.filter((r) => r.status === "open" || r.status === "in_progress");
  const waiting = db.evidence_items.filter((e) => !e.approved).length;
  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5"><Stat label="Members" value={db.profiles.length} /><Stat label="Bids" value={db.opportunities.length} note={`${db.opportunities.filter((o) => o.outcome === "pending").length} live`} /><Stat label="AI runs" value={db.ai_runs.length} /><Stat label="Sentences proven" value={db.sentences.length ? `${Math.round((100 * green) / db.sentences.length)}%` : "0%"} note={`${green}/${db.sentences.length}`} /><Stat label="Open data requests" value={open.length} /></div>
      <Card><Heading>Needs attention</Heading><ul className="grid gap-2 text-sm">
        <li className="flex flex-wrap items-center gap-2"><Pill tone={waiting ? "warn" : "ok"}>{waiting} waiting</Pill>Library items that nobody has approved</li>
        <li className="flex flex-wrap items-center gap-2"><Pill tone={open.length ? "warn" : "ok"}>{open.length} open</Pill>Data requests from people</li>
        <li className="flex flex-wrap items-center gap-2"><Pill tone={db.agents.every((a) => a.enabled) ? "ok" : "warn"}>{db.agents.filter((a) => a.enabled).length} of {db.agents.length} on</Pill>Agents</li>
      </ul></Card>
    </div>
  );
}
function Members() {
  const { db, save, can, session, switchProfile } = usePromaan();
  const admin = useAdminSave();
  const edit = can("admin.edit");
  const change = (id: string, role: Role) => {
    const p = db.profiles.find((x) => x.id === id)!;
    if (p.role === "org_admin" && role !== "org_admin" && db.profiles.filter((x) => x.role === "org_admin").length < 2) return toast.error("A workspace needs at least one admin.");
    void admin("member.role", id, `${ROLE_LABEL[p.role]} to ${ROLE_LABEL[role]}`, () => save("profiles", { ...p, role }, { action: "member.role", target: p.name, detail: `${ROLE_LABEL[p.role]} to ${ROLE_LABEL[role]}` }), "Role changed");
  };
  return (
    <>
      <Notice className="mb-4">Acting as another person signs a new cookie, and every API route reads the role from it. The cookie uses the role in the seed, so a role changed here shows in this list and in the log only.</Notice>
      <Table caption="Members" head={["Person", "Title", "Role", "Act as"]}>{db.profiles.map((p) => <tr key={p.id}><td className="whitespace-nowrap font-medium">{p.name}</td><td>{p.title}</td><td className="min-w-48"><Select aria-label={`Role of ${p.name}`} disabled={!edit.ok} value={p.role} onChange={(e) => change(p.id, e.target.value as Role)}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select></td><td>{p.id === session.profile_id ? <Pill tone="info">Acting now</Pill> : <Button onClick={() => void switchProfile(p.id).then(() => toast.success(`Now acting as ${p.name}`))}>Act as {p.name.split(" ")[0]}</Button>}</td></tr>)}</Table>
    </>
  );
}
function Approvals() {
  const { db, person } = usePromaan();
  const waiting = db.evidence_items.filter((e) => !e.approved);
  return waiting.length ? <><p className="mb-3 text-sm text-mute">Unapproved items cannot be cited in a draft. Open an item to read and approve it in the library.</p><ul className="divide-y rounded-md border bg-card">{waiting.map((e) => <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><div className="min-w-0"><p className="font-medium">{e.title}</p><p className="text-xs text-mute">{e.kind}, {e.class}, owner {person(e.owner)}</p></div><LinkButton href={`/app/library?item=${e.id}`}>Open in library</LinkButton></li>)}</ul></> : <Empty title="Nothing waits for approval." />;
}
function AgentCard({ a }: { a: Agent }) {
  const { save, can } = usePromaan();
  const admin = useAdminSave();
  const [open, setOpen] = useState(false);
  const [diff, setDiff] = useState(false);
  const [text, setText] = useState(a.prompt);
  const submit = async () => {
    const prompt = text.trim();
    if (prompt.length < 20 || prompt.length > 4000) return toast.error("A prompt has 20 to 4,000 characters.");
    if (prompt === a.prompt) return toast.error("The prompt has not changed.");
    if (await admin("agent.save", a.id, `Version ${a.version + 1}`, () => save("agents", { ...a, prompt, previous_prompt: a.prompt, version: a.version + 1 }, { action: "agent.save", target: a.name, detail: `Prompt saved as version ${a.version + 1}` }), `Saved as version ${a.version + 1}`)) setOpen(false);
  };
  return (
    <Card className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-lg">{a.name}</h3><div className="flex gap-1.5"><Pill tone="mute" icon={false}>Version {a.version}</Pill><Pill tone={a.enabled ? "ok" : "mute"}>{a.enabled ? "On" : "Off"}</Pill></div></div>
      <p className="mt-1 text-sm">{a.purpose}</p>
      <dl className="mt-3 grid gap-1 text-xs text-mute"><div><dt className="inline font-semibold">Tools: </dt><dd className="inline break-words">{a.tools.join(", ")}</dd></div><div><dt className="inline font-semibold">Output: </dt><dd className="inline break-words font-mono">{a.output}</dd></div></dl>
      <div className="mt-3 flex flex-wrap gap-2">
        <GuardButton verdict={can("admin.edit")} onClick={() => { setText(a.prompt); setOpen(true); }}>Edit prompt</GuardButton>
        <Button aria-expanded={diff} onClick={() => setDiff(!diff)}>{diff ? "Hide" : "Show"} {a.previous_prompt ? "diff" : "prompt"}</Button>
        {a.id !== "guardian" && <GuardButton verdict={can("admin.edit")} onClick={() => void admin("agent.toggle", a.id, a.enabled ? "off" : "on", () => save("agents", { ...a, enabled: !a.enabled }, { action: "agent.toggle", target: a.name, detail: a.enabled ? "Switched off" : "Switched on" }), a.enabled ? "Switched off" : "Switched on")}>Switch {a.enabled ? "off" : "on"}</GuardButton>}
      </div>
      {a.id === "guardian" && <p className="mt-2 text-xs text-mute">Guardian is code and always runs.</p>}
      {diff && <div className="mt-3">{a.previous_prompt ? <><p className="mb-1 text-xs text-mute">Version {a.version - 1} to version {a.version}: removed words are struck through, new words are underlined.</p><Diff before={a.previous_prompt} after={a.prompt} /></> : <p className="whitespace-pre-wrap rounded-md border bg-card p-3 text-sm">{a.prompt}</p>}</div>}
      <Modal open={open} onOpenChange={setOpen} wide title={`Edit prompt: ${a.name}`} description={`Saving creates version ${a.version + 1} and keeps version ${a.version} for the diff.`}>
        <Field label="Prompt" hint={`${text.length} of 4,000 characters`}>{(id) => <Textarea id={id} rows={9} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
        <p className="mb-1 mt-4 text-sm font-medium">Change against version {a.version}</p><Diff before={a.prompt} after={text} />
        <div className="mt-4 flex justify-end gap-2"><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" onClick={() => void submit()}>Save version {a.version + 1}</Button></div>
      </Modal>
    </Card>
  );
}
function Agents() {
  const { db } = usePromaan();
  return <><p className="mb-4 max-w-3xl text-sm text-mute">An edited prompt and its versions are kept in your sandbox. The server runs the prompts shipped in <code className="font-mono">src/agents/registry.ts</code>, so a visitor cannot change what others get.</p><div className="grid gap-4 lg:grid-cols-2">{db.agents.map((a) => <AgentCard key={a.id} a={a} />)}</div></>;
}
function MiniChart({ title, data, unit, draw }: { draw: boolean; title: string; data: { name: string; value: number }[]; unit: string }) {
  return (
    <Card className="min-w-0"><h3 className="mb-1 text-base">{title}</h3><p className="mb-3 text-xs text-mute">{data.map((d) => `${d.name} ${d.value}${unit}`).join(", ") || "No runs yet"}</p>
      <div className="h-44">{draw && <ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}><CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey="name" stroke="var(--line-strong)" tick={{ fill: "var(--mute)", fontSize: 12 }} tickLine={false} /><YAxis width={48} allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--mute)", fontSize: 12 }} /><Tooltip cursor={{ fill: "var(--sunk)" }} formatter={(v) => [`${v}${unit}`, title]} contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", color: "var(--ink)", borderRadius: 6 }} /><RBar dataKey="value" fill="var(--stamp)" radius={[3, 3, 0, 0]} maxBarSize={48} isAnimationActive={false} /></BarChart></ResponsiveContainer>}</div>
    </Card>
  );
}
function Monitor({ charts }: { charts: boolean }) {
  const { db } = usePromaan();
  const [all, setAll] = useState(false);
  const runs = [...db.ai_runs].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const names = [...new Set(runs.map((r) => r.provider))].sort();
  const agent = (id: string) => db.agents.find((a) => a.id === id)?.name ?? id;
  const of = (p: string) => runs.filter((r) => r.provider === p);
  return (
    <>
      <Notice className="mb-4">Runs that ship with the demo are synthetic and say so in their purpose. Runs you start are real and appear on top.</Notice>
      <div className="mb-6 grid gap-4 md:grid-cols-2"><MiniChart draw={charts} title="Runs per provider" unit="" data={names.map((n) => ({ name: n, value: of(n).length }))} /><MiniChart draw={charts} title="Average latency" unit=" ms" data={names.map((n) => ({ name: n, value: Math.round(of(n).reduce((s, r) => s + r.latency_ms, 0) / of(n).length) }))} /></div>
      {runs.length ? <Table caption="AI runs" head={["Time", "Agent", "Provider and model", "Latency", "Tokens", "Confidence", "Fallback", "Flags", "Feedback"]}>{(all ? runs : runs.slice(0, 12)).map((r) => <tr key={r.id}><td className="whitespace-nowrap tabular-nums">{when(r.at)}</td><td className="min-w-44">{agent(r.agent)}<span className="block text-xs text-mute">{r.purpose}</span></td><td className="whitespace-nowrap">{r.provider}<span className="block text-xs text-mute">{r.model}</span></td><td className="whitespace-nowrap tabular-nums">{r.latency_ms} ms</td><td className="tabular-nums">{r.tokens}</td><td className="tabular-nums">{Math.round(r.confidence * 100)}%</td><td>{r.fallback ? <Pill tone="warn">Yes</Pill> : <Pill tone="mute">No</Pill>}</td><td className="min-w-32">{r.flags.length ? r.flags.join("; ") : "None"}</td><td>{r.feedback === "up" ? <Pill tone="ok">Helpful</Pill> : r.feedback === "down" ? <Pill tone="bad">Not helpful</Pill> : "None"}</td></tr>)}</Table> : <Empty title="No AI runs in this workspace yet." />}
      {runs.length > 12 && <Button className="mt-3" onClick={() => setAll(!all)}>{all ? "Show the latest 12" : `Show all ${runs.length} runs`}</Button>}
    </>
  );
}
function FlagRow({ id, action, extra }: { id: string; action: "provider.toggle" | "flag.toggle"; extra?: React.ReactNode }) {
  const { db, save } = usePromaan();
  const admin = useAdminSave();
  const f = db.feature_flags.find((x) => x.id === id);
  if (!f) return null;
  return <Card><Toggle label={<span className="font-medium">{f.label}</span>} hint={f.description} checked={f.enabled} onChange={(v) => void admin(action, f.id, v ? "on" : "off", () => save("feature_flags", { ...f, enabled: v }, { action, target: f.label, detail: v ? "Switched on" : "Switched off" }), v ? "Switched on" : "Switched off")} />{extra}</Card>;
}
function Providers() {
  const [health, setHealth] = useState<Health | null>(null);
  useEffect(() => { api<Health>("/api/health").then(setHealth).catch(() => {}); }, []);
  const key = (ok: boolean | undefined) => <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3 text-sm">Key on the server: {ok === undefined ? <Pill tone="mute">Checking</Pill> : <Pill tone={ok ? "ok" : "warn"}>{ok ? "Set" : "Not set"}</Pill>}</div>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <FlagRow id="provider_groq" action="provider.toggle" extra={<><p className="mt-2 text-sm">May receive Public text, and Confidential text after personal data is redacted. Restricted items never leave the browser.</p>{key(health?.providers.groq)}</>} />
      <FlagRow id="provider_openrouter" action="provider.toggle" extra={<><p className="mt-2 text-sm">May receive Public or synthetic text only, because free models may keep prompts.</p>{key(health?.providers.openrouter)}</>} />
      <p className="text-sm text-mute md:col-span-2">With both off or without keys, rules classify and drafts come from approved library passages. The app calls this offline mode.</p>
    </div>
  );
}
function Automations() {
  const { db, session, save, can, log } = usePromaan();
  const admin = useAdminSave();
  const may = can("automation.run");
  const [out, setOut] = useState<{ name: string; result: string; items: { label: string; href: string }[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (id: string) => {
    const a = db.automations.find((x) => x.id === id)!;
    setBusy(true);
    try {
      const r = await runAutomation(id, db), at = new Date().toISOString();
      save("automation_runs", { id: newId("arun"), org_id: session.org_id, automation_id: id, at, trigger: "manual", result: r.result.slice(0, 600), items: r.items.length }, null);
      save("automations", { ...a, last_run: at }, null);
      log("automation.run", a.name, r.result);
      setOut({ name: a.name, ...r }); toast.success(`${a.name} ran`);
    } catch (e) { toast.error(msg(e)); }
    setBusy(false);
  };
  const recent = [...db.automation_runs].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 10);
  return (
    <div className="grid gap-6">
      <div aria-live="polite">{out && <Notice tone="ok" title={`${out.name}: ${out.items.length} found`}><p>{out.result}</p>{out.items.length > 0 && <ul className="mt-1">{out.items.map((i, n) => <li key={n}><Link href={i.href} className="inline-flex min-h-11 items-center text-stamp underline underline-offset-4">{i.label}</Link></li>)}</ul>}</Notice>}</div>
      <div className="grid gap-4 md:grid-cols-2">{db.automations.map((a) => (
        <Card key={a.id}><Toggle label={<span className="font-medium">{a.name}</span>} hint={a.description} checked={a.enabled} onChange={(v) => void admin("automation.toggle", a.id, v ? "on" : "off", () => save("automations", { ...a, enabled: v }, { action: "automation.toggle", target: a.name, detail: v ? "Switched on" : "Switched off" }), v ? "Switched on" : "Switched off", may)} />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3"><p className="text-xs text-mute">{a.cadence}. Last run: {when(a.last_run)}</p><GuardButton verdict={may} disabled={busy} onClick={() => void run(a.id)}><Play aria-hidden className="size-4" />Run now</GuardButton></div></Card>))}</div>
      <section aria-labelledby="recent"><Heading><span id="recent">Recent runs</span></Heading>{recent.length ? <Table caption="Recent automation runs" head={["Time", "Automation", "Started by", "Result", "Items"]}>{recent.map((r) => <tr key={r.id}><td className="whitespace-nowrap">{when(r.at)}</td><td className="whitespace-nowrap">{db.automations.find((a) => a.id === r.automation_id)?.name ?? r.automation_id}</td><td>{r.trigger === "manual" ? "A person" : "App opened"}</td><td className="min-w-56">{r.result}</td><td>{r.items}</td></tr>)}</Table> : <Empty title="No run is recorded yet.">Press “Run now” on an automation.</Empty>}</section>
    </div>
  );
}
function Requests() {
  const { db, save, can } = usePromaan();
  const admin = useAdminSave();
  const edit = can("admin.edit");
  const words: Record<DataRequest["status"], string> = { open: "Open", in_progress: "In progress", done: "Done", declined: "Declined" };
  const kinds: Record<DataRequest["kind"], string> = { access: "See data", export: "Export data", correct: "Correct data", delete: "Delete data" };
  return db.data_requests.length ? <Table caption="Data requests" head={["Request", "Note", "Opened", "Due", "Status"]}>{db.data_requests.map((r) => { const closed = r.status === "done" || r.status === "declined"; return (
    <tr key={r.id}><td className="whitespace-nowrap font-medium">{kinds[r.kind]}<span className="block text-xs font-normal text-mute">{r.subject}</span></td><td className="min-w-48">{r.note}</td><td className="whitespace-nowrap">{formatInZone(r.opened_at, "Asia/Dhaka", "en", false)}</td><td className="whitespace-nowrap">{formatInZone(r.due_at, "Asia/Dhaka", "en", false)}{!closed && Date.parse(r.due_at) < nowMs() && <Pill tone="bad" className="ml-2">Overdue</Pill>}</td>
      <td className="min-w-40"><Select aria-label={`Status of the request from ${r.subject}`} disabled={!edit.ok} value={r.status} onChange={(e) => { const status = e.target.value as DataRequest["status"]; void admin("request.update", r.id, status, () => save("data_requests", { ...r, status }, { action: "request.update", target: `${kinds[r.kind]}: ${r.subject}`, detail: `${words[r.status]} to ${words[status]}` }), "Status changed"); }}>{(Object.keys(words) as DataRequest["status"][]).map((s) => <option key={s} value={s}>{words[s]}</option>)}</Select></td></tr>); })}</Table> : <Empty title="No data requests in this workspace." />;
}
export function AdminConsole() {
  const { can, db } = usePromaan();
  const [tab, setTab] = useState("overview");
  const edit = can("admin.edit");
  const flags = db.feature_flags.filter((f) => !f.id.startsWith("provider_"));
  return (
    <>
      <PageHead bid={false} title="Admin" intro="Members, agents, providers and automations of this workspace." actions={<LinkButton href="/audit">Open the audit log</LinkButton>} />
      {!edit.ok && <Notice className="mb-6" title={can("admin.view").ok ? "You can read everything here" : "You see a read-only view"}><p>Only a workspace admin may edit members, agents, providers and flags. {edit.reason}</p><LinkButton href="/demo-admin" className="mt-2">Switch role</LinkButton></Notice>}
      <Tabs label="Admin sections" value={tab} onChange={setTab} tabs={[
        { value: "overview", label: "Overview", content: <Overview /> }, { value: "members", label: "Members", content: <Members /> }, { value: "approvals", label: "Library approvals", content: <Approvals /> }, { value: "agents", label: "Agents", content: <Agents /> },
        { value: "monitor", label: "AI monitor", content: <Monitor charts={tab === "monitor"} /> }, { value: "providers", label: "Providers", content: <Providers /> }, { value: "automations", label: "Automations", content: <Automations /> },
        { value: "flags", label: "Flags", content: <div className="grid gap-4 md:grid-cols-2">{flags.map((f) => <FlagRow key={f.id} id={f.id} action="flag.toggle" />)}</div> }, { value: "requests", label: "Data requests", content: <Requests /> },
      ]} />
    </>
  );
}
