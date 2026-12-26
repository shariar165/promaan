import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { AGENTS } from "@/agents/registry";
import { Block, PublicPage } from "@/components/public-page";
import { ExtractorResults, GoldenResults, GuardResults } from "@/components/site/eval-tables";
import { Pill, Table } from "@/components/ui";
import { AdminRequest, AiRequest, ApproveRequest, AuditAppend, AuditVerify, PUBLIC_ROUTES, SessionRequest } from "@/lib/contracts";
import { BID_FORMULA, READINESS_FORMULA } from "@/lib/tools/scores";

export const metadata: Metadata = { title: "Docs" };

const link = "text-stamp underline underline-offset-4";
const REPO = "https://github.com/shariar165/promaan";
const USER: [string, string, string][] = [
  ["Add a bid", "/app/intake", "Drop a PDF, DOCX or TXT of up to 10 MB and 150 pages, or paste text. Check the facts, then confirm the deadline and eligibility."],
  ["Work through the matrix", "/app/matrix", "Filter the requirements, assign owners, and copy the questions to the issuer. Export the matrix as CSV."],
  ["Decide", "/app/decision", "Read the gates, set the weights, then record bid, no-bid or hold with a reason. The decision carries your name."],
  ["Fill the library", "/app/library", "Add certificates, projects, CVs and policies with an owner, an expiry date and a class. Only approved, unexpired items can be cited."],
  ["Draft", "/app/studio", "Draft a section, then tap any sentence to see its proof. Each edit is checked again at once."],
  ["Review", "/app/review", "Read the readiness score and clear the blockers. A reviewer approves each section."],
  ["Plan", "/app/plan", "Follow the schedule, counted back from the deadline with a 24-hour buffer. Save it as an .ics file."],
  ["Submit", "/app/submit", "Go through the checklist, export the Word file, send the bid yourself, then log the receipt."],
  ["Ask", "/app/copilot", "Ask about a bid in English or Bangla, by text or voice. “How Promaan answered” shows agents, tools and sources."],
  ["Remember", "/app/memory", "See, edit, pause or delete what the workspace remembers. Consent, export and workspace deletion are here too."],
];
const ADMIN: [string, string][] = [
  ["Open the console", "Go to Demo admin. It opens the console as Imran Chowdhury, the workspace admin, with a role switcher."],
  ["Members", "Change a role. The server checks the policy table before the change is saved."],
  ["Library approvals", "Approve evidence so that it can be cited. Nobody approves an item of their own."],
  ["Agents", "Edit a prompt to make a new version, compare it with the last one, or switch an agent off."],
  ["Providers", "Approve or block Groq and OpenRouter. With both off, the app works offline."],
  ["Automations and flags", "Switch the automations on or off, and run one now. Each run is logged."],
  ["Data requests", "Follow requests to see, correct, export or delete data."],
  ["Audit", "Filter the log, export it as CSV, verify the chain and run the tamper test on the Audit page."],
];
type Route = { method: string; path: string; what: string; body: string; answer: string; errors: string; schema?: z.ZodType };
const API: Route[] = [
  { method: "GET", path: "/api/session", what: "The present demo session", body: "None", answer: "{ profile_id, name, role, org_id }", errors: "401 no_session" },
  { method: "POST", path: "/api/session", what: "Opens a session as a demo person and sets the signed cookie", body: "{ profile_id }", answer: "{ profile_id, name, role, org_id }", errors: "400 bad_json, invalid; 404 unknown_profile; 413 too_large", schema: SessionRequest },
  { method: "POST", path: "/api/ai", what: "One route, five tasks: classify, draft, rewrite, evaluate, copilot", body: "{ task, providers, synthetic, … }", answer: "{ mode, run, … } with the fields of the task", errors: "400 bad_json, invalid, restricted_evidence; 401 no_session; 403 forbidden, other_workspace; 413 too_large; 429 rate_limited", schema: AiRequest },
  { method: "POST", path: "/api/approve", what: "Approves a section or an evidence item, or signs off a bid", body: "{ kind, target_id, opportunity_id, author_id, note }", answer: "{ ok, by, name, at }", errors: "400 bad_json, invalid; 401 no_session; 403 forbidden; 413 too_large", schema: ApproveRequest },
  { method: "POST", path: "/api/admin", what: "Checks that the role may make an admin change", body: "{ action, target, detail }", answer: "{ ok, at }", errors: "400 bad_json, invalid; 401 no_session; 403 forbidden; 413 too_large", schema: AdminRequest },
  { method: "GET", path: "/api/audit", what: "The signed seed chain (synthetic events only)", body: "None", answer: "{ rows }", errors: "None" },
  { method: "POST", path: "/api/audit", what: "Adds the server's time, the hash and the signature to one event", body: "{ seq, prev_hash, event }", answer: "{ row }", errors: "400 bad_json, invalid; 401 no_session; 413 too_large (4 KB)", schema: AuditAppend },
  { method: "POST", path: "/api/audit/verify", what: "Checks each link, hash and signature of a chain", body: "{ rows }", answer: "{ ok, checked, first_bad, reason }", errors: "400 bad_json, invalid; 413 too_large (1.5 MB)", schema: AuditVerify },
  { method: "GET", path: "/api/self-audit", what: "Requests each public route without cookies and looks for its heading", body: "None", answer: "{ origin, at, passed, total, checks }", errors: "None" },
  { method: "GET", path: "/api/health", what: "State of the server: mode, providers, seed checksum", body: "None", answer: "{ ok, mode, providers, session_secret, seed_checksum, time }", errors: "None" },
];
const REAL: [string, string, string][] = [
  ["Reading documents", "Real. PDF, DOCX and TXT are read in your browser", "The sample documents are synthetic"],
  ["Requirements, quotes and pages", "Real. Code finds them in any text you add", "None"],
  ["Proof check and scores", "Real. Computed in code each time", "None"],
  ["AI drafting", "Real calls to Groq and OpenRouter when keys are set", "Without a provider, drafts are assembled from the library and marked offline"],
  ["People, firms, issuers, bids", "None", "All synthetic, except the contest rulebook"],
  ["AI runs and audit events in the seed", "New ones that you cause are real", "30 runs and 100 events were generated as history"],
  ["Sign-in", "The cookie is really signed and checked", "You choose a demo person; there is no password"],
  ["Storage", "Your changes are kept in your browser", "There is no server database"],
  ["Automations", "They run in the app, when it opens or when you press Run now", "No email or message is sent"],
  ["Submission", "Files and receipts are real", "Promaan never sends a bid to an issuer"],
  ["The clock", "Audit times are real", "Business dates use the demo clock: 26 December 2026, 17:00 in Dhaka"],
];
const LIMITS = [
  "The rate limit is best effort: each function instance counts on its own.",
  "The sandbox lives in one browser. It does not follow you to another device.",
  "Offline drafts are assembled from library passages, so they read plainly.",
  "Translation needs an AI provider. Offline, the text stays as it is.",
  "The extractor was measured on samples written by the team. Other documents may give lower results.",
  "A scanned PDF without text cannot be read. The app says so and offers paste.",
  "The proof check compares names, numbers, dates, certificates and wording. It does not judge whether the source itself is true.",
  "Redaction works by patterns and can miss personal data in an unusual form.",
];
const jsonSchema = (s: z.ZodType) => JSON.stringify(z.toJSONSchema(s, { io: "input", unrepresentable: "any" }), null, 2);

