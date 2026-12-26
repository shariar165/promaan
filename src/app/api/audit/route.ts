import { NextResponse } from "next/server";
import { AuditAppend } from "@/lib/contracts";
import { appendRow, seedChain } from "@/lib/server/audit";
import { fail, readBody, readSession } from "@/lib/server/session";

/** The signed seed chain is public: it holds synthetic events only. */
export async function GET() {
  return NextResponse.json({ rows: seedChain() });
}
/** Adds time, hash and signature to one event. The row then lives in the visitor's own sandbox. */
export async function POST(req: Request) {
  const session = await readSession();
  if (!session) return fail(401, "no_session", "Open the app first.");
  const b = await readBody(req, AuditAppend, 4000);
  if (b.bad) return b.bad;
  return NextResponse.json({ row: appendRow(session, b.data.seq, b.data.prev_hash, b.data.event) });
}
