import { NextResponse } from "next/server";
import { AiRequest } from "@/lib/contracts";
import { evidenceOwner, runTask } from "@/lib/server/ai/tasks";
import { rateLimit } from "@/lib/server/rate-limit";
import { fail, guard, readBody } from "@/lib/server/session";

export const maxDuration = 60;

/** One route, five tasks: classify, draft, rewrite, evaluate, copilot. Shapes are in lib/contracts.ts. */
export async function POST(req: Request) {
  const g = await guard("ai.run");
  if (g.denied) return g.denied;
  const b = await readBody(req, AiRequest);
  if (b.bad) return b.bad;
  const limit = rateLimit(`ai:${g.session.sid}`, 10, 60_000);
  if (!limit.ok) {
    const res = fail(429, "rate_limited", `This session made 10 AI calls in one minute. Try again in ${limit.retryInSeconds} seconds.`);
    res.headers.set("retry-after", String(limit.retryInSeconds));
    return res;
  }
  const evidence = "evidence" in b.data ? b.data.evidence : [];
  if (evidence.some((c) => c.class === "Restricted")) return fail(400, "restricted_evidence", "Restricted evidence never leaves the browser. Remove it from the request, or change its class in the library.");
  if (evidence.some((c) => c.org_id !== g.session.org_id || (evidenceOwner(c.evidence_id) ?? c.org_id) !== g.session.org_id)) return fail(403, "other_workspace", "This evidence belongs to another workspace.");
  return NextResponse.json(await runTask(b.data), { headers: { "cache-control": "no-store" } });
}