export default function Page() {
  return (
    <PublicPage wide title="Docs" intro={<>Guides, API reference, agents, test results and limits. The live app is at <Link href="/app" className={link}>/app</Link>, the code at <a href={REPO} className={link}>github.com/shariar165/promaan</a>.</>}>
      <nav aria-label="On this page" className="mb-10 border-y py-1"><ul className="flex flex-wrap gap-x-5">{[["user", "User guide"], ["admin", "Admin guide"], ["formulas", "Formulas"], ["api", "API reference"], ["agents", "Agent catalogue"], ["tests", "Test results"], ["real", "Real vs simulated"], ["limits", "Limits"], ["links", "Links"]].map(([id, l]) => <li key={id}><a href={`#${id}`} className="inline-flex min-h-11 items-center text-sm text-stamp underline-offset-4 hover:underline">{l}</a></li>)}</ul></nav>
      <Block id="user" title="User guide" note="From a new document to a logged receipt.">
        <ol className="divide-y border-y">{USER.map(([t, href, d], i) => <li key={href} className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[2rem_12rem_1fr]"><span className="font-serif text-lg tabular-nums text-mute">{i + 1}</span><Link href={href} className={`${link} font-medium`}>{t}</Link><span className="text-sm">{d}</span></li>)}</ol>
      </Block>
      <Block id="admin" title="Admin guide" note={<>For workspace admins and auditors. Start at <Link href="/demo-admin" className={link}>Demo admin</Link>.</>}>
        <dl className="divide-y border-y">{ADMIN.map(([t, d]) => <div key={t} className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[14rem_1fr]"><dt className="font-medium">{t}</dt><dd className="text-sm">{d}</dd></div>)}</dl>
      </Block>
      <Block id="formulas" title="Formulas" note="Both are computed in code, in src/lib/tools/scores.ts.">
        <dl className="space-y-3 text-sm"><div><dt className="font-medium">Readiness</dt><dd className="prose-doc">{READINESS_FORMULA}</dd></div><div><dt className="font-medium">Bid score</dt><dd className="prose-doc">{BID_FORMULA}</dd></div></dl>
      </Block>
      <Block id="api" title="API reference" note="Request shapes come from src/lib/contracts.ts. Each error has the form { error, reason }.">
        <Table caption="API reference" head={["Method", "Route", "What it does", "Body", "Answer", "Errors"]}>{API.map((r) => <tr key={r.method + r.path}><td className="font-mono text-xs">{r.method}</td><td className="font-mono text-xs">{r.path}</td><td className="min-w-52">{r.what}</td><td className="min-w-44 font-mono text-xs">{r.body}</td><td className="min-w-48 font-mono text-xs">{r.answer}</td><td className="min-w-52 text-xs">{r.errors}</td></tr>)}</Table>
        <h3 className="mt-6 text-lg">Full request schemas</h3>
        <div className="mt-2 divide-y rounded-md border bg-card">{API.filter((r) => r.schema).map((r) => <details key={r.path}><summary className="flex min-h-11 items-center px-4 font-mono text-sm hover:bg-stamp-soft">{r.method} {r.path}</summary><pre className="max-h-96 overflow-auto border-t bg-sunk p-3 text-xs"><code>{jsonSchema(r.schema!)}</code></pre></details>)}</div>
      </Block>
      <Block id="agents" title="Agent catalogue" note="An orchestrator picks one to three agents by keywords, without a model call. Prompts can be edited in the admin console.">
        <ul className="divide-y border-y">{AGENTS.map((a) => (
          <li key={a.id} className="py-4"><div className="flex flex-wrap items-center gap-2"><h3 className="text-lg">{a.name}</h3><Pill tone="mute" icon={false}>Version {a.version}</Pill></div><p className="text-sm">{a.purpose}</p>
            <dl className="mt-2 grid gap-x-3 gap-y-1 text-sm sm:grid-cols-[6rem_1fr]"><dt className="text-mute">Tools</dt><dd className="break-words font-mono text-xs leading-5">{a.tools.join(", ")}</dd><dt className="text-mute">Output</dt><dd className="break-words font-mono text-xs leading-5">{a.output}</dd></dl>
            <details className="text-sm"><summary className="inline-flex min-h-11 items-center text-stamp underline-offset-4 hover:underline">Prompt of {a.name}</summary><p className="prose-doc border-l-2 border-line-strong pl-3 text-base">{a.prompt}</p></details></li>
        ))}</ul>
      </Block>
      <Block id="tests" title="Test results" note="Written by scripts/eval.ts, which runs the same code as the app.">
        <h3 className="mb-2 text-lg">Golden tests</h3><GoldenResults />
        <h3 className="mb-2 mt-8 text-lg">Extractor on labelled samples</h3><ExtractorResults />
        <h3 className="mb-2 mt-8 text-lg">Injection, policy and privacy</h3><GuardResults />
      </Block>
      <Block id="real" title="Real vs simulated">
        <Table caption="Real and simulated parts" head={["Part", "Real", "Simulated or synthetic"]}>{REAL.map(([a, b, c]) => <tr key={a}><td className="min-w-44 font-medium">{a}</td><td className="min-w-56">{b}</td><td className="min-w-56">{c}</td></tr>)}</Table>
      </Block>
      <Block id="limits" title="Limits"><ul className="list-disc space-y-1.5 pl-5 text-sm">{LIMITS.map((l) => <li key={l}>{l}</li>)}</ul></Block>
      <Block id="links" title="Links">
        <ul className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">{PUBLIC_ROUTES.map((r) => <li key={r.href}><Link href={r.href} className="inline-flex min-h-11 items-center gap-2 text-sm"><span className={link}>{r.label}</span><span className="font-mono text-xs text-mute">{r.href}</span></Link></li>)}<li><a href={REPO} className={`inline-flex min-h-11 items-center text-sm ${link}`}>Code on GitHub</a></li></ul>
      </Block>
    </PublicPage>
  );
}
