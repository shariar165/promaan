/** Browser helper for the API: opens a session when there is none, and turns errors into readable reasons. */
import type { AiRequest, AiResult } from "./contracts";

export class ApiFail extends Error {
  constructor(public status: number, public code: string, reason: string) { super(reason); }
}
let opening: Promise<unknown> | null = null;
let currentProfile = "p-nusrat";
export const setCurrentProfile = (id: string) => { currentProfile = id; };
export async function openSession(profile_id = currentProfile) {
  currentProfile = profile_id;
  const r = await fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ profile_id }) });
  if (!r.ok) throw new ApiFail(r.status, "session", "The session could not be opened.");
  return r.json() as Promise<import("./contracts").SessionInfo>;
}
export async function api<T>(path: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<T> {
  const call = () => fetch(path, { method, headers: body === undefined ? undefined : { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  let r = await call();
  if (r.status === 401) {
    opening ??= openSession().finally(() => { opening = null; });
    await opening;
    r = await call();
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiFail(r.status, data.error ?? "error", data.reason ?? "Something went wrong. Please try again.");
  return data as T;
}
export const runAi = <T extends AiRequest["task"]>(req: Extract<AiRequest, { task: T }>) => api<AiResult<T>>("/api/ai", req);
