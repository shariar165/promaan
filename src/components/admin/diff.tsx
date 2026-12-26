/** Word diff between two prompt versions, by longest common subsequence. */
export type Part = { kind: "same" | "add" | "del"; text: string };
export function wordDiff(before: string, after: string): Part[] {
  const a = before.split(/(\s+)/).filter(Boolean), b = after.split(/(\s+)/).filter(Boolean);
  const len = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) len[i][j] = a[i] === b[j] ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
  const out: Part[] = [];
  const push = (kind: Part["kind"], text: string) => { const last = out.at(-1); if (last?.kind === kind) last.text += text; else out.push({ kind, text }); };
  let i = 0, j = 0;
  while (i < a.length && j < b.length) { if (a[i] === b[j]) { push("same", a[i]); i++; j++; } else if (len[i + 1][j] >= len[i][j + 1]) push("del", a[i++]); else push("add", b[j++]); }
  while (i < a.length) push("del", a[i++]);
  while (j < b.length) push("add", b[j++]);
  return out;
}
export function Diff({ before, after }: { before: string; after: string }) {
  return <p className="whitespace-pre-wrap break-words rounded-md border bg-card p-3 text-sm leading-relaxed">{wordDiff(before, after).map((p, i) => p.kind === "add" ? <ins key={i} className="bg-ok-soft text-ok-ink">{p.text}</ins> : p.kind === "del" ? <del key={i} className="bg-bad-soft text-bad-ink">{p.text}</del> : <span key={i}>{p.text}</span>)}</p>;
}
