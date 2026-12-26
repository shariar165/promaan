import { NextResponse } from "next/server";
import { SessionRequest } from "@/lib/contracts";
import { COOKIE, cookieOptions, fail, readBody, readSession, sealSession } from "@/lib/server/session";

export async function GET() {
  const s = await readSession();
  return s ? NextResponse.json({ profile_id: s.profile_id, name: s.name, role: s.role, org_id: s.org_id }) : fail(401, "no_session", "No session yet.");
}
export async function POST(req: Request) {
  const b = await readBody(req, SessionRequest);
  if (b.bad) return b.bad;
  const sealed = sealSession(b.data.profile_id);
  if (!sealed) return fail(404, "unknown_profile", "No such demo person.");
  const { sid: _sid, ...info } = sealed.session;
  const res = NextResponse.json(info);
  res.cookies.set(COOKIE, sealed.value, cookieOptions);
  return res;
}
