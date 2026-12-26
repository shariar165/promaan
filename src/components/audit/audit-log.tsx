"use client";
/** The audit log: signed seed chain plus the visitor's own events, with filters, CSV, "Verify chain" and a "Tamper test". */
import { Download, FlaskConical, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button, Card, Empty, Field, Heading, Input, Notice, Pill, Select, Table } from "@/components/ui";
import { ROLE_LABEL } from "@/lib/authorize";
import { api } from "@/lib/client";
import type { VerifyResult } from "@/lib/contracts";
import { download, toCsv } from "@/lib/download";
import type { AuditLog as Row } from "@/lib/schema";
import { SEED } from "@/lib/seed";
import { usePromaan } from "@/lib/store";
import { formatInZone } from "@/lib/time";

const PAGE = 25;
type Step = { title: string; text: string; tone: "ok" | "bad" | "info" };
const verify = (rows: Row[]) => api<VerifyResult>("/api/audit/verify", { rows });
export function AuditLog() {
  const { audit, person } = usePromaan();
  const [signed, setSigned] = useState<Row[] | null>(null);
  const [f, setF] = useState({ actor: "", role: "", action: "", text: "" });
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [verdict, setVerdict] = useState<VerifyResult | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  useEffect(() => { api<{ rows: Row[] }>("/api/audit").then((r) => setSigned(r.rows)).catch(() => {}); }, []);
  const rows = [...(signed ?? SEED.audit_logs), ...audit];
  const uniq = (k: "actor" | "role" | "action") => [...new Set(rows.map((r) => r[k] as string))].sort();
  const words = f.text.trim().toLowerCase();
  const shown = rows.filter((r) => (!f.actor || r.actor === f.actor) && (!f.role || r.role === f.role) && (!f.action || r.action === f.action) && (!words || `${r.target} ${r.detail} ${r.action} ${person(r.actor)}`.toLowerCase().includes(words))).reverse();
  const pages = Math.max(1, Math.ceil(shown.length / PAGE)), at = Math.min(page, pages - 1);
  const set = (k: keyof typeof f, value: string) => { setF({ ...f, [k]: value }); setPage(0); };
  /** Always checks signed rows: the seed is fetched first when the page has not done so yet. */
  const all = async () => { const base = signed ?? (await api<{ rows: Row[] }>("/api/audit")).rows; if (!signed) setSigned(base); return [...base, ...audit]; };
  const run = async (job: () => Promise<void>) => { setBusy(true); try { await job(); } catch (e) { toast.error(e instanceof Error ? e.message : "The check could not run."); } setBusy(false); };
  const verifyAll = () => run(async () => { setSteps([]); setVerdict(await verify(await all())); });
  const tamper = () => run(async () => {
    setVerdict(null); setSteps([]);
    const real = await all(), i = Math.floor(real.length / 2), row = real[i];
    const copy = real.map((r, n) => (n === i ? { ...r, detail: `${r.detail} (altered)` } : r));
    const out: Step[] = [{ tone: "info", title: `Row ${row.seq} altered in a copy`, text: `Detail changed from “${row.detail}” to “${copy[i].detail}”. The hash and signature were left as they were.` }];
    setSteps([...out]);
    const bad = await verify(copy);
    out.push({ tone: bad.ok ? "ok" : "bad", title: bad.ok ? "The altered copy passed. This should not happen." : `Verification failed at row ${bad.first_bad}`, text: `${bad.reason}. ${bad.checked} rows were sent.` });
    setSteps([...out]);
    const good = await verify(real);
    out.push({ tone: good.ok ? "ok" : "bad", title: good.ok ? "Row restored, the chain verifies again" : `The restored chain fails at row ${good.first_bad}`, text: `${good.reason}. ${good.checked} rows were checked.` });
    setSteps([...out]);
  });
  const csv = () => { download("promaan-audit-log.csv", toCsv(["Seq", "Time (UTC)", "Actor", "Role", "Workspace", "Action", "Target", "Detail", "Previous hash", "Hash", "Signature"], shown.map((r) => [r.seq, r.at, person(r.actor), ROLE_LABEL[r.role], r.org_id, r.action, r.target, r.detail, r.prev_hash, r.hash, r.sig])), "text/csv;charset=utf-8"); toast.success(`${shown.length} rows saved`); };
  return (
    <div className="grid gap-8">
      <Card>
        <Heading note={`${rows.length} events: ${SEED.audit_logs.length} from the seed, ${audit.length} from this browser.`}>Check the chain</Heading>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={busy} onClick={() => void verifyAll()}><ShieldCheck aria-hidden className="size-4" />Verify chain</Button>
          <Button disabled={busy} onClick={() => void tamper()}><FlaskConical aria-hidden className="size-4" />Tamper test</Button>
        </div>
        <div aria-live="polite" className="mt-4 grid gap-3 empty:mt-0">
          {verdict && <Notice tone={verdict.ok ? "ok" : "bad"} title={verdict.ok ? `Chain verified: ${verdict.checked} rows` : `Chain broken at row ${verdict.first_bad}`}>{verdict.reason}.</Notice>}
          {steps.length > 0 && <ol className="grid gap-2">{steps.map((s, i) => <li key={i}><Notice tone={s.tone} title={`${i + 1}. ${s.title}`}><span className="break-words">{s.text}</span></Notice></li>)}</ol>}
        </div>
        <p className="mt-4 max-w-3xl text-sm text-mute">A chain that verifies proves that no listed row was changed, removed from the middle or reordered since the server signed it. It does not prove that a visitor&apos;s log is complete: that log lives in the browser, and the server signs each event but does not store it.</p>
      </Card>
      <section aria-labelledby="log">
        <Heading note="Newest first. Times are in Dhaka." action={<Button onClick={csv}><Download aria-hidden className="size-4" />Export CSV</Button>}><span id="log">Events</span></Heading>
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Actor">{(id) => <Select id={id} value={f.actor} onChange={(e) => set("actor", e.target.value)}><option value="">Everyone</option>{uniq("actor").map((x) => <option key={x} value={x}>{person(x)}</option>)}</Select>}</Field>
          <Field label="Role">{(id) => <Select id={id} value={f.role} onChange={(e) => set("role", e.target.value)}><option value="">All roles</option>{uniq("role").map((x) => <option key={x} value={x}>{ROLE_LABEL[x as Row["role"]]}</option>)}</Select>}</Field>
          <Field label="Action">{(id) => <Select id={id} value={f.action} onChange={(e) => set("action", e.target.value)}><option value="">All actions</option>{uniq("action").map((x) => <option key={x} value={x}>{x}</option>)}</Select>}</Field>
          <Field label="Search">{(id) => <Input id={id} type="search" value={f.text} placeholder="Target or detail" onChange={(e) => set("text", e.target.value)} />}</Field>
        </div>
        {shown.length ? <Table caption="Audit events" head={["Row", "Time", "Actor", "Action", "Target and detail", "Hash"]}>{shown.slice(at * PAGE, at * PAGE + PAGE).map((r) => (
          <tr key={r.id}><td className="tabular-nums">{r.seq}</td><td className="whitespace-nowrap tabular-nums">{formatInZone(r.at, "Asia/Dhaka")}</td><td className="whitespace-nowrap">{person(r.actor)}<span className="block text-xs text-mute">{ROLE_LABEL[r.role]}</span></td><td><Pill tone="mute" icon={false}>{r.action}</Pill></td><td className="min-w-56 max-w-md break-words">{r.target}<span className="block text-xs text-mute">{r.detail}</span></td><td className="whitespace-nowrap font-mono text-xs">{r.hash.slice(0, 12)}<span className="block text-mute">{r.sig ? "signed" : "signature loads with the page"}</span></td></tr>))}</Table> : <Empty title="No event matches these filters." action={<Button onClick={() => { setF({ actor: "", role: "", action: "", text: "" }); setPage(0); }}>Clear filters</Button>} />}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm"><p className="text-mute">{shown.length} events, page {at + 1} of {pages}</p><div className="flex gap-2"><Button disabled={at === 0} onClick={() => setPage(at - 1)}>Newer</Button><Button disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>Older</Button></div></div>
      </section>
    </div>
  );
}
