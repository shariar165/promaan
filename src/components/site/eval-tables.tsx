/** Test results from public/eval.json, shared by /data, /security and /docs. Nothing here is typed by hand. */
import { Notice, Pill, Stat, Table } from "@/components/ui";
import { EVAL, type EvalCase } from "@/lib/eval-data";

/** Works for shares (0 to 1) and for percentages. */
export const pct = (n: number) => `${(Math.round((n <= 1 ? n * 100 : n) * 10) / 10).toLocaleString("en-US")}%`;
const when = EVAL.generated_at ? new Date(EVAL.generated_at).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }) : "";
export const EvalStamp = () => <p className="mt-2 text-xs text-mute">{when ? <>Written by scripts/eval.ts on {when} UTC. Raw file: <a className="text-stamp underline underline-offset-4" href="/eval.json">/eval.json</a></> : "Written by scripts/eval.ts."}</p>;
const Missing = () => <Notice tone="warn" title="No results stored yet">Run <code>npx tsx scripts/eval.ts</code>. This page shows only what that script writes to public/eval.json.</Notice>;
const Result = ({ pass }: { pass: boolean }) => <Pill tone={pass ? "ok" : "bad"}>{pass ? "Pass" : "Fail"}</Pill>;

export function ExtractorResults() {
  const x = EVAL.extractor;
  if (!x.docs.length) return <Missing />;
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4"><Stat label="Precision" value={pct(x.precision)} note="Found items that match a label" /><Stat label="Recall" value={pct(x.recall)} note="Labels that were found" /><Stat label="Type accuracy" value={pct(x.type_accuracy)} note="Matched items with the right type" /><Stat label="Strength accuracy" value={pct(x.strength_accuracy)} note="Must, should or may" /></div>
      <Table caption="Extractor results for each labelled sample" head={["Sample", "Labels", "Found", "Matched", "Precision", "Recall", "Type", "Strength"]}>
        {x.docs.map((d) => <tr key={d.key} className="tabular-nums"><td className="min-w-52 font-medium">{d.name}</td><td>{d.labels}</td><td>{d.found}</td><td>{d.matched}</td><td>{pct(d.precision)}</td><td>{pct(d.recall)}</td><td>{pct(d.type_accuracy)}</td><td>{pct(d.strength_accuracy)}</td></tr>)}
      </Table>
      {x.limits.length > 0 && <><h3 className="mt-5 text-lg">Limits of this measurement</h3><ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{x.limits.map((l) => <li key={l}>{l}</li>)}</ul></>}
      <EvalStamp />
    </>
  );
}
export function CaseTable({ cases, caption }: { cases: EvalCase[]; caption: string }) {
  return (
    <Table caption={caption} head={["Test", "Expected", "Actual", "Result"]}>
      {cases.map((c) => <tr key={c.name}><td className="min-w-52 font-medium">{c.name}</td><td className="min-w-40">{c.expected}</td><td className="min-w-40">{c.actual}</td><td><Result pass={c.pass} /></td></tr>)}
    </Table>
  );
}
export function GoldenResults() {
  const g = EVAL.golden;
  return g.cases.length ? <><p className="mb-3 text-sm"><strong className="tabular-nums">{g.passed} of {g.total}</strong> golden tests pass.</p><CaseTable cases={g.cases} caption="Golden tests" /><EvalStamp /></> : <Missing />;
}
export function GuardResults() {
  const g = EVAL.guard;
  if (!g.cases.length) return <Missing />;
  return (
    <>
      <p className="mb-3 text-sm"><strong className="tabular-nums">{g.passed} of {g.total}</strong> cases pass.</p>
      <Table caption="Injection, policy and privacy tests" head={["Kind", "Test", "Input", "Expected", "Actual", "Result"]}>
        {g.cases.map((c) => <tr key={c.name}><td className="capitalize">{c.kind}</td><td className="min-w-44 font-medium">{c.name}</td><td className="min-w-64 break-words font-serif">{c.input}</td><td className="min-w-36">{c.expected}</td><td className="min-w-36">{c.actual}</td><td><Result pass={c.pass} /></td></tr>)}
      </Table>
      <EvalStamp />
    </>
  );
}
