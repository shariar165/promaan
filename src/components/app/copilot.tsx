"use client";
/** Copilot: chat about one bid. Tools read the bid in the browser first; the answer shows sources and how it was made. */
import { MessageSquareText, Send, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { answerLang, answerLocally, buildContext, pickAgents } from "@/agents/copilot-context";
import { PageHead } from "@/components/app-shell";
import { Button, Card, Empty, Field, GuardButton, LinkButton, Notice, Pill, Textarea } from "@/components/ui";
import { copilot } from "@/i18n/copilot";
import { ApiFail, runAi } from "@/lib/client";
import { newId } from "@/lib/hash";
import type { AiRun, Message } from "@/lib/schema";
import { useBid, usePromaan, useStore, useT } from "@/lib/store";
import { VoiceButton, useVoiceSupport } from "./copilot-voice";

/** An answer row carries the id of its run, so feedback finds the run again. */
const answerId = (runId: string) => `msg-${runId}`;

function How({ m, run }: { m: Message; run?: AiRun }) {
  const t = useT(copilot);
  const row = "grid gap-0.5 border-t py-2 first:border-t-0 sm:grid-cols-[8rem_1fr] sm:gap-3";
  return (
    <details className="mt-3 rounded-md border">
      <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm text-stamp">{t.how}</summary>
      <dl className="px-3 pb-2 text-sm">
        <div className={row}><dt className="text-mute">{t.agents}</dt><dd>{m.agents.join(", ")}</dd></div>
        <div className={row}><dt className="text-mute">{t.tools}</dt><dd className="break-words">{m.tools.join(", ")}</dd></div>
        <div className={row}><dt className="text-mute">{t.confidence}</dt><dd>{Math.round(m.confidence * 100)}%<span className="block text-xs text-mute">{t.confNote}</span></dd></div>
        <div className={row}><dt className="text-mute">{t.provider}</dt><dd className="break-words">{run && run.provider !== "rules" ? `${run.provider}, ${run.model}` : t.rules}</dd></div>
        <div className={row}><dt className="text-mute">{t.mode}</dt><dd>{m.mode === "online" ? t.online : t.offline}</dd></div>
      </dl>
    </details>
  );
}
function Answer({ m }: { m: Message }) {
  const t = useT(copilot);
  const { db, save } = usePromaan();
  const run = db.ai_runs.find((r) => answerId(r.id) === m.id);
  const vote = (feedback: "up" | "down") => {
    if (!run) return;
    save("ai_runs", { ...run, feedback }, { action: "ai.feedback", target: run.agent, detail: feedback === "up" ? "Helpful" : "Not helpful" });
    toast.success(t.thanks);
  };
  return (
    <li className="min-w-0"><Card>
      <p className="mb-2 flex flex-wrap items-center gap-2 text-xs text-mute">{t.promaan}{run && run.flags.length > 0 && m.sources.length === 0 && <Pill tone="warn">{t.flagged}</Pill>}<Pill tone={m.mode === "online" ? "info" : "mute"}>{m.mode === "online" ? t.online : t.offline}</Pill></p>
      <p lang={m.lang} className="whitespace-pre-line break-words leading-relaxed">{m.text}</p>
      {m.sources.length > 0 && (
        <div className="mt-3"><h3 className="text-sm font-semibold">{t.sources}</h3>
          <ul className="mt-1 divide-y border-y">{m.sources.map((s, i) => <li key={i}><Link href={s.href} className="block min-h-11 min-w-0 py-2 text-sm hover:bg-stamp-soft"><span className="block break-words text-stamp underline underline-offset-4">{s.label}</span><span className="mt-0.5 line-clamp-2 break-words text-xs text-mute">{s.quote}</span></Link></li>)}</ul></div>
      )}
      <How m={m} run={run} />
      {run && <div className="mt-2 flex flex-wrap gap-1">
        <Button variant="ghost" className="px-3" aria-pressed={run.feedback === "up"} onClick={() => vote("up")}><ThumbsUp aria-hidden className={run.feedback === "up" ? "size-4 fill-current" : "size-4"} />{t.helpful}</Button>
        <Button variant="ghost" className="px-3" aria-pressed={run.feedback === "down"} onClick={() => vote("down")}><ThumbsDown aria-hidden className={run.feedback === "down" ? "size-4 fill-current" : "size-4"} />{t.notHelpful}</Button>
      </div>}
    </Card></li>
  );
}

export function Copilot() {
  const t = useT(copilot);
  const { db, can, lang, session, save, remove, saveRun, aiOptions } = usePromaan();
  const v = useBid();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<string[] | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const support = useVoiceSupport();
  const voiceOn = db.feature_flags.find((f) => f.id === "voice_input")?.enabled ?? false;
  const verdict = can("ai.run");
  const bidId = v?.bid.id ?? "";
  const messages = useMemo(() => db.messages.filter((m) => m.opportunity_id === bidId).sort((a, b) => a.at.localeCompare(b.at)), [db.messages, bidId]);
  const status = useMemo(() => (v ? buildContext("", v, db, pickAgents(lang === "bn" ? "প্রস্তুত" : "readiness", db.agents), lang) : null), [v, db, lang]);
  const count = messages.length;
  useEffect(() => { if (count || busy) end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [count, busy]);

  if (!v || !status) return <><PageHead title={t.title} intro={t.intro} bid={false} /><Empty title={t.noBid} action={<LinkButton href="/app/intake" variant="primary">{t.addBid}</LinkButton>}>{t.noBidText}</Empty></>;

  const send = async (raw: string) => {
    const question = raw.trim().slice(0, 1000);
    if (!question || busy) return;
    if (!verdict.ok) { toast.error(verdict.reason); return; }
    const qLang = answerLang(question), agents = pickAgents(question, db.agents);
    const context = buildContext(question, v, db, agents, qLang);
    const row = { org_id: session.org_id, opportunity_id: v.bid.id, lang: qLang };
    save("messages", { ...row, id: newId("msg"), role: "user", text: question, at: new Date().toISOString(), agents: [], tools: [], sources: [], confidence: 0, mode: "offline" }, null);
    setText("");
    setBusy([...agents.map((a) => a.name), "Guardian"]);
    let r: Pick<Message, "agents" | "tools" | "sources" | "confidence" | "mode"> & { answer: string; run: Parameters<typeof saveRun>[0] };
    try {
      const x = await runAi({ task: "copilot", ...aiOptions, synthetic: context.synthetic, opportunity_id: v.bid.id, question, lang: qLang, context: { bid: context.bid, facts: context.facts, summary: context.summary } });
      // The agents that ran here are shown. After a refusal only the Guardian did.
      r = x.run.agent === "guardian" ? x : { ...x, agents: [...agents.map((a) => a.name), "Guardian"], tools: [...context.tools, "detectInjection"] };
    } catch (e) {
      r = answerLocally(question, context, qLang, v.bid.id);
      toast.message(e instanceof ApiFail && e.status === 429 ? e.message : t.fellBack);
    }
    // The visitor may have changed workspace while the answer was on its way. Then it is dropped.
    if (useStore.getState().session.org_id === session.org_id) {
      const id = saveRun(r.run);
      save("messages", { ...row, id: answerId(id), role: "assistant", text: r.answer.slice(0, 6000), at: new Date().toISOString(), agents: r.agents, tools: r.tools, sources: r.sources, confidence: r.confidence, mode: r.mode }, null);
    }
    setBusy(null);
  };
  const hasAddendum = db.addenda.some((a) => a.opportunity_id === v.bid.id);
  const ideas = [t.s1, t.s2, t.s3, ...(hasAddendum ? [t.s4] : []), t.s5, t.s6];
  return (
    <>
      <PageHead title={t.title} intro={t.intro} actions={messages.length > 0 && <Button onClick={() => { remove("messages", messages.map((m) => m.id), { action: "copilot.clear", target: v.bid.title, detail: `${messages.length} messages removed` }); toast.success(t.cleared); }}><Trash2 aria-hidden className="size-4" />{t.clear}</Button>} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section aria-label={t.chat} className="min-w-0">
          {!verdict.ok && <Notice tone="warn" className="mb-4">{verdict.reason}</Notice>}
          <ul role="log" aria-live="polite" className="grid gap-3">
            {messages.map((m) => (m.role === "user" ? <li key={m.id} className="ml-6 min-w-0 rounded-md bg-stamp-soft p-3 sm:ml-16"><p className="text-xs text-mute">{t.you}</p><p lang={m.lang} className="whitespace-pre-line break-words">{m.text}</p></li> : <Answer key={m.id} m={m} />))}
          </ul>
          {!messages.length && <Empty title={<span className="inline-flex items-center gap-2"><MessageSquareText aria-hidden className="size-5" />{t.empty}</span>}>{t.emptyText}</Empty>}
          {busy && <p role="status" className="mt-3 animate-pulse text-sm text-mute">{t.working} {busy.join(", ")}</p>}
          <div ref={end} />
          <form className="mt-4 rounded-md border bg-card p-4" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
            <Field label={t.ask} hint={t.hint}>{(id) => <Textarea id={id} rows={2} maxLength={1000} value={text} placeholder={t.placeholder} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(text); } }} />}</Field>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <GuardButton verdict={verdict} variant="primary" type="submit" disabled={!!busy || !text.trim()}><Send aria-hidden className="size-4" />{t.send}</GuardButton>
              {voiceOn && support === "yes" && verdict.ok && <VoiceButton lang={lang} onText={setText} disabled={!!busy} />}
            </div>
            {support !== "unknown" && <p className="mt-2 text-xs text-mute">{voiceOn && support === "yes" ? t.voiceNote : t.noVoice}</p>}
          </form>
        </section>
        <aside className="grid min-w-0 content-start gap-6">
          <section><h2 className="text-lg">{t.try}</h2><ul className="mt-2 grid gap-2">{ideas.map((s) => <li key={s}><GuardButton verdict={verdict} className="w-full justify-start py-2 text-left" disabled={!!busy} onClick={() => void send(s)}>{s}</GuardButton></li>)}</ul></section>
          <section><h2 className="text-lg">{t.now}</h2><p className="mt-1 text-sm text-mute">{status.summary}</p></section>
        </aside>
      </div>
    </>
  );
}
