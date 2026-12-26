"use client";
/** Demo admin: opens the console as Imran, switches roles, and shows the real answer of a guarded route. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Block } from "@/components/public-page";
import { Button, Card, Notice, Pill } from "@/components/ui";
import { ACTIONS, POLICY, ROLE_LABEL } from "@/lib/authorize";
import { ApiFail, api } from "@/lib/client";
import { SEED } from "@/lib/seed";
import { usePromaan } from "@/lib/store";

const PEOPLE = SEED.profiles.filter((p) => p.org_id === "org-meghna");
type Result = { ok: boolean; status: number; text: string; what: string; who: string };
export function DemoAdmin() {
  const { session, switchProfile } = usePromaan();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const go = async () => { setBusy(true); await switchProfile("p-imran"); router.push("/admin"); };
  const pick = async (id: string) => { setBusy(true); setResult(null); await switchProfile(id); setBusy(false); };
  const attempt = async (what: string, path: string, body: unknown) => {
    setBusy(true);
    const who = `${session.name}, ${ROLE_LABEL[session.role].toLowerCase()}`;
    try { await api(path, body); setResult({ ok: true, status: 200, text: "Allowed. This test saves nothing.", what, who }); }
    catch (e) { setResult({ ok: false, status: e instanceof ApiFail ? e.status : 0, text: e instanceof Error ? e.message : "No answer from the server.", what, who }); }
    setBusy(false);
  };
  const section = (author_id: string) => ({ kind: "section", target_id: "bid-health-s1", opportunity_id: "bid-health", author_id });
  return (
    <>
      <Block id="open" title="Open the console" note="This signs a new role cookie for Imran Chowdhury, the workspace admin of Meghna Digital, and opens /admin.">
        <Button variant="primary" disabled={busy} onClick={() => void go()}>Open admin as Imran Chowdhury</Button>
      </Block>
      <Block id="roles" title="Switch role" note="Each button signs a new cookie on the server. Pages and API routes read the role from that cookie only.">
        <ul className="grid gap-3 sm:grid-cols-2">{PEOPLE.map((p) => { const on = p.id === session.profile_id; return (
          <li key={p.id}><Card className="flex h-full flex-col gap-3">
            <div><p className="font-serif text-lg font-semibold">{p.name}</p><p className="text-sm text-mute">{ROLE_LABEL[p.role]}: may do {POLICY[p.role].length} of {Object.keys(ACTIONS).length} actions</p></div>
            <div className="mt-auto flex items-center gap-2"><Button aria-pressed={on} disabled={busy} onClick={() => void pick(p.id)}>Act as {p.name.split(" ")[0]}</Button>{on && <Pill tone="info">Acting now</Pill>}</div>
          </Card></li>); })}</ul>
      </Block>
      <Block id="blocked" title="Try a blocked action" note="Each button sends a real request to the live API as the person above. The status code and the reason come from the server.">
        <p className="mb-3 text-sm">Acting as <strong>{session.name}</strong>, {ROLE_LABEL[session.role].toLowerCase()}.</p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => void attempt("Approve a section by another author", "/api/approve", section(session.profile_id === "p-nusrat" ? "p-tanvir" : "p-nusrat"))}>Approve a section by another author</Button>
          <Button disabled={busy} onClick={() => void attempt("Approve my own section", "/api/approve", section(session.profile_id))}>Approve my own section</Button>
          <Button disabled={busy} onClick={() => void attempt("Switch a feature flag", "/api/admin", { action: "flag.toggle", target: "voice_input", detail: "Test from the demo admin page" })}>Switch a feature flag</Button>
        </div>
        <div aria-live="polite" className="mt-4">{result && <Notice tone={result.ok ? "ok" : "bad"} title={`${result.what}: ${result.status ? `HTTP ${result.status}` : "no answer"}`}><p>{result.text}</p><p className="mt-1 text-xs text-mute">Asked as {result.who}</p></Notice>}</div>
      </Block>
    </>
  );
}
