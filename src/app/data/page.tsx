import type { Metadata } from "next";
import Link from "next/link";
import { Block, PublicPage } from "@/components/public-page";
import { ExtractorResults } from "@/components/site/eval-tables";
import { Mermaid } from "@/components/site/mermaid";
import { SampleDownloads } from "@/components/site/sample-downloads";
import { Pill, Stat, Table, type Tone } from "@/components/ui";
import { fieldInfo, TABLES, type Privacy, type TableName } from "@/lib/schema";
import { SEED, SEED_CHECKSUM } from "@/lib/seed";
import { ALL_DOCS } from "@/lib/seed/docs";
import { countWords } from "@/lib/tools/words";

export const metadata: Metadata = { title: "Data" };

const NAMES = Object.keys(TABLES) as TableName[];
const DICT = NAMES.map((t) => ({ table: t, fields: fieldInfo(t), rows: SEED[t].length }));
const CLASS: Record<Privacy, { tone: Tone; means: string }> = {
  public: { tone: "ok", means: "May be shown to anyone, such as an agent's name or a guidance note." },
  internal: { tone: "mute", means: "Working data of a workspace: identifiers, states, dates and counts." },
  confidential: { tone: "warn", means: "Content of a bid or of the evidence library. Redacted before it goes to an AI provider." },
  personal: { tone: "info", means: "Points to a person. All people in the seed are synthetic." },
  security: { tone: "bad", means: "Hashes, signatures and Guardian findings that protect the log." },
};
const ABOUT: Record<TableName, string> = {
  organizations: "Workspaces", profiles: "People and their role", consents: "What a workspace allows AI and memory to do", opportunities: "Bids: tenders, grants, RFPs", documents: "Source files and addenda", pages: "Text of each page",
  requirements: "What the issuer asks for, with the exact quote", criteria: "How the issuer scores, with weights", key_dates: "Deadlines and cut-offs found in the text", addenda: "Later changes by the issuer", requirement_changes: "What an addendum changes",
  bid_scores: "Weighted bid score", decisions: "Bid or no-bid, with a name and a reason", evidence_items: "The library: certificates, projects, CVs, policies", evidence_chunks: "Short passages that sentences cite", sections: "Parts of the proposal", sentences: "Each sentence with its proof",
  versions: "Earlier text of a section", comments: "Notes on a section", tasks: "The plan, built back from the deadline", approvals: "Who approved what", submissions: "Receipts logged by a person", memories: "What a workspace asked Promaan to remember", guidance_notes: "Short notes on RFPs, grants and tenders",
  messages: "Copilot chat", agents: "Agent registry with versioned prompts", ai_runs: "One row for each AI call", automations: "Scheduled checks", automation_runs: "Results of those checks", feature_flags: "Switches for providers and features", data_requests: "Requests to see, correct or delete data", audit_logs: "Signed log of events",
};
/** Which table each foreign key points to. The diagram is built from the schema, so it cannot fall behind. */
const FK: Record<string, TableName> = { org_id: "organizations", opportunity_id: "opportunities", document_id: "documents", section_id: "sections", evidence_id: "evidence_items", addendum_id: "addenda", automation_id: "automations" };
const ERD = ["erDiagram", ...DICT.flatMap(({ table, fields }) => fields.filter((f) => FK[f.field] && FK[f.field] !== table).map((f) => `  ${FK[f.field]} ||--o{ ${table} : ${f.field}`)), ...DICT.map(({ table, fields }) => `  ${table} {\n${fields.filter((f) => f.field === "id" || FK[f.field]).map((f) => `    string ${f.field} ${f.field === "id" ? "PK" : "FK"}`).join("\n")}\n  }`)].join("\n");
const LINEAGE = `flowchart LR
  doc["Document (PDF, DOCX, TXT)"] --> page["Page, with its number"]
  page --> clause["Clause, with its reference"]
  clause --> req["Requirement: word-for-word quote"]
  req --> sent["Sentence: requirement_ids"]
  item["Evidence item: owner, expiry, approval"] --> chunk["Evidence passage"]
  chunk --> sent
  sent --> proof{"Proof check"}
  proof -->|green, amber| section["Section"]
  proof -->|red| fix["Evidence needed"]
  fix --> sent
  section --> out["Export: Word, matrix CSV, evidence index"]`;
const RETENTION: [string, string, string, string][] = [
  ["Your changes in the demo", "This browser (localStorage)", "Until you press Reset demo or clear site data", "src/lib/store.ts"],
  ["Text of files you add", "This browser (IndexedDB)", "Until you press Reset demo or clear site data", "src/lib/idb.ts"],
  ["Cached AI answers", "Server cache, by content hash", "One day", "src/lib/server/ai/chain.ts"],
  ["Session cookie", "This browser, signed, httpOnly", "7 days", "src/lib/server/session.ts"],
  ["Episodes (decisions, corrections, lessons)", "Workspace memory in this browser", "12 months, then no longer offered to drafts", "src/lib/schema.ts"],
  ["Deleted workspace", "This browser", "Hidden at once, with a 7-day undo", "src/lib/store.ts"],
  ["Your signed audit events", "This browser, newest 800", "Until Reset demo. The server signs events and keeps no copy", "src/lib/server/audit.ts"],
  ["Seed data", "Read-only code", "Changes only with a new release", "src/lib/seed/seed.json"],
];
const total = DICT.reduce((n, d) => n + d.rows, 0), fieldCount = DICT.reduce((n, d) => n + d.fields.length, 0);
const link = "text-stamp underline underline-offset-4";

