/** Saves text or a blob as a file from the browser. */
export function download(name: string, content: string | Blob, mime = "text/plain;charset=utf-8") {
  const url = URL.createObjectURL(typeof content === "string" ? new Blob([content], { type: mime }) : content);
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
/** CSV cell that is safe in spreadsheets: quotes escaped, formulas disarmed. */
export const csvCell = (v: unknown) => { const s = String(v ?? ""); return `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
export const toCsv = (head: string[], rows: unknown[][]) => "\uFEFF" + [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
