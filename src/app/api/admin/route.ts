import { NextResponse } from "next/server";
import type { Action } from "@/lib/authorize";
import { AdminRequest } from "@/lib/contracts";
import { guard, readBody, readSession, fail } from "@/lib/server/session";

const OTHER: Partial<Record<AdminRequest["action"], Action>> = {
  "workspace.delete": "workspace.delete", "workspace.restore": "workspace.delete", "sandbox.reset": "bid.view", "automation.toggle": "automation.run",
};

/** Checks the role for an admin change. The change itself lives in the visitor's own sandbox. */
export async function POST(req: Request) {
  if (!(await readSession())) return fail(401, "no_session", "Open the app first, or POST /api/session with a profile_id.");
  const b = await readBody(req, AdminRequest, 4000);
  if (b.bad) return b.bad;
  const g = await guard(OTHER[b.data.action] ?? "admin.edit");
  if (g.denied) return g.denied;
  return NextResponse.json({ ok: true, at: new Date().toISOString() });
}