export default function Page() {
  return (
    <PublicPage wide title="Data" intro="Every table and field with its privacy class, how data moves from a document to an export, how long it stays, and how well the extractor does.">
      <nav aria-label="On this page" className="mb-10 border-y py-1"><ul className="flex flex-wrap gap-x-5">{[["dictionary", "Dictionary"], ["erd", "Table diagram"], ["lineage", "Lineage"], ["retention", "Retention"], ["seed", "Seed data"], ["samples", "Sample downloads"], ["extractor", "Extractor results"]].map(([id, l]) => <li key={id}><a href={`#${id}`} className="inline-flex min-h-11 items-center text-sm text-stamp underline-offset-4 hover:underline">{l}</a></li>)}</ul></nav>
      <Block id="dictionary" title="Dictionary" note="Built from src/lib/schema.ts, the same schemas that check every API call. Open a table to see its fields.">
        <div className="mb-5 grid grid-cols-3 gap-4"><Stat label="Tables" value={NAMES.length} /><Stat label="Fields" value={fieldCount} /><Stat label="Seed rows" value={total.toLocaleString("en-US")} /></div>
        <dl className="mb-5 grid gap-x-8 gap-y-2 text-sm md:grid-cols-2">{(Object.keys(CLASS) as Privacy[]).map((p) => <div key={p} className="grid grid-cols-[7.5rem_1fr] gap-3"><dt><Pill tone={CLASS[p].tone}>{p}</Pill></dt><dd className="text-mute">{CLASS[p].means}</dd></div>)}</dl>
        <div className="divide-y rounded-md border bg-card">
          {DICT.map(({ table, fields, rows }) => (
            <details key={table} id={`t-${table}`}>
              <summary className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2 hover:bg-stamp-soft"><span className="font-mono text-sm font-semibold">{table}</span><span className="text-sm text-mute">{ABOUT[table]}</span><span className="ml-auto text-xs tabular-nums text-mute">{fields.length} fields, {rows} rows</span></summary>
              <div className="px-3 pb-4"><Table caption={`Fields of ${table}`} head={["Field", "Type", "Can be empty", "Privacy class", "Note"]}>
                {fields.map((f) => <tr key={f.field}><td className="font-mono text-xs">{f.field}</td><td className="min-w-40 break-words font-mono text-xs">{f.type}</td><td>{f.nullable ? "Yes" : "No"}</td><td><Pill tone={CLASS[f.privacy].tone}>{f.privacy}</Pill></td><td className="min-w-48 text-mute">{f.note}</td></tr>)}
              </Table></div>
            </details>
          ))}
        </div>
      </Block>
      <Block id="erd" title="Table diagram"><Mermaid title="Tables and their links" note="Keys only, drawn from the schema. Scroll sideways inside the box." source={ERD} /></Block>
      <Block id="lineage" title="Lineage"><Mermaid title="From document to export" note="Every exported sentence can be followed back to a passage, and every requirement back to a page." source={LINEAGE} /></Block>
      <Block id="retention" title="Retention" note="Promaan has no server database in this version. What you change lives in your browser.">
        <Table caption="Retention" head={["Data", "Where it is kept", "How long", "File"]}>{RETENTION.map(([a, b, c, f]) => <tr key={a}><td className="min-w-44 font-medium">{a}</td><td className="min-w-44">{b}</td><td className="min-w-52">{c}</td><td className="font-mono text-xs">{f}</td></tr>)}</Table>
      </Block>
      <Block id="seed" title="Seed data" note="All people, firms, issuers and bids are synthetic. Only the contest rulebook is real.">
        <dl className="grid gap-x-4 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-mute">sha256 of the seed</dt><dd className="min-w-0 break-all font-mono text-xs leading-5">{SEED_CHECKSUM}</dd>
          <dt className="text-mute">Generator</dt><dd><code>scripts/build-seed.ts</code>, which runs the app&rsquo;s own extractor and proof check and validates each row against the schema</dd>
          <dt className="text-mute">Random seed</dt><dd className="tabular-nums">42</dd>
          <dt className="text-mute">Check it</dt><dd><a href="/api/health" className={link}>/api/health</a> returns the same checksum from the server</dd>
        </dl>
      </Block>
      <Block id="samples" title="Sample downloads" note={<>Written for this demo. Save one, then add it in <Link href="/app/intake" className={link}>Intake</Link>.</>}>
        <SampleDownloads files={ALL_DOCS.map((d) => { const text = d.pages.join("\n\n"); return { key: d.key, name: d.name, pages: d.pages.length, words: countWords(text), text }; })} />
      </Block>
      <Block id="extractor" title="Extractor results" note="The extractor is code, so the same document always gives the same list. Precision and recall are measured on samples labelled by hand."><ExtractorResults /></Block>
    </PublicPage>
  );
}
