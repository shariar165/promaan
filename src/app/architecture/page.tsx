import type { Metadata } from "next";
import pkg from "../../../package.json";
import { Block, PublicPage } from "@/components/public-page";
import { Mermaid } from "@/components/site/mermaid";
import { Table } from "@/components/ui";

export const metadata: Metadata = { title: "Architecture" };

const CONTEXT = `flowchart LR
  person["Bid team: manager, contributor, reviewer"] --> app["Promaan in the browser"]
  admin["Workspace admin, auditor"] --> app
  app -->|"validated JSON, signed cookie"| api["API on Vercel functions"]
  api -->|"redacted, cited passages"| groq["Groq models"]
  api -->|"Public or synthetic text only"| router["OpenRouter free models"]
  app -->|"Word, CSV, .ics files"| person
  person -->|"submits the bid"| issuer["Issuer"]
  issuer -->|"RFP, grant call, addendum"| person`;
const READING = `flowchart TD
  file["PDF, DOCX, TXT or pasted text"] --> read["Read in the browser, with page numbers"]
  read --> empty{"Any text?"}
  empty -->|no| paste["Say it is a scan, offer paste"]
  empty -->|yes| guard["Guardian in: flag commands aimed at AI tools"]
  guard --> extract["Extractor (code): clauses, duties, dates, limits, forms, weights"]
  extract --> quote{"Quote found word for word?"}
  quote -->|no| drop["Dropped and logged"]
  quote -->|yes| rules["Type and title set by rules"]
  rules --> model["Model pass in small batches: type, title, unclear wording"]
  model --> zod{"Answer fits the zod schema?"}
  zod -->|no| keep["Keep the result of the rules"]
  zod -->|yes| matrix["Compliance matrix"]
  keep --> matrix
  matrix --> confirm["A person confirms deadline and eligibility"]`;
const DRAFTING = `flowchart TD
  section["Section with its requirements and criteria"] --> find["Evidence Finder: approved, unexpired passages"]
  find --> writer["One model call: sentences with evidence_ids and requirement_ids"]
  find -->|"no provider, or all fail"| offline["Offline draft from library passages"]
  writer --> policy["Guardian out: no prices, promises, signatures"]
  offline --> policy
  policy --> proof{"Proof check: names, numbers, dates, certificates in the cited passage?"}
  proof -->|all found| green["Green: proven"]
  proof -->|"found, wording only partly backed"| amber["Amber: partly proven"]
  proof -->|missing| red["Red: evidence needed"]
  green --> cover["Coverage check: unanswered mandatory items"]
  amber --> cover
  red --> cover
  cover --> edit["A person edits"]
  edit -->|"checked again at once"| proof
  cover --> review["Reviewer approves. Nobody approves their own work"]`;
const DATAFLOW = `flowchart LR
  subgraph browser["Browser: the visitor's own sandbox"]
    text["Page text (IndexedDB)"]
    library["Evidence library"]
    restricted["Restricted items"]
    overlay["Changes (localStorage)"]
  end
  subgraph server["Vercel function"]
    check["zod check, session, rate limit"]
    redact["Redaction point: email, phone, ID, card, bank"]
    cls["Class check: free models get only Public or synthetic text"]
    sign["Audit: time, hash, HMAC"]
  end
  subgraph providers["AI providers"]
    groq["Groq"]
    free["OpenRouter free"]
  end
  restricted -.->|"never sent"| check
  text -->|"small parts"| check
  library -->|"Public, Confidential"| check
  check --> redact --> cls
  cls --> groq
  cls --> free
  overlay -->|"event only"| sign
  sign -->|"signed row"| overlay`;
const DEPLOY = `flowchart LR
  repo["GitHub: main branch"] --> build["Vercel build: next build"]
  build --> pages["Static pages on the CDN"]
  build --> fn["Node.js functions: /api/*"]
  env["Environment: GROQ_API_KEY, OPENROUTER_API_KEY, SESSION_SECRET"] --> fn
  pages --> visitor["Visitor's browser"]
  fn --> visitor
  fn --> ai["AI providers"]`;

