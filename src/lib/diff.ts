/** Word diff for section versions: a plain longest-common-subsequence table, with equal ends trimmed first. */
export type DiffPart = { kind: "same" | "add" | "del"; text: string };
const MAX_CELLS = 6_000_000;

export function diffWords(before: string, after: string): DiffPart[] {
  const a = before.split(/\s+/).filter(Boolean), b = after.split(/\s+/).filter(Boolean);
  let start = 0, endA = a.length, endB = b.length;
  while (start < endA && start < endB && a[start] === b[start]) start++;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  const parts: DiffPart[] = [];
  const push = (kind: DiffPart["kind"], words: string[]) => {
    if (!words.length) return;
    const last = parts.at(-1);
    if (last?.kind === kind) last.text += ` ${words.join(" ")}`;
    else parts.push({ kind, text: words.join(" ") });
  };
  push("same", a.slice(0, start));
  const m = endA - start, n = endB - start;
  if (m * n > MAX_CELLS) { push("del", a.slice(start, endA)); push("add", b.slice(start, endB)); }
  else {
    const t = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
    for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) t[i][j] = a[start + i] === b[start + j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
    let i = 0, j = 0;
    while (i < m || j < n) {
      if (i < m && j < n && a[start + i] === b[start + j]) { push("same", [a[start + i]]); i++; j++; }
      else if (i < m && (j >= n || t[i + 1][j] >= t[i][j + 1])) { push("del", [a[start + i]]); i++; }
      else { push("add", [b[start + j]]); j++; }
    }
  }
  push("same", a.slice(endA));
  return parts;
}

/** A version keeps one sentence per line with its citations, so a restored draft keeps its proof. */
export type VersionLine = { text: string; evidence_ids: string[]; requirement_ids: string[]; ai: boolean; cited: boolean };
const MARK = /\s*⟦([^|⟧]*)\|([^|⟧]*)\|(ai|person)⟧\s*$/;
export function packVersion(rows: { text: string; evidence_ids: string[]; requirement_ids: string[]; ai_written: boolean }[], max = 30000): string {
  let out = "";
  for (const r of rows) {
    const line = `${r.text.replace(/\s+/g, " ").trim()} ⟦${r.evidence_ids.join(",")}|${r.requirement_ids.join(",")}|${r.ai_written ? "ai" : "person"}⟧`;
    if (out.length + line.length + 1 > max) break;
    out += out ? `\n${line}` : line;
  }
  return out;
}
/** Older versions are plain text: `cited` is false and the caller looks for the proof again. */
export function unpackVersion(text: string, split: (t: string) => string[]): VersionLine[] {
  const ids = (s: string) => s.split(",").filter(Boolean);
  return text.split("\n").flatMap((line): VersionLine[] => {
    const m = line.match(MARK);
    if (m) return [{ text: line.replace(MARK, ""), evidence_ids: ids(m[1]), requirement_ids: ids(m[2]), ai: m[3] === "ai", cited: true }];
    return split(line).filter((t) => t.trim()).map((t) => ({ text: t, evidence_ids: [], requirement_ids: [], ai: true, cited: false }));
  });
}
