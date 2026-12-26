/**
 * The five AI tasks. Each asks the model chain first and falls back to rules, and code checks every answer.
 * Text from documents travels inside data tags and is never an instruction.
 */
import { z } from "zod";
import { agentById, route } from "../../../agents/registry";
import type { AiRequest as AiRequestSchema, AiResult, ChunkLite, ClassifyResult, CopilotResult, DraftResult, EvaluateResult, ProvenSentence, RunInfo } from "../../contracts";
import { REQ_TYPES } from "../../schema";
import { classifyRequirement, shortTitle, strengthOf } from "../../tools/extract";
import { checkPolicy, detectInjection, redact } from "../../tools/guardian";
import { countWords, numbersIn, squash } from "../../tools/words";
import { callChain, fitPrompt, type ChainResult, type Prompt, type ProviderId } from "./chain";
import { NEEDED, check, cover, improveOffline, isSeedBid, isSeedText, proofContext, shortenOffline, writeOffline, type RawSentence } from "./checks";
import { answerOffline, isLegal, LEGAL_NOTE, REFUSAL } from "../../../agents/answers";

export { evidenceOwner } from "./checks";
type Req = z.output<typeof AiRequestSchema>;
type Of<T extends Req["task"]> = Extract<Req, { task: T }>;

const JSON_ONLY = "Reply with one JSON object and nothing else.";
const LANGUAGE = { en: "English", bn: "Bangla", fr: "French", es: "Spanish" } as const;
const round = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 100) / 100;
const system = (agent: string, extra: string) => `${agentById(agent)!.prompt} ${extra} ${JSON_ONLY}`;
/** Text that is not marked Public is redacted before it leaves the server. */
const out = (text: string, cls?: ChunkLite["class"]) => (cls === "Public" ? text : redact(text).text);

/**
 * Groq only when an admin approved it. OpenRouter free only when it is approved, the bid is synthetic,
 * and each passage is Public or stands word for word in the synthetic seed library.
 */
export function allowedProviders(r: Pick<Req, "providers" | "synthetic" | "opportunity_id">, evidence: ChunkLite[] = []): ProviderId[] {
  // The browser's word is not enough: the bid must be one of the synthetic seed bids.
  const free = r.synthetic && isSeedBid(r.opportunity_id) && evidence.every((c) => c.class === "Public" || isSeedText(c.text));
  return r.providers.filter((p) => p === "groq" || free);
}
const flagsIn = (texts: string[]) => [...new Set(texts.flatMap((t) => detectInjection(t).map((f) => `${f.kind}: ${f.match}`.slice(0, 300))))].slice(0, 10);
function run(r: Req, agent: string, purpose: string, started: number, model: ChainResult<unknown> | null, confidence: number, flags: string[]): RunInfo {
  return {
    opportunity_id: r.opportunity_id, agent, purpose: model?.cached ? `${purpose} (saved answer)` : purpose, provider: model?.provider ?? "rules", model: model?.model ?? "rules-v1",
    latency_ms: model?.latency_ms ?? Date.now() - started, tokens: model?.tokens ?? 0, confidence: round(confidence), fallback: model?.fallback ?? false, flags,
  };
}
const mode = (m: unknown) => (m ? "online" : "offline") as "online" | "offline";
/** Asks the chain with a prompt that fits the budget. Returns null when the rules must answer. */
async function ask<T>(p: Prompt, schema: z.ZodType<T>, providers: ProviderId[]) {
  const fit = fitPrompt(p);
  return { fit, answer: await callChain({ system: p.system, user: fit.user, schema, providers }) };
}