const v = (name: string) => ({ ...pkg.dependencies, ...pkg.devDependencies } as Record<string, string>)[name]?.replace(/^[\^~]/, "") ?? "";
const STACK: [string, string, string][] = [
  ["Framework", `Next.js ${v("next")}, React ${v("react")}`, "App Router. Public pages are rendered on the server, so their text is in the HTML."],
  ["Language and checks", `TypeScript ${v("typescript")}, zod ${v("zod")}`, "One schema file gives types, API checks and the data dictionary."],
  ["Styles", `Tailwind CSS ${v("tailwindcss")}, Radix UI ${v("radix-ui")}`, "Accessible dialogs, tabs and switches; colours as tokens for light and dark."],
  ["State", `zustand ${v("zustand")}`, "Seed plus overlay in the browser, saved to localStorage and IndexedDB."],
  ["Documents in", `unpdf ${v("unpdf")}, mammoth ${v("mammoth")}`, "PDF and DOCX are read in the browser."],
  ["Documents out", `docx ${v("docx")}`, "The Word export is built in the browser."],
  ["Search", `MiniSearch ${v("minisearch")}`, "Finds evidence passages by words, without a model."],
  ["Diagrams", `Mermaid ${v("mermaid")}`, "Drawn in the browser; the source is in the page."],
  ["AI", "Groq, then OpenRouter, called with fetch", "No AI library. Every answer is checked with zod."],
  ["Hosting", "Vercel", "Pages and functions in one project, no other server."],
];
const ADR: { title: string; why: string; choice: string; cost: string }[] = [
  { title: "Seed in code, changes in the browser", why: "Anyone must be able to try every page without an account, and visitors must not see each other's edits.", choice: "The seed is read-only code. Each visitor's changes are an overlay in their own browser, and only small validated parts go to the API.", cost: "Work does not follow a person to another device. A real product needs a server database." },
  { title: "Code extracts, models explain", why: "A missed or invented requirement can lose a bid, and a model can do both.", choice: "Code finds requirements, checks quotes, checks proof and computes every score. Models only sort, draft and explain.", cost: "Unusual wording can be missed by the rules. The measured recall is on /data." },
  { title: "A chain of models that ends in rules", why: "Free AI plans have low limits and can fail during a demo.", choice: "Three Groq models, then OpenRouter, each with a 10-second limit. If all fail, rules do the job and the answer is marked offline.", cost: "Offline drafts read plainly, since they are assembled from library passages." },
  { title: "A signed cookie and one policy table", why: "Roles must hold on the server, with no sign-in to slow a visitor down.", choice: "The role sits in an httpOnly cookie signed with HMAC. One table decides who may do what, for routes and for buttons.", cost: "Anyone can pick any demo person. Real sign-in is on the roadmap." },
  { title: "A hash chain signed by the server", why: "A log is only useful if a change to it can be seen.", choice: "Each event holds the hash of the event before it. The server adds the time and an HMAC signature, and checks both on request.", cost: "The rows live in the visitor's browser, so a visitor can delete them. They cannot change one without the check failing." },
];

export default function Page() {
  return (
    <PublicPage wide title="Architecture" intro="How Promaan is built: one Next.js app on Vercel, with code that finds and checks, and models that only sort, draft and explain.">
      <Block id="diagrams" title="Diagrams" note="Scroll sideways inside a box to see a wide diagram. The source of each one is below it.">
        <div className="space-y-10">
          <Mermaid title="1. Context" note="Who uses Promaan and what it talks to. A person always submits." source={CONTEXT} />
          <Mermaid title="2. Reading a document" note="The document is data, never instructions." source={READING} />
          <Mermaid title="3. Drafting with the proof check" note="The proof check is code. It runs on every AI sentence and on every human edit." source={DRAFTING} />
          <Mermaid title="4. Data flow and redaction points" note="What stays in the browser, what is removed, and which provider may see what." source={DATAFLOW} />
          <Mermaid title="5. Deployment" note="One project, no other server. Keys exist only as server environment variables." source={DEPLOY} />
        </div>
      </Block>
      <Block id="stack" title="Stack" note="Versions are read from package.json when the page is built.">
        <Table caption="Stack" head={["Part", "Used", "What it does here"]}>{STACK.map(([a, b, c]) => <tr key={a}><td className="font-medium">{a}</td><td className="min-w-48">{b}</td><td className="min-w-64">{c}</td></tr>)}</Table>
      </Block>
      <Block id="decisions" title="Decision records" note="Five choices that shaped the app, each with its price.">
        <ol className="divide-y border-y">
          {ADR.map((a, i) => (
            <li key={a.title} className="grid gap-x-6 gap-y-2 py-5 sm:grid-cols-[3rem_1fr]"><p className="font-serif text-2xl tabular-nums text-mute">{i + 1}</p>
              <div className="min-w-0"><h3 className="text-xl">{a.title}</h3><dl className="mt-2 grid gap-x-3 gap-y-1.5 text-sm sm:grid-cols-[6rem_1fr]"><dt className="text-mute">Problem</dt><dd>{a.why}</dd><dt className="text-mute">Decision</dt><dd>{a.choice}</dd><dt className="text-mute">Price</dt><dd>{a.cost}</dd></dl></div></li>
          ))}
        </ol>
      </Block>
    </PublicPage>
  );
}
