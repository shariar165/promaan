import { NextResponse } from "next/server";
import { PUBLIC_ROUTES, type RouteCheck, type SelfAudit } from "@/lib/contracts";
import { fail } from "@/lib/server/session";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** The address this request came in on. The check never leaves that host. */
function ownOrigin(req: Request): string | null {
  const url = new URL(req.url);
  const first = (name: string) => req.headers.get(name)?.split(",")[0].trim();
  const host = first("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  if (!/^[a-z0-9.-]+(?::\d{1,5})?$/i.test(host)) return null;
  const local = /^(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(host);
  // On Vercel only the deployment's own domains reach this function. Elsewhere only localhost is accepted.
  if (!local && !process.env.VERCEL && host !== url.host) return null;
  return `${local ? (first("x-forwarded-proto") === "https" ? "https" : "http") : "https"}://${host}`;
}
const plain = (html: string) => html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/\s+/g, " ").toLowerCase();

async function look(origin: string, route: string, heading: string): Promise<RouteCheck> {
  const started = Date.now();
  try {
    const res = await fetch(`${origin}${route}`, { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(8000), headers: { accept: "text/html" } });
    const found = plain(await res.text()).includes(heading.toLowerCase());
    return { route, status: res.status, ok: res.status === 200 && found, heading: found, ms: Date.now() - started };
  } catch {
    return { route, status: 0, ok: false, heading: false, ms: Date.now() - started };
  }
}
/** Opens every public route the way a visitor without cookies would, and looks for its heading in the HTML. */
export async function GET(req: Request) {
  const origin = ownOrigin(req);
  if (!origin) return fail(400, "bad_host", "The self-audit only checks the site it runs on.");
  const checks = await Promise.all(PUBLIC_ROUTES.map((r) => look(origin, r.href, r.heading)));
  const body: SelfAudit = { origin, at: new Date().toISOString(), passed: checks.filter((c) => c.ok).length, total: checks.length, checks };
  return NextResponse.json(body, { headers: { "cache-control": "no-store" } });
}