const ClassifyOut = z.preprocess((v) => (Array.isArray(v) ? { items: v } : v), z.object({ items: z.array(z.object({ id: z.coerce.string(), type: z.string(), title: z.string().default(""), ambiguity: z.string().nullish() })).max(40) }));
async function classify(r: Of<"classify">): Promise<ClassifyResult> {
  const started = Date.now();
  const rules = r.items.map((i) => {
    const strength = strengthOf(i.quote) ?? "should";
    // With no matching rule the type follows the strength alone, which is a guess.
    const sure = classifyRequirement(i.quote, "must") === classifyRequirement(i.quote, "should");
    return { id: i.id, type: classifyRequirement(i.quote, strength), title: shortTitle(i.quote), ambiguity: null as string | null, sure };
  });
  const { fit, answer } = await ask({
    system: system("compliance-extractor", `Shape: {"items":[{"id":"Q1","type":"mandatory","title":"...","ambiguity":null}]}. Return each id once.`), head: "Sort these requirements.",
    lists: [{ tag: "requirements", keep: 1, items: r.items.map((i, n) => `[Q${n + 1}] ${i.ref} ${out(i.quote)}`) }],
  }, ClassifyOut, allowedProviders(r));
  const seen = answer ? fit.kept.requirements : 0;
  let agree = 0;
  const items = rules.map(({ sure: _sure, ...rule }, n) => {
    const m = n < seen ? answer?.data.items.find((x) => x.id.replace(/[[\]]/g, "") === `Q${n + 1}`) : undefined;
    const type = REQ_TYPES.find((t) => t === m?.type.toLowerCase().trim());
    if (!m || !type) return rule;
    if (type === rule.type) agree++;
    return { id: rule.id, type, title: squash(m.title).slice(0, 150) || rule.title, ambiguity: m.ambiguity ? squash(m.ambiguity).slice(0, 390) : null };
  });
  const confidence = answer ? 0.5 + 0.5 * (agree / items.length) : rules.filter((x) => x.sure).length / rules.length;
  return { mode: mode(answer), items, run: run(r, "compliance-extractor", `Sort ${items.length} requirements`, started, answer, confidence, flagsIn(r.items.map((i) => i.quote))) };
}

const SentencesOut = z.preprocess((v) => (Array.isArray(v) ? { sentences: v } : v), z.object({
  sentences: z.array(z.object({ text: z.string().min(1).max(1500), evidence_ids: z.array(z.coerce.string()).max(12).catch([]), requirement_ids: z.array(z.coerce.string()).max(16).catch([]) })).min(1).max(60),
}));
/** Short names (E1, R1) save tokens and are easy for a model to copy. Anything else it cites is dropped. */
const alias = (prefix: string, ids: string[]) => {
  const map = new Map(ids.map((id, i) => [`${prefix}${i + 1}`, id]));
  const back = new Map(ids.map((id, i) => [id, `${prefix}${i + 1}`]));
  return { name: (id: string) => back.get(id), real: (list: string[]) => list.map((x) => map.get(x.replace(/[^A-Z0-9]/gi, "").toUpperCase())).filter((x): x is string => !!x) };
};
const clean = (t: string) => squash(t.replace(/\s*[[(](?:[ER]\d+(?:\s*,\s*)?)+[\])]/g, ""));
const evidenceLine = (c: ChunkLite, name?: string) => `[${name}] ${out(c.title, c.class)}: ${out(c.text, c.class)}`;
const share = (list: ProvenSentence[]) => (list.length ? list.reduce((n, s) => n + (s.proof === "green" ? 1 : s.proof === "amber" ? 0.5 : 0), 0) / list.length : 0);

