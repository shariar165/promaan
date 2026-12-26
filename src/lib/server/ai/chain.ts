/**
 * Model chain, server only: Groq (three models), then OpenRouter free, then null, which means "use the rules".
 * Reads GROQ_API_KEY and OPENROUTER_API_KEY. Prompts and keys are never logged.
 */
import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import type { z } from "zod";

export type ProviderId = "groq" | "openrouter";
type Link = { provider: ProviderId; model: string; url: string; env: "GROQ_API_KEY" | "OPENROUTER_API_KEY" };
const GROQ = "https://api.groq.com/openai/v1/chat/completions";
const OPENROUTER = "https://openrouter.ai/api/v1/chat/completions";
export const CHAIN: readonly Link[] = [
  { provider: "groq", model: "openai/gpt-oss-120b", url: GROQ, env: "GROQ_API_KEY" },
  { provider: "groq", model: "qwen/qwen3.8-27b", url: GROQ, env: "GROQ_API_KEY" },
  { provider: "groq", model: "openai/gpt-oss-20b", url: GROQ, env: "GROQ_API_KEY" },
  { provider: "openrouter", model: "openrouter/free", url: OPENROUTER, env: "OPENROUTER_API_KEY" },
];
export const TIMEOUT_MS = 10_000;
export const PROMPT_BUDGET = 2400;
const DAY_SECONDS = 86_400;

/** Rough token count: four characters a token, one token for each Bangla character. */
export function estimateTokens(s: string): number {
  const bn = s.match(/[\u0980-\u09FF]/g)?.length ?? 0;
  return Math.ceil((s.length - bn) / 4) + bn;
}

/** One list of the prompt. Items are dropped from the end until the prompt fits, but never below `keep`. */
export type PromptList = { tag: string; items: string[]; keep: number };
export type Prompt = { system: string; head: string; lists: PromptList[] };
/** Document text sits between data tags. A text that tries to close the tag loses its bracket. */
const inert = (s: string) => s.replace(/<(\/?\s*data)/gi, "($1");
const render = (p: Prompt) => [p.head, ...p.lists.filter((l) => l.items.length).map((l) => `<data name="${l.tag}">\n${l.items.map(inert).join("\n")}\n</data>`)].join("\n\n");

/** Trims lists last item first, the largest list first, then shortens the longest text that is left. */
export function fitPrompt(p: Prompt, budget = PROMPT_BUDGET): { user: string; kept: Record<string, number>; tokens: number } {
  const lists = p.lists.map((l) => ({ ...l, items: [...l.items] }));
  const size = () => estimateTokens(p.system) + estimateTokens(render({ ...p, lists }));
  const weight = (l: PromptList) => estimateTokens(l.items.join("\n"));
  for (let guard = 0; guard < 400 && size() > budget; guard++) {
    const droppable = lists.filter((l) => l.items.length > l.keep).sort((a, b) => weight(b) - weight(a))[0];
    if (droppable) { droppable.items.pop(); continue; }
    const longest = lists.flatMap((l) => l.items.map((text, i) => ({ l, i, n: text.length }))).sort((a, b) => b.n - a.n)[0];
    if (!longest || longest.n < 120) break;
    longest.l.items[longest.i] = `${longest.l.items[longest.i].slice(0, Math.floor(longest.n * 0.75))}…`;
  }
  return { user: render({ ...p, lists }), kept: Object.fromEntries(lists.map((l) => [l.tag, l.items.length])), tokens: size() };
}

/** Accepts plain JSON, fenced JSON, and JSON after a <think> block. */
export function parseModelJson(raw: string): unknown {
  let s = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/^[\s\S]*<\/think>/i, "").trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  try { return JSON.parse(s); } catch { /* try the outermost brackets */ }
  const from = s.search(/[{[]/), to = Math.max(s.lastIndexOf("}"), s.lastIndexOf("]"));
  if (from >= 0 && to > from) { try { return JSON.parse(s.slice(from, to + 1)); } catch { /* not JSON */ } }
  return undefined;
}

export type ChainResult<T> = { data: T; provider: ProviderId; model: string; latency_ms: number; tokens: number; fallback: boolean; tried: string[]; cached: boolean };
type Saved = { data: unknown; provider: ProviderId; model: string; tokens: number; tried: string[] };
type Options<T> = { system: string; user: string; schema: z.ZodType<T>; providers: readonly ProviderId[]; maxTokens?: number };

export const modelsFor = (providers: readonly ProviderId[]) => CHAIN.filter((l) => providers.includes(l.provider) && !!process.env[l.env]);

async function ask<T>(links: Link[], o: Options<T>, tried: string[]): Promise<Saved | null> {
  for (const link of links) {
    try {
      const res = await fetch(link.url, {
        method: "POST", cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { "content-type": "application/json", authorization: `Bearer ${process.env[link.env]}` },
        body: JSON.stringify({
          model: link.model, temperature: 0.2, max_tokens: o.maxTokens ?? 1200, response_format: { type: "json_object" },
          ...(link.model.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
          messages: [{ role: "system", content: o.system }, { role: "user", content: o.user }],
        }),
      });
      // 429, 413, 400, 5xx and every other refusal: the next model gets the same prompt.
      if (!res.ok) { tried.push(`${link.model}: ${res.status}`); continue; }
      const body = (await res.json()) as { choices?: { message?: { content?: string | null } }[]; usage?: { total_tokens?: number } };
      const text = body.choices?.[0]?.message?.content ?? "";
      const parsed = o.schema.safeParse(parseModelJson(text));
      if (!parsed.success) { tried.push(`${link.model}: answer did not match the schema`); continue; }
      return { data: parsed.data, provider: link.provider, model: link.model, tokens: body.usage?.total_tokens ?? estimateTokens(o.system + o.user + text), tried: [...tried] };
    } catch (e) {
      tried.push(`${link.model}: ${e instanceof Error && e.name === "TimeoutError" ? "no answer in 10 s" : "network error"}`);
    }
  }
  return null;
}

/** Runs the chain. A good answer is kept for a day by content hash; a failure is never kept. */
export async function callChain<T>(o: Options<T>): Promise<ChainResult<T> | null> {
  const links = modelsFor(o.providers);
  if (!links.length) return null;
  const started = Date.now();
  const tried: string[] = [];
  let fresh = false;
  const key = createHash("sha256").update(JSON.stringify([links.map((l) => l.model), o.maxTokens ?? 1200, o.system, o.user])).digest("hex");
  const cached = unstable_cache(async () => {
    fresh = true;
    const r = await ask(links, o, tried);
    if (!r) throw new Error("chain_empty"); // a throw keeps the failure out of the cache
    return r;
  }, ["promaan-ai", key], { revalidate: DAY_SECONDS });
  try {
    const r = await cached();
    const again = o.schema.safeParse(r.data);
    if (!again.success) return null;
    return { data: again.data, provider: r.provider, model: r.model, latency_ms: Date.now() - started, tokens: fresh ? r.tokens : 0, fallback: r.tried.length > 0, tried: r.tried, cached: !fresh };
  } catch {
    return null;
  }
}
