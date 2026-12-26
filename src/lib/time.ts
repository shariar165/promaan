/** Demo clock and time-zone helpers. All business logic uses DEMO_NOW; only audit times are real. */
export const DEMO_NOW = "2026-12-26T11:00:00.000Z"; // Saturday Dec 26, 2026, 5 pm in Dhaka
export const nowMs = () => Date.parse(DEMO_NOW);
export const DAY = 86_400_000;
export const HOUR = 3_600_000;

function offsetMs(utcMs: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
  }).formatToParts(new Date(utcMs));
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) - Math.floor(utcMs / 1000) * 1000;
}

/** Wall-clock time in a zone to a UTC ISO string. */
export function zonedToUtc(y: number, m: number, d: number, h: number, min: number, timeZone: string): string {
  const guess = Date.UTC(y, m - 1, d, h, min);
  let utc = guess - offsetMs(guess, timeZone);
  utc = guess - offsetMs(utc, timeZone);
  return new Date(utc).toISOString();
}

/** "14 Jan 2027, 17:00" in the given zone. */
export function formatInZone(iso: string, timeZone: string, lang: string = "en", withTime = true): string {
  return new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", {
    timeZone, day: "numeric", month: "short", year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" as const } : {}),
  }).format(new Date(iso));
}
export const timeInZone = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
export const zoneCity = (tz: string) => (tz.split("/").pop() ?? tz).replace(/_/g, " ");
/** Whole days left from the demo clock; negative when past. */
export function daysLeft(iso: string | null, from = nowMs()): number | null {
  if (!iso) return null;
  const diff = Date.parse(iso) - from;
  return diff < 0 ? Math.floor(diff / DAY) : Math.ceil(diff / DAY);
}
export const addDays = (iso: string, days: number) => new Date(Date.parse(iso) + days * DAY).toISOString();
export const isExpired = (expires_on: string | null, from = nowMs()) => !!expires_on && Date.parse(expires_on) < from;