async function draft(r: Of<"draft">): Promise<DraftResult> {
  const started = Date.now();
  const allow = [r.org_name, r.issuer], ctx = proofContext(r.evidence, allow), reqIds = new Set(r.requirements.map((q) => q.id));
  const E = alias("E", r.evidence.map((c) => c.id)), R = alias("R", r.requirements.map((q) => q.id));
  const flags = flagsIn([...r.requirements.map((q) => q.quote), ...r.evidence.map((c) => c.text), ...r.memories]);
  const { fit, answer } = r.evidence.length && r.requirements.length ? await ask({
    system: system("proposal-writer", `Write in ${LANGUAGE[r.lang]}, as "we", for ${out(r.org_name)}. Shape: {"sentences":[{"text":"...","evidence_ids":["E1"],"requirement_ids":["R1"]}]}. Put ids only in the id fields, never in the text.`),
    head: `Section: ${out(r.section.title)}\nIssuer: ${out(r.issuer)}\nLength: at most ${Math.min(450, Math.max(60, Math.round(r.section.target_words)))} words.`,
    lists: [
      { tag: "requirements", keep: 1, items: r.requirements.map((q) => `[${R.name(q.id)}] (${q.strength}) ${out(q.quote)}`) },
      { tag: "evidence", keep: 1, items: r.evidence.map((c) => evidenceLine(c, E.name(c.id))) },
      { tag: "memories", keep: 0, items: r.memories.map((m) => out(m)) },
    ],
  }, SentencesOut, allowedProviders(r, r.evidence)) : { fit: null, answer: null };
  let list: ProvenSentence[];
  if (answer) {
    list = answer.data.sentences.map((s): RawSentence => ({ text: clean(s.text), evidence_ids: E.real(s.evidence_ids), requirement_ids: R.real(s.requirement_ids) })).filter((s) => s.text && !NEEDED.test(s.text)).map((s) => check(s, ctx, reqIds));
    // Requirements that did not fit the prompt were never seen by the model, so the rules answer them.
    const unseen = r.requirements.slice(fit?.kept.requirements ?? 0);
    if (unseen.length) list.push(...writeOffline(r.section.title, unseen, r.evidence, allow).filter((s) => s.proof !== "red" && !list.some((x) => x.text === s.text)));
  } else list = writeOffline(r.section.title, r.requirements, r.evidence, allow).map((s) => (NEEDED.test(s.text) ? s : check(s, ctx, reqIds)));
  const { sentences, unanswered } = cover(list, r.requirements);
  const red = sentences.filter((s) => s.proof === "red").length;
  const note = `${answer ? "Written by a model and checked by code." : "Offline mode: assembled from approved library passages."} ${sentences.length - red} of ${sentences.length} sentences have a source; ${unanswered.length} mandatory ${unanswered.length === 1 ? "requirement needs" : "requirements need"} evidence.`;
  return { mode: mode(answer), sentences, unanswered, note, run: run(r, "proposal-writer", `Draft: ${r.section.title}`.slice(0, 150), started, answer, share(sentences), flags) };
}

const DO = {
  improve: "Improve the wording: plain, exact, active. Keep each fact and each id with its sentence.",
  shorten: "Cut the text to about 60% of its words. Merge sentences that say the same thing. Keep every requirement id on at least one sentence.",
  translate: "Translate each sentence. Keep names, numbers, dates and certificate names exactly as they are. Keep the ids of each sentence.",
} as const;
async function rewrite(r: Of<"rewrite">): Promise<DraftResult> {
  const started = Date.now();
  const ctx = proofContext(r.evidence, [r.org_name, r.issuer]);
  const used = [...new Set([...r.requirements.map((q) => q.id), ...r.sentences.flatMap((s) => s.requirement_ids)])], reqIds = new Set(used);
  const E = alias("E", r.evidence.map((c) => c.id)), R = alias("R", used);
  const before = r.sentences.map((s) => (NEEDED.test(squash(s.text)) ? { ...s, evidence_ids: [], proof: "red" as const, reason: "Evidence needed: nothing in the library answers this yet" } : check(s, ctx, reqIds)));
  const holes = before.filter((s) => NEEDED.test(squash(s.text))), text = before.filter((s) => !holes.includes(s));
  const flags = flagsIn([...r.sentences.map((s) => s.text), ...r.evidence.map((c) => c.text)]);
  const { fit, answer } = text.length ? await ask({
    system: system("proposal-writer", `${DO[r.mode]} Write in ${LANGUAGE[r.lang]}. Add no new fact. Shape: {"sentences":[{"text":"...","evidence_ids":["E1"],"requirement_ids":["R1"]}]}. Put ids only in the id fields, never in the text.`),
    head: `Section: ${out(r.section.title)}`,
    lists: [
      { tag: "sentences", keep: text.length, items: text.map((s) => `${out(s.text)} ${JSON.stringify({ evidence_ids: s.evidence_ids.map(E.name), requirement_ids: s.requirement_ids.map(R.name) })}`) },
      { tag: "evidence", keep: 0, items: r.evidence.filter((c) => text.some((s) => s.evidence_ids.includes(c.id))).map((c) => evidenceLine(c, E.name(c.id))) },
    ],
  }, SentencesOut, allowedProviders(r, r.evidence)) : { fit: null, answer: null };
  // A prompt that had to cut the text itself would lose words, so that answer is not used.
  const whole = answer && !fit?.user.includes("…\n") ? answer : null;
  let list: ProvenSentence[], note: string;
  if (whole) {
    list = whole.data.sentences.map((s) => ({ text: clean(s.text), evidence_ids: E.real(s.evidence_ids), requirement_ids: R.real(s.requirement_ids) })).filter((s) => s.text && !NEEDED.test(s.text)).map((s) => check(s, ctx, reqIds));
    note = { improve: "Wording improved by a model and checked by code.", shorten: "Shortened by a model and checked by code.", translate: `Translated into ${LANGUAGE[r.lang]} by a model. A person should read it before review.` }[r.mode];
  } else if (r.mode === "translate") {
    list = text;
    note = "Translation needs an AI provider. Nothing was changed.";
  } else if (r.mode === "improve") {
    list = improveOffline(text);
    note = "Offline mode: spacing tidied, repeated sentences merged, proven sentences first. The words are the same.";
  } else {
    list = shortenOffline(text, ctx, reqIds);
    note = `Offline mode: kept the best-supported sentence for each requirement. ${text.reduce((n, s) => n + countWords(s.text), 0)} words became ${list.reduce((n, s) => n + countWords(s.text), 0)}.`;
  }
  const covered = cover([...list, ...holes], r.requirements);
  return { mode: mode(whole), ...covered, note, run: run(r, "proposal-writer", `${{ improve: "Improve", shorten: "Shorten", translate: "Translate" }[r.mode]}: ${r.section.title}`.slice(0, 150), started, whole, share(covered.sentences), flags) };
}

