import type { Metadata } from "next";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import Link from "next/link";
import { Block, PublicPage } from "@/components/public-page";
import { RouteChecks, type Clause } from "@/components/site/route-checks";
import { Table } from "@/components/ui";
import { SEED } from "@/lib/seed";

export const metadata: Metadata = { title: "Self-audit" };
export const dynamic = "force-static";

const REPO = "https://github.com/shariar165/promaan";
const DECLARED = { tone: "info", word: "Declared by entrant" } as const;
/** Read at build time: the page is static, so these numbers belong to the prompt that was shipped. */
function measurePrompt() {
  try {
    const text = readFileSync(join(process.cwd(), "PROMAAN_PROMPT.md"), "utf8");
    return { words: text.trim().split(/\s+/).length, chars: text.length };
  } catch { return null; }
}
const n = (x: number) => x.toLocaleString("en-US");

export default function Page() {
  const prompt = measurePrompt();
  const promptOk = !!prompt && prompt.words >= 150 && prompt.chars <= 20000;
  const HOW: Record<string, Omit<Clause, "ref" | "quote">> = {
    "1.1": { how: "Code cannot see the chat. The prompt is published word for word on", link: { href: "/prompt", label: "/prompt" }, fixed: DECLARED },
    "1.2": { how: prompt ? `Counted at build time in PROMAAN_PROMPT.md: ${n(prompt.words)} words, ${n(prompt.chars)} characters.` : "PROMAAN_PROMPT.md could not be read when this page was built.", fixed: prompt ? { tone: promptOk ? "ok" : "bad", word: promptOk ? "Pass" : "Fail" } : { tone: "warn", word: "Not measured" } },
    "1.3": { how: "Code cannot see the chat.", fixed: DECLARED },
    "1.4": { how: "Code cannot check who worked on the entry.", fixed: DECLARED },
    "2.1": { how: "The home page and the app must answer on this address:", routes: ["/", "/app"], origin: true },
    "2.2": { how: "Open the link to check it:", link: { href: REPO, label: REPO.replace("https://", "") }, fixed: DECLARED },
    "2.3": { how: "The app has no video. What was sent with the entry cannot be seen from here.", fixed: DECLARED },
    "3.1": { how: "Live request without cookies to / and /app.", routes: ["/", "/app"] },
    "3.2": { how: "Live request without cookies to /demo-user and /demo-admin.", routes: ["/demo-user", "/demo-admin"] },
    "3.3": { how: "Live request without cookies to /admin, /audit, /data and /security.", routes: ["/admin", "/audit", "/data", "/security"] },
    "3.4": { how: "Live request without cookies to /architecture, /docs, /prompt and /self-audit.", routes: ["/architecture", "/docs", "/prompt", "/self-audit"] },
    "3.5": { how: "Live request without cookies to /presentation and /pitchdeck.", routes: ["/presentation", "/pitchdeck"] },
  };
  const clauses: Clause[] = SEED.requirements.filter((r) => r.opportunity_id === "bid-zero").map((r) => ({ ref: r.ref, quote: r.quote, ...(HOW[r.ref] ?? { how: "No automatic check.", fixed: DECLARED }) }));
  const SHOWN: Record<string, [string, string][]> = {
    "4.1": [["/prompt", "The master prompt"], ["/app", "Pipeline"], ["/app/matrix?bid=bid-health", "Matrix with source quotes"], ["/app/studio?bid=bid-health", "Studio with Proof Lines"], ["/docs#tests", "Test results"]],
    "4.2": [["/", "Three-minute judge tour"], ["/demo-user", "Guided tour in English and Bangla"], ["/app/review?bid=bid-health", "Blockers that link to their fix"]],
    "4.3": [["/security", "Roles, controls and tests"], ["/data", "Privacy class for each field"], ["/audit", "Signed log and tamper test"], ["/demo-admin", "Blocked actions with a reason"]],
  };
  return (
    <PublicPage wide title="Self-audit" intro={<>The contest is the RFP, and this app is the answer. Each rule is handled like a requirement: a quote, a check and a result. What code cannot check is marked &ldquo;Declared by entrant&rdquo;.</>}>
      <Block id="rules" title="Rulebook as requirements" note="Quotes come from the rulebook as it was entered in this workspace (bid “Zero to Launch rulebook”).">
        <RouteChecks clauses={clauses} />
      </Block>
      <Block id="weights" title="Scoring weights" note="Where to look in the app for each part of the score.">
        <Table caption="Scoring weights" head={["Clause", "Criterion", "Points", "Where it is shown"]}>
          {SEED.criteria.filter((c) => c.opportunity_id === "bid-zero").map((c) => (
            <tr key={c.id}><td className="tabular-nums">{c.ref}</td><td className="font-medium">{c.title}</td><td className="tabular-nums">{c.weight}</td>
              <td><ul className="flex flex-wrap gap-x-5">{(SHOWN[c.ref] ?? []).map(([href, label]) => <li key={href}><Link href={href} className="inline-flex min-h-11 items-center text-stamp underline underline-offset-4">{label}</Link></li>)}</ul></td></tr>
          ))}
        </Table>
      </Block>
    </PublicPage>
  );
}
