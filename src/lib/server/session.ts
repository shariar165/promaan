/** Signed httpOnly session cookie. The role is read here and nowhere else, never from the request body. */
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { authorize, type Action } from "../authorize";
import type { SessionInfo } from "../contracts";
import type { Role } from "../schema";
import { PEOPLE } from "./people";

export const COOKIE = "promaan_session";
const SECRET = process.env.SESSION_SECRET || "promaan-local-development-secret";
export const secretState = () => (process.env.SESSION_SECRET ? "set" : "development fallback") as "set" | "development fallback";
export const hmac = (text: string, purpose: string) => createHmac("sha256", `${SECRET}:${purpose}`).update(text).digest("hex");
export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export type Session = SessionInfo & { sid: string };

export function sealSession(profile_id: string, role?: Role): { value: string; session: Session } | null {
  const p = PEOPLE.find((x) => x.id === profile_id);
  if (!p) return null;
  const session: Session = { profile_id: p.id, name: p.name, role: role ?? p.role, org_id: p.org_id, sid: randomUUID() };
  const body = Buffer.from(JSON.stringify(session)).toString("base64url");
  return { value: `${body}.${hmac(body, "session")}`, session };
}
export function openSession(value: string | undefined): Session | null {
  if (!value) return null;
  const [body, sig] = value.split(".");
  if (!body || !sig || !safeEqual(sig, hmac(body, "session"))) return null;
  try { return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Session; } catch { return null; }
}
export const readSession = async () => openSession((await cookies()).get(COOKIE)?.value);
export const cookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 7 };

export const fail = (status: number, error: string, reason: string) => NextResponse.json({ error, reason }, { status });
/** Every guarded route starts here: 401 without a valid cookie, 403 when the policy table says no. */
export async function guard(action: Action, ctx: { authorId?: string | null } = {}): Promise<{ session: Session; denied?: undefined } | { session?: undefined; denied: NextResponse }> {
  const session = await readSession();
  if (!session) return { denied: fail(401, "no_session", "Open the app first, or POST /api/session with a profile_id.") };
  const v = authorize(session.role, action, { actorId: session.profile_id, authorId: ctx.authorId });
  return v.ok ? { session } : { denied: fail(403, "forbidden", v.reason) };
}
/** Reads and validates a JSON body with a size limit. */
export async function readBody<T>(req: Request, schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } } }, maxBytes = 200_000): Promise<{ data: T; bad?: undefined } | { data?: undefined; bad: NextResponse }> {
  const text = await req.text();
  if (text.length > maxBytes) return { bad: fail(413, "too_large", `The request is over ${Math.round(maxBytes / 1000)} KB.`) };
  let json: unknown;
  try { json = JSON.parse(text); } catch { return { bad: fail(400, "bad_json", "The request body is not valid JSON.") }; }
  const r = schema.safeParse(json);
  if (!r.success) return { bad: fail(400, "invalid", r.error.issues.slice(0, 3).map((i) => `${i.path.map(String).join(".")}: ${i.message}`).join("; ")) };
  return { data: r.data };
}