type Crit = Of<"evaluate">["criteria"][number];
/** Offline Evaluator: 70 points for proven sentences, 20 for closed requirements, 10 for enough text to judge. */
export function evaluateOffline(c: Crit): { id: string; score: number; reason: string; fix: string } {
  if (!c.total) return { id: c.id, score: 0, reason: "There is no draft text for this criterion yet.", fix: "Draft this section in the studio." };
  const words = countWords(c.text), proven = Math.min(1, c.proven / c.total);
  const score = Math.round(70 * proven + 20 * Math.max(0, 1 - c.open.length / 5) + 10 * Math.min(1, words / 120));
  const reason = `${c.proven} of ${c.total} sentences are proven, ${c.open.length} ${c.open.length === 1 ? "requirement is" : "requirements are"} open, ${words} words.`;
  const fix = c.open.length ? `Answer this first: ${c.open[0]}` : proven < 1 ? "Add evidence to the unproven sentences, or cut them." : words < 120 ? "Add one concrete example with its source." : "Ask a reviewer to read and approve it.";
  return { id: c.id, score, reason, fix };
}
const EvaluateOut = z.preprocess((v) => (Array.isArray(v) ? { criteria: v } : v), z.object({ criteria: z.array(z.object({ id: z.coerce.string(), score: z.coerce.number(), reason: z.string(), fix: z.string() })).min(1).max(20) }));
async function evaluate(r: Of<"evaluate">): Promise<EvaluateResult> {
  const started = Date.now();
  const rules = r.criteria.map(evaluateOffline), drafted = r.criteria.filter((c) => c.total > 0);
  const { answer } = drafted.length ? await ask({
    system: system("evaluator", `Shape: {"criteria":[{"id":"C1","score":70,"reason":"...","fix":"..."}]}. Return each id once.`), head: "Read each criterion and its draft.",
    lists: [{ tag: "criteria", keep: drafted.length, items: drafted.map((c, n) => `[C${n + 1}] ${out(c.title)} (weight ${c.weight}). Proven sentences: ${c.proven} of ${c.total}. Open: ${c.open.map((o) => out(o)).join("; ") || "none"}. Draft: ${out(c.text)}`) }],
  }, EvaluateOut, allowedProviders(r)) : { answer: null };
  const criteria = rules.map((rule) => {
    const n = drafted.findIndex((c) => c.id === rule.id), c = drafted[n];
    const m = c ? answer?.data.criteria.find((x) => x.id.replace(/[[\]]/g, "") === `C${n + 1}`) : undefined;
    if (!m || !c) return rule;
    // The model judges the writing. Code sets the ceiling: unproven text and open items cannot score high.
    const cap = c.proven / c.total < 0.5 ? 50 : c.open.length ? 75 : 100;
    return { id: rule.id, score: Math.round(Math.max(0, Math.min(cap, m.score))), reason: squash(m.reason).slice(0, 400) || rule.reason, fix: squash(m.fix).slice(0, 400) || rule.fix };
  });
  const total = r.criteria.reduce((n, c) => n + c.total, 0), proven = r.criteria.reduce((n, c) => n + Math.min(c.proven, c.total), 0);
  return { mode: mode(answer), criteria, run: run(r, "evaluator", `Score ${criteria.length} criteria`, started, answer, total ? proven / total : 0, flagsIn(r.criteria.map((c) => c.text))) };
}

