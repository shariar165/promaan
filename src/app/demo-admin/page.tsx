import type { Metadata } from "next";
import { DemoAdmin } from "@/components/admin/demo-admin";
import { Block, PublicPage } from "@/components/public-page";
export const metadata: Metadata = { title: "Demo admin" };
export default function Page() {
  return (
    <PublicPage title="Demo admin" intro="See how a workspace admin controls people, agents, AI providers and automations. No login is needed: pick a person and the server signs their role into a cookie.">
      <DemoAdmin />
      <Block id="what" title="What the console holds">
        <ul className="grid list-disc gap-2 pl-5 text-sm sm:columns-1">
          <li>Members and their roles, with library items that wait for approval.</li>
          <li>The agent registry: each prompt has a version, a tool list and a diff against the version before it.</li>
          <li>An AI monitor with every run: provider, model, latency, tokens, confidence, fallback and flags.</li>
          <li>Provider switches, automations with “Run now”, feature flags and data requests.</li>
        </ul>
        <p className="mt-4 max-w-2xl text-sm text-mute">Contributors edit, only reviewers approve, nobody approves their own section, and auditors only read. The full table is on the Security page. Changes you make stay in this browser, and “Reset demo” clears them.</p>
      </Block>
    </PublicPage>
  );
}
