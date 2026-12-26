"use client";
/** The rulebook table with live results: clauses 3.x take theirs from GET /api/self-audit. */
import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button, Heading, Notice, Pill, Stat, Table, type Tone } from "@/components/ui";
import { api } from "@/lib/client";
import { PUBLIC_ROUTES, type SelfAudit } from "@/lib/contracts";

/** One clause of the rulebook. `routes` are checked live; `fixed` is a result that was measured at build time or declared. */
export type Clause = { ref: string; quote: string; how: string; routes?: string[]; fixed?: { tone: Tone; word: string }; origin?: boolean; link?: { href: string; label: string } };
const noop = () => () => {};
export function RouteChecks({ clauses }: { clauses: Clause[] }) {
  const [data, setData] = useState<SelfAudit | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");
  const load = useCallback(() => api<SelfAudit>("/api/self-audit").then((d) => { setData(d); setError(""); }, (e: Error) => setError(e.message)).finally(() => setBusy(false)), []);
  useEffect(() => { void load(); }, [load]);
  const find = (route: string) => data?.checks.find((c) => c.route === route);
  const live = (routes: string[]): ReactNode => {
    if (!data) return <Pill tone="mute">{busy ? "Checking" : "Not checked"}</Pill>;
    const bad = routes.filter((r) => !find(r)?.ok);
    return bad.length ? <Pill tone="bad">Fail: {bad.join(", ")}</Pill> : <Pill tone="ok">Pass, {routes.length} of {routes.length}</Pill>;
  };
  return (
    <>
      <Table caption="Rulebook requirements" head={["Clause", "Requirement, word for word", "How it is checked", "Result"]}>
        {clauses.map((c) => (
          <tr key={c.ref}>
            <td className="font-medium tabular-nums">{c.ref}</td>
            <td className="min-w-56"><span className="font-serif text-base">{c.quote}</span></td>
            <td className="min-w-56 text-mute">{c.how}{c.link && <> <a href={c.link.href} className="break-all text-stamp underline underline-offset-4">{c.link.label}</a></>}{c.origin && origin && <> <a href={origin} className="break-all text-stamp underline underline-offset-4">{origin}</a></>}</td>
            <td className="min-w-40">{c.fixed ? <Pill tone={c.fixed.tone}>{c.fixed.word}</Pill> : live(c.routes ?? [])}</td>
          </tr>
        ))}
      </Table>
      <div className="mt-12" id="routes">
        <Heading note="The server requests each public route on this site without cookies, reads the HTML and looks for the heading." action={<Button onClick={() => { setBusy(true); void load(); }} disabled={busy}><RefreshCw aria-hidden className={busy ? "size-4 animate-spin" : "size-4"} />{busy ? "Checking" : "Run again"}</Button>}>Live route checks</Heading>
        <div aria-live="polite">
          {error && <Notice tone="bad" title="The check could not run" className="mb-4">{error}</Notice>}
          <div className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-3"><Stat label="Routes passed" value={data ? `${data.passed} / ${data.total}` : "–"} /><Stat label="Last run" value={data ? new Date(data.at).toLocaleTimeString("en-GB") : "–"} note={data ? new Date(data.at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "Waiting for the first result"} /></div>
        </div>
        <Table caption="Live route checks" head={["Route", "Status", "Heading it must contain", "Time", "Result"]}>
          {PUBLIC_ROUTES.map((r) => {
            const c = find(r.href);
            return (
              <tr key={r.href}>
                <td><a href={r.href} className="font-mono text-stamp underline underline-offset-4">{r.href}</a></td>
                <td className="tabular-nums">{c ? c.status || "No answer" : "–"}</td>
                <td>{r.heading}{c && <span className="text-mute"> ({c.heading ? "found" : "not found"})</span>}</td>
                <td className="tabular-nums">{c ? `${Math.round(c.ms)} ms` : "–"}</td>
                <td>{c ? <Pill tone={c.ok ? "ok" : "bad"}>{c.ok ? "Pass" : "Fail"}</Pill> : <Pill tone="mute">{busy ? "Checking" : "Not checked"}</Pill>}</td>
              </tr>
            );
          })}
        </Table>
      </div>
    </>
  );
}
