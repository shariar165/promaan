/** Browser helper for the API: opens a session when there is none, and turns errors into readable reasons. */
import type { AiRequest, AiResult, SessionInfo } from "./contracts";

export class ApiFail extends Error {
  constructor(public status: number, public code: string, reason: string) { super(reason); }
}
let currentProfile = "p-nusrat";
/** The latest session call. Every guarded request waits for it, so a request never goes out before its cookie. */
let session: Promise<SessionInfo> | null = null;
export const setCurrentProfile = (id: string) => { currentProfile = id; };
export function openSession(profile_id = currentProfile): Promise<SessionInfo> {
  currentProfile = profile_id;
  const call = fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ profile_id }) }).then(async (r) => {
    if (!r.ok) throw new ApiFail(r.status, "session", "The session could not be opened.");
    return (await r.json()) as SessionInfo;
  });
  session = call;
  call.catch(() => { if (session === call) session = null; });
  return call;
}
const OPEN = /^\/api\/(health|self-audit|audit\/verify)$/;
export async function api<T>(path: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<T> {
  const call = () => fetch(path, { method, headers: body === undefined ? undefined : { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!OPEN.test(path) && method !== "GET") await (session ?? openSession()).catch(() => {});
  let r = await call();
  if (r.status === 401) { await openSession(); r = await call(); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiFail(r.status, data.error ?? "error", data.reason ?? "Something went wrong. Please try again.");
  return data as T;
}
export const runAi = <T extends AiRequest["task"]>(req: Extract<AiRequest, { task: T }>) => api<AiResult<T>>("/api/ai", req);
