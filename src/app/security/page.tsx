import type { Metadata } from "next";
import { Check, Minus } from "lucide-react";
import Link from "next/link";
import { Block, PublicPage } from "@/components/public-page";
import { GuardResults } from "@/components/site/eval-tables";
import { Pill, Table, type Tone } from "@/components/ui";
import { ACTIONS, POLICY, ROLE_LABEL, type Action } from "@/lib/authorize";
import { ROLES } from "@/lib/schema";

export const metadata: Metadata = { title: "Security" };

const CONTROLS: [string, string, string[]][] = [
  ["Signed session cookie", "The role sits in an httpOnly, SameSite=Lax cookie signed with HMAC-SHA256 and is valid for 7 days. A changed cookie is refused. The role is never read from a request body.", ["src/lib/server/session.ts"]],
  ["One policy table", "authorize(role, action) decides on the server and for every button. A blocked call gets 403 with a reason. Nobody approves their own work.", ["src/lib/authorize.ts"]],
  ["Audit chain", "Each event holds sha256(previous hash + event). The server adds its own time and an HMAC signature, and can check both.", ["src/lib/auditChain.ts", "src/lib/server/audit.ts"]],
  ["Input limits", "Each JSON body is checked with zod and has a size limit: 200 KB in general, 4 KB for one audit event, 1.5 MB for a chain to verify.", ["src/lib/contracts.ts", "src/lib/server/session.ts"]],
  ["Guardian", "Flags commands aimed at AI tools, in four languages. Redacts emails, phone numbers, ID, card and bank numbers. Stops prices, guarantees, signatures, legal declarations and unproven praise in drafts.", ["src/lib/tools/guardian.ts"]],
  ["Quote check", "A requirement counts only if its quote stands word for word on the source page.", ["src/lib/tools/extract.ts"]],
  ["Proof check", "Names, numbers, dates and certificates in a sentence must stand in the passage it cites. Expired or unapproved evidence cannot be cited.", ["src/lib/tools/proof.ts"]],
  ["Provider rules", "Text that is not Public is redacted first. OpenRouter free models are used only for synthetic bids, with Public or seed passages. Each model has 10 seconds, then the next one is tried, then rules.", ["src/lib/server/ai/chain.ts", "src/lib/server/ai/tasks.ts"]],
  ["Rate limit", "10 AI calls a minute for each session. Best effort: every function instance counts on its own.", ["src/lib/server/rate-limit.ts"]],
  ["Workspace separation", "A page receives only the rows of its own workspace. The AI route refuses evidence of another workspace with 403, and Restricted evidence with 400.", ["src/lib/store.ts (scopeDb)", "src/app/api/ai/route.ts"]],
  ["Security headers", "Content-Security-Policy, HSTS, nosniff, no framing, and a permissions policy that allows only the microphone. Inline scripts stay allowed because Next.js needs them to start.", ["next.config.ts"]],
];
const STRIDE: [string, string, string, string][] = [
  ["Spoofing", "Someone claims a role they do not have", "The role comes from a signed cookie, never from the request", "Anyone can pick a demo person. There are no passwords in this version"],
  ["Tampering", "A row of the audit log is changed", "Hash chain and HMAC signature, checked by /api/audit/verify", "The rows live in the browser, so the newest ones can be deleted there"],
  ["Repudiation", "Someone denies an approval or a decision", "Each event stores the person, the role and the server's time", "Demo people are not verified identities"],
  ["Information disclosure", "Evidence reaches another workspace or an AI provider that should not see it", "Workspace check, class check and redaction on the server", "Redaction works by patterns and can miss a name or an unusual number"],
  ["Denial of service", "Many calls use up the AI quota", "Rate limit, body limits, 10-second limit for each model, answers kept for a day", "The count is per instance, and a new session starts a new count"],
  ["Elevation of privilege", "A contributor approves a section", "The server asks the policy table and answers 403", "The author's id is sent by the browser, because drafts live there"],
];
type Status = "Covered" | "Partly" | "Roadmap";
const STATUS: Record<Status, Tone> = { Covered: "ok", Partly: "warn", Roadmap: "mute" };
const OWASP: [string, string, Status, string][] = [
  ["A01", "Broken access control", "Partly", "Policy table on guarded routes and a workspace check. Drafts live in the browser, so the server cannot check who owns each one."],
  ["A02", "Cryptographic failures", "Partly", "HTTPS with HSTS, HMAC-SHA256 for cookies and log rows. No encryption with customer keys yet."],
  ["A03", "Injection", "Partly", "zod on each JSON input, no SQL, React escapes text, diagrams run in strict mode. The content policy still allows inline scripts."],
  ["A04", "Insecure design", "Covered", "Threats are listed above. Code checks what models write, and people decide, sign and submit."],
  ["A05", "Security misconfiguration", "Covered", "Headers are set for every path. /api/health shows if the session secret is set."],
  ["A06", "Vulnerable and outdated components", "Partly", "Versions are pinned in package-lock.json. No automatic scan is set up."],
  ["A07", "Identification and authentication failures", "Roadmap", "There is no sign-in, so that anyone can try the app. The demo session is signed."],
  ["A08", "Software and data integrity failures", "Partly", "Seed checksum, signed log and lock file. Builds are not signed."],
  ["A09", "Security logging and monitoring failures", "Partly", "Signed events for changes. There is no central store and no alerting."],
  ["A10", "Server-side request forgery", "Covered", "The server never fetches an address that a visitor supplies. It calls two fixed AI addresses, and its own public routes for the self-audit."],
];
const INCIDENT: [string, string][] = [
  ["Detect", "Watch for failed chain checks, Guardian flags in the AI monitor on /admin, and reports from users."],
  ["Contain", "Switch off the provider, agent or automation concerned in /admin. Change SESSION_SECRET to end every session. Revoke an exposed API key at the provider."],
  ["Tell", "Inform the owners of the affected workspaces in plain words: what happened, which data, what to do now. A qualified adviser says which legal notice is due."],
  ["Fix", "Correct the cause, add a test case for it to scripts/eval.ts, deploy, and verify the audit chain again."],
  ["Learn", "Write down the timeline and one change to the process. Review it with the team after two weeks."],
];
const RAI: [string, string][] = [
  ["People decide", "The bid decision, the sign-off and the submission always carry a person's name."],
  ["No proof, no claim", "A sentence without a source is red and says “Evidence needed”."],
  ["AI text is marked", "Each AI-written sentence is labelled, and an export can add a statement on AI use."],
  ["Never filled in", "Prices, signatures and legal declarations. Legal questions go to a qualified adviser."],
  ["Your documents are yours", "Files are read in the browser. You can export, delete, withdraw consent and pause memory."],
  ["Memory needs a yes", "Organisation memory is saved only after a person confirms it. It may not hold bank details, passwords, signatures, ID numbers or health data."],
  ["Works without AI", "If you withdraw consent, or every provider fails, rules do the work and the answer is marked offline."],
];
const ROADMAP = ["Real sign-in with single sign-on and two-factor login", "A server database with row-level rules for each workspace", "Encryption at rest with keys the customer holds", "Rate limits shared between all instances", "A penetration test by an outside firm", "A malware scan of uploaded files", "A content policy with nonces in place of inline scripts", "Central log storage with alerts"];
const Files = ({ list }: { list: string[] }) => <ul className="space-y-0.5 font-mono text-xs">{list.map((f) => <li key={f}>{f}</li>)}</ul>;
const Rows = ({ rows }: { rows: [string, string][] }) => <dl className="divide-y border-y">{rows.map(([a, b]) => <div key={a} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[12rem_1fr]"><dt className="font-serif text-base font-semibold">{a}</dt><dd className="text-sm">{b}</dd></div>)}</dl>;

export default function Page() {
  return (
    <PublicPage wide title="Security" intro="Who may do what, which file does the checking, what was tested, and what is not built yet.">
      <Block id="roles" title="Roles matrix" note="Rendered from the policy table in src/lib/authorize.ts, the same one the server uses.">
        <Table caption="Roles matrix" head={["Action", ...ROLES.map((r) => ROLE_LABEL[r])]}>
          {(Object.keys(ACTIONS) as Action[]).map((a) => (
            <tr key={a}><td className="min-w-60">{ACTIONS[a]}<span className="block font-mono text-xs text-mute">{a}</span></td>
              {ROLES.map((r) => <td key={r}>{POLICY[r].includes(a) ? <span className="inline-flex items-center gap-1 font-medium text-ok-ink"><Check aria-hidden className="size-4" />Yes</span> : <span className="inline-flex items-center gap-1 text-mute"><Minus aria-hidden className="size-4" />No</span>}</td>)}</tr>
          ))}
        </Table>
        <p className="mt-3 text-sm text-mute">Try it on <Link href="/demo-admin" className="text-stamp underline underline-offset-4">Demo admin</Link>: switch role and press a blocked action.</p>
      </Block>
      <Block id="controls" title="Controls" note="Each control names the file that does the work.">
        <Table caption="Controls" head={["Control", "What the code does", "File"]}>{CONTROLS.map(([a, b, f]) => <tr key={a}><td className="min-w-40 font-medium">{a}</td><td className="min-w-72">{b}</td><td className="min-w-56"><Files list={f} /></td></tr>)}</Table>
      </Block>
      <Block id="stride" title="STRIDE threat table">
        <Table caption="STRIDE threat table" head={["Threat", "Example in this app", "What stops it", "What is left"]}>{STRIDE.map(([a, b, c, d]) => <tr key={a}><td className="min-w-36 font-medium">{a}</td><td className="min-w-52">{b}</td><td className="min-w-56">{c}</td><td className="min-w-56 text-mute">{d}</td></tr>)}</Table>
      </Block>
      <Block id="owasp" title="OWASP Top 10 (2021)" note="Our own reading of the code. No outside party has assessed it.">
        <Table caption="OWASP Top 10 mapping" head={["No.", "Risk", "Status", "Why"]}>{OWASP.map(([a, b, s, w]) => <tr key={a}><td className="tabular-nums">{a}</td><td className="min-w-48 font-medium">{b}</td><td><Pill tone={STATUS[s]}>{s}</Pill></td><td className="min-w-72">{w}</td></tr>)}</Table>
      </Block>
      <Block id="tests" title="Injection, policy and privacy tests" note="Run by scripts/eval.ts against the same Guardian code the app uses."><GuardResults /></Block>
      <Block id="incident" title="Incident plan"><Rows rows={INCIDENT} /></Block>
      <Block id="responsible-ai" title="Responsible-AI policy"><Rows rows={RAI} /></Block>
      <Block id="roadmap" title="Production roadmap" note="Not built. A real launch with customer data needs these first.">
        <ul className="grid gap-x-8 border-t text-sm md:grid-cols-2">{ROADMAP.map((r) => <li key={r} className="flex items-start gap-2 border-b py-2.5"><Pill tone="mute">Not built</Pill><span>{r}</span></li>)}</ul>
      </Block>
    </PublicPage>
  );
}
