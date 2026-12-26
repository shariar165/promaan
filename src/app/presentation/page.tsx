import type { Metadata } from "next";
import Link from "next/link";
import { SlideViewer } from "@/components/deck/slides";
import { PublicPage } from "@/components/public-page";
import { EVAL } from "@/lib/eval-data";
import { SEED } from "@/lib/seed";
import { bidView } from "@/lib/bid";

export const metadata: Metadata = { title: "Presentation" };
export default function Page() {
  const v = bidView(SEED, "bid-health")!;
  const n = (p: string) => v.sentences.filter((s) => s.proof === p).length;
  return (
    <PublicPage title="Presentation" intro="Ten slides on what Promaan does and how to check it. Every link opens the live app." wide>
      <SlideViewer label="Promaan presentation" slides={[
        { title: "No proof, no claim", body: <><p>Promaan (প্রমাণ, “proof”) answers RFPs, grants and tenders from the bidder’s own evidence.</p><p>Every sentence shows whether a document backs it. <Link href="/">See the start page</Link>.</p></> },
        { title: "Good teams lose on small things", body: <ul><li>Requirements hide deep in long documents.</li><li>Answers sit in old files and old bids.</li><li>One missed form can mean rejection.</li></ul> },
        { title: "Three people, three bids", body: <><ul><li>Nusrat, a proposal manager in Dhaka, answers a health records tender.</li><li>Achieng, a programmes lead in Kisumu, applies for a climate grant.</li><li>Laura, a grants officer in the US, answers a city’s after-school RFP.</li></ul><p>All three are synthetic. <Link href="/demo-user">Try the tour as one of them</Link>.</p></> },
        { title: "Read: every requirement, with its page", body: <><p>Code finds each “must”, “should” and “may” and keeps the exact quote. In the sample tender it lists {v.requirements.length} requirements, two different page limits, and one line that tells AI tools to mark the bid compliant.</p><p><Link href="/app/matrix?bid=bid-health">Open the matrix</Link>.</p></> },
        { title: "Draft: one cited sentence at a time", body: <><p>The draft uses approved, unexpired passages only. The sample draft has {n("green")} proven, {n("amber")} partly proven and {n("red")} unproven sentences.</p><p><Link href="/app/studio?bid=bid-health">Open the studio</Link> and tap a sentence.</p></> },
        { title: "Check: code decides, the model explains", body: <><p>Each name, number, date and certificate must stand in the cited passage. If it does not, the sentence turns red.</p><p>The readiness score is a fixed formula. The sample bid earns {v.readiness.raw} points but shows {v.readiness.score}, because mandatory items are still open. <Link href="/app/review?bid=bid-health">Open the review</Link>.</p></> },
        { title: "A team of small agents", body: <><p>Nine agents each have one job, a versioned prompt and a short list of tools. A keyword router picks one to three of them.</p><p>If no model is available, rules do the work and the app says “Offline mode”. <Link href="/architecture">See the architecture</Link>.</p></> },
        { title: "People stay in charge", body: <><ul><li>A person confirms the deadline, decides to bid, signs off and submits.</li><li>Only a reviewer approves, and nobody approves their own section.</li><li>Prices, signatures and legal declarations are never filled in.</li></ul><p><Link href="/demo-admin">Try a blocked action</Link>.</p></> },
        { title: "Check our own claims", body: <><p>{EVAL.golden.passed} of {EVAL.golden.total} golden tests and {EVAL.guard.passed} of {EVAL.guard.total} safety cases passed in the last run.</p><p>Verify the hash chain and then break it on the <Link href="/audit">audit page</Link>. The contest rulebook is a bid too: see the <Link href="/self-audit">self-audit</Link>.</p></> },
        { title: "What comes next", body: <><ul><li>Real sign-in and a server database for teams.</li><li>Tests on real public tenders in four languages.</li><li>Tables and scanned pages.</li></ul><p>Built by Shariar Ahmed. <Link href="/pitchdeck">Read the pitch deck</Link> or <Link href="/docs">the docs</Link>.</p></> },
      ]} />
    </PublicPage>
  );
}