const CopilotOut = z.object({ answer: z.string().min(1).max(4000), used: z.array(z.coerce.string()).max(12).catch([]) });
async function copilot(r: Of<"copilot">): Promise<CopilotResult> {
  const started = Date.now();
  const agents = route(r.question), lead = agents[0] ?? agentById("intake-analyst")!;
  const names = { agents: [...agents.map((a) => a.name), "Guardian"], tools: [...new Set([...agents.flatMap((a) => a.tools), "detectInjection"])] };
  const attack = flagsIn([r.question]);
  if (attack.length) return { mode: "offline", answer: REFUSAL[r.lang], agents: ["Guardian"], tools: ["detectInjection"], sources: [], confidence: 1, run: run(r, "guardian", "Refuse a question that tries to change the rules", started, null, 1, attack) };
  const facts = r.context.facts, given = [r.context.bid, r.context.summary, r.question, ...facts.map((f) => `${f.label} ${f.quote}`)].join("\n");
  const flags = flagsIn(facts.map((f) => f.quote));
  const { answer } = await ask({
    system: system(lead.id, `Answer the question in ${LANGUAGE[r.lang]}, in at most 110 words of plain text. Use only the facts and the summary. If they do not hold the answer, say so. Never give a legal opinion. Shape: {"answer":"...","used":["F1"]}. "used" lists the facts you relied on. Do not write fact ids in the answer.`),
    head: `Question: ${out(r.question)}\nBid: ${out(r.context.bid)}`,
    lists: [{ tag: "summary", keep: 1, items: [out(r.context.summary)] }, { tag: "facts", keep: 1, items: facts.map((f, i) => `[F${i + 1}] ${out(f.label)}: ${out(f.quote)}`) }],
  }, CopilotOut, allowedProviders(r));
  const numbers = (t: string) => numbersIn(t.replace(/^\s*\d+[.)]\s/gm, ""));
  const known = new Set(numbersIn(given));
  let text = answer ? answer.data.answer.replace(/\s*[[(](?:F\d+(?:\s*,\s*)?)+[\])]/g, "").trim() : "";
  // An answer with a number the facts do not hold, or with a promise or price, is thrown away.
  const bad = answer ? (numbers(text).some((n) => !known.has(n)) ? "Answer held a number that is not in the facts" : checkPolicy(text, given).length ? "Answer broke a Guardian rule" : /\[redacted/i.test(text) ? "Answer held redacted text" : "") : "";
  const model = bad ? null : answer;
  if (!model) text = answerOffline(r.lang, r.context.summary, facts);
  if (isLegal(r.question) && !text.includes(LEGAL_NOTE[r.lang])) text = `${text}\n\n${LEGAL_NOTE[r.lang]}`;
  const picked = model ? model.data.used.map((u) => facts[Number(u.replace(/\D/g, "")) - 1]).filter((f): f is (typeof facts)[number] => !!f) : [];
  const sources = [...new Set(picked.length ? picked : facts.slice(0, 5))];
  const nums = numbers(text), found = nums.length ? nums.filter((n) => known.has(n)).length / nums.length : 1;
  // Never full marks: this measures matching numbers and sources, not whether the answer fits. Legal questions stay low.
  const confidence = Math.min(isLegal(r.question) ? 0.4 : 0.9, round((sources.length ? 0.6 : 0.2) * found + 0.4 * Math.min(1, sources.length / 3)));
  return { mode: mode(model), answer: text, ...names, sources, confidence, run: run(r, lead.id, "Answer a question in Copilot", started, model, confidence, bad ? [...flags, bad] : flags) };
}

export function runTask(r: Req): Promise<AiResult<Req["task"]>> {
  switch (r.task) {
    case "classify": return classify(r);
    case "draft": return draft(r);
    case "rewrite": return rewrite(r);
    case "evaluate": return evaluate(r);
    case "copilot": return copilot(r);
  }
}
