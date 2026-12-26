import { NextResponse } from "next/server";
import type { Action } from "@/lib/authorize";
import { ApproveRequest, type ApproveResult } from "@/lib/contracts";
import { guard, readBody, readSession, fail } from "@/lib/server/session";

const ACTION: Record<ApproveRequest["kind"], Action> = { section: "section.approve", signoff: "bid.signoff", evidence: "library.approve" };

/** Says whether this person may approve. The role comes from the signed cookie, never from the body. */
export async function POST(req: Request) {
  if (!(await readSession())) return fail(401, "no_session", "Open the app first, or POST /api/session with a profile_id.");
  const b = await readBody(req, ApproveRequest, 4000);
  if (b.bad) return b.bad;
  const g = await guard(ACTION[b.data.kind], { authorId: b.data.author_id });
  if (g.denied) return g.denied;
  const body: ApproveResult = { ok: true, by: g.session.profile_id, name: g.session.name, at: new Date().toISOString() };
  return NextResponse.json(body);
}
