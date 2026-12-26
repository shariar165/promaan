/** Calendar file per RFC 5545: CRLF line ends, lines folded at 75 octets, UTC times, escaped text. */
import { DEMO_NOW } from "./time";

export type IcsEvent = { uid: string; title: string; start: string; minutes?: number; description?: string };
export const escapeIcs = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** 2027-01-14T11:00:00.000Z becomes 20270114T110000Z. */
export const icsTime = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
/** Folds by octets, not characters, so Bangla titles stay valid. */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  let out = "", size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > 75) { out += "\r\n "; size = 1; }
    out += ch; size += n;
  }
  return out;
}
export function buildIcs(name: string, events: IcsEvent[], stamp: string = DEMO_NOW): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Promaan//Bid schedule//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${escapeIcs(name)}`];
  for (const e of events) {
    const end = new Date(Date.parse(e.start) + (e.minutes ?? 30) * 60_000).toISOString();
    lines.push("BEGIN:VEVENT", `UID:${escapeIcs(e.uid)}@promaan`, `DTSTAMP:${icsTime(stamp)}`, `DTSTART:${icsTime(e.start)}`, `DTEND:${icsTime(end)}`, `SUMMARY:${escapeIcs(e.title)}`);
    if (e.description) lines.push(`DESCRIPTION:${escapeIcs(e.description)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
