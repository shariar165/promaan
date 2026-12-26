import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PrintButton } from "@/components/deck/slides";
import { PublicPage } from "@/components/public-page";
import { Pill } from "@/components/ui";
import { EVAL } from "@/lib/eval-data";

export const metadata: Metadata = { title: "Pitch deck" };
const Assumption = () => <Pill tone="mute">Assumption</Pill>;
const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;
export default function Page() {
  const slides: { title: string; body: ReactNode }[] = [
    { title: "Problem", body: <><p>Small firms and nonprofits lose bids they could win. Requirements hide deep in long documents, answers sit in old files, and one missed form can mean rejection.</p><p>General AI writers make this worse: they write fluent sentences that nobody can prove.</p></> },
    { title: "Users", body: <ul><li>Proposal managers in small firms who answer public tenders.</li><li>Programme leads in NGOs who apply for grants.</li><li>Grants officers in nonprofits who answer city and state RFPs.</li></ul> },
    { title: "Solution", body: <p>Promaan reads the call, lists every requirement with its source line, drafts only from the bidder’s own evidence, scores readiness with a fixed formula, and plans the work back from the deadline.</p> },
    { title: "Product", body: <><p>It works today, in English and Bangla: intake, compliance matrix, bid decision, evidence library, studio, review, plan, export and copilot.</p><p><Link href="/app">Open the live app</Link>. The demo data is synthetic.</p></> },
    { title: "Proof engine", body: <><p>Every sentence cites a passage. Code checks each name, number, date and certificate against it, and marks the sentence proven, partly proven or “evidence needed”.</p><p>On our own six labelled samples the extractor found {pct(EVAL.extractor.recall)} of the labelled clauses and gave the right type to {pct(EVAL.extractor.type_accuracy)} of them. We wrote those samples, so real documents will be harder. <Link href="/data">See the method</Link>.</p></> },
    { title: "Business model", body: <><ul><li>Free for small nonprofits.</li><li>A monthly plan for each workspace of a firm.</li><li>Licences for partners such as chambers of commerce and grant networks.</li></ul><p><Assumption /> No price has been tested with customers yet.</p></> },
    { title: "Go-to-market", body: <><ol><li>Start in Dhaka with software firms that answer public tenders.</li><li>Offer the free plan to NGO networks in Bangladesh and Kenya.</li><li>Work with partners who already train bidders.</li></ol><p><Assumption /> The order rests on the founder’s location and on Bangla support, not on market data.</p></> },
    { title: "Alternatives", body: <ul><li>Spreadsheets and shared folders: cheap and flexible, but nothing links an answer to its proof.</li><li>General AI chat: fast drafts, but claims are not checked against the bidder’s files.</li><li>Large proposal suites: strong for big bid teams. <Assumption /> We expect them to be too heavy for a team of three.</li></ul> },
    { title: "Metrics", body: <><p>We will measure these for each bid. The app already computes the first four.</p><ul><li>Requirements traced to a source line</li><li>Share of claims proven</li><li>Readiness score at submission</li><li>Blockers cleared</li><li>Bids submitted on time</li></ul></> },
    { title: "Roadmap", body: <ul><li>Next: real sign-in, a server database and shared workspaces.</li><li>Then: tables, scanned pages, and tests on real public tenders.</li><li>Later: customer-managed keys and data regions.</li></ul> },
    { title: "Responsible AI", body: <><p>The model never decides what is required or what is true. People decide, sign and submit. Restricted files never leave the browser, and confidential text is redacted first.</p><p><Link href="/security">Read the controls and their tests</Link>.</p></> },
    { title: "Team and ask", body: <><p>Founder: Shariar Ahmed.</p><p>The ask: ten pilot teams that will answer one real bid with Promaan, and advisers who know public procurement.</p></> },
  ];
  return (
    <PublicPage title="Pitch deck" intro="Twelve printable slides. Anything we have not measured is marked as an assumption.">
      <PrintButton />
      <ol className="mt-6 grid gap-5 print:block">{slides.map((s, i) => (
        <li key={s.title} className="break-inside-avoid rounded-md border bg-card px-6 py-8 sm:px-12 sm:py-12 print:mb-0 print:break-after-page print:border-0"><p className="font-serif text-sm tabular-nums text-mute">{String(i + 1).padStart(2, "0")}</p><h2 className="mt-1 text-3xl">{s.title}</h2><div className="mt-4 max-w-2xl space-y-3 text-base sm:text-lg [&_a]:text-stamp [&_a]:underline [&_a]:underline-offset-4 [&_ol]:ml-5 [&_ol]:list-decimal [&_ul]:ml-5 [&_ul]:list-disc">{s.body}</div></li>
      ))}</ol>
    </PublicPage>
  );
}
