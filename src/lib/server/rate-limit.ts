/**
 * Sliding-window limit kept in memory. Best effort: each function instance counts on its own,
 * and a new session starts a new count. It protects the free model quota, it is not a security control.
 */
const windows = new Map<string, number[]>();
const MAX_KEYS = 5000;

export function rateLimit(key: string, max = 10, windowMs = 60_000, now = Date.now()): { ok: true; left: number } | { ok: false; retryInSeconds: number } {
  const recent = (windows.get(key) ?? []).filter((t) => t > now - windowMs);
  if (recent.length >= max) {
    windows.set(key, recent);
    return { ok: false, retryInSeconds: Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000)) };
  }
  if (!windows.has(key) && windows.size >= MAX_KEYS) windows.delete(windows.keys().next().value as string);
  windows.set(key, [...recent, now]);
  return { ok: true, left: max - recent.length - 1 };
}
