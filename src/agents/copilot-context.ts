/**
 * What the Copilot knows. Runs in the browser before any model call: the router picks one to three agents,
 * their tools read the bid, and code writes a short summary that already answers the question.
 */
import { addendumChanges } from "../lib/automations";
import { gates, sectionWords, suggestFactors, type BidView } from "../lib/bid";
import type { RunInfo } from "../lib/contracts";
import type { Agent, DB, EvidenceItem } from "../lib/schema";
import { SEED } from "../lib/seed";
import { DAY, daysLeft, formatInZone, isExpired, nowMs, zoneCity } from "../lib/time";
import { extractDocument } from "../lib/tools/extract";
import { detectInjection } from "../lib/tools/guardian";
import { searchEvidence } from "../lib/tools/proof";
import { contentStems, expandQuery, normDigits } from "../lib/tools/words";
import { REFUSAL, isLegal, LEGAL_NOTE, answerOffline, type AnswerLang, type Fact } from "./answers";
import { AGENTS, route } from "./registry";

export type CopilotContext = { agents: Agent[]; tools: string[]; facts: Fact[]; summary: string; bid: string; synthetic: boolean };
type Part = { facts: Fact[]; line: string };

export const answerLang = (question: string): AnswerLang => (/[\u0980-\u09FF]/.test(question) ? "bn" : "en");
/** Bangla letters can be stored in two ways, so the question and the routing words are brought to one form first. */
export function pickAgents(question: string, agents: Agent[] = AGENTS): Agent[] {
  const same = agents.map((a) => ({ ...a, keywords: a.keywords.map((k) => k.normalize("NFC")) }));
  const picked = route(question.normalize("NFC"), same);
  return picked.length ? picked.slice(0, 3) : same.filter((a) => a.id === "intake-analyst");
}

export function buildContext(question: string, v: BidView, db: DB, agents: Agent[], lang: AnswerLang): CopilotContext {
  const { bid } = v, bn = lang === "bn", q = `?bid=${bid.id}`;
  const say = (en: string, b: string) => (bn ? b : en);
  const n = (x: number) => (bn ? x.toLocaleString("bn-BD") : String(x));
  const org = db.organizations.find((o) => o.id === bid.org_id);
  const when = (iso: string, zone = bid.timezone) => `${formatInZone(iso, zone, lang)} (${zoneCity(zone)})`;
  const both = (iso: string) => (org && org.timezone !== bid.timezone ? `${when(iso)}, ${say("which is", "অর্থাৎ")} ${when(iso, org.timezone)}` : when(iso));
  // Restricted items never leave the browser, so the Copilot does not read them at all.
  const items: EvidenceItem[] = db.evidence_items.filter((e) => e.org_id === bid.org_id && e.class !== "Restricted");
  const open = v.requirements.filter((r) => r.strength === "must" && r.status !== "answered" && r.status !== "not_applicable");
  const left = daysLeft(bid.deadline);
  const reqFact = (r: (typeof v.requirements)[number]): Fact => ({ label: say(`Clause ${r.ref}, page ${r.page}`, `ধারা ${r.ref}, পৃষ্ঠা ${n(r.page)}`), quote: r.quote, href: `/app/matrix${q}&req=${r.id}` });
  const deadlineFact = (): Fact[] => (bid.deadline ? [{ label: say("Deadline", "শেষ সময়"), quote: both(bid.deadline), href: `/app/plan${q}` }] : []);
  const usedItems = new Set<string>();

  const deadlines = (): Part => {
    const tasks = db.tasks.filter((t) => t.opportunity_id === bid.id && t.status !== "done").sort((a, b) => Date.parse(a.due) - Date.parse(b.due));
    const late = tasks.filter((t) => Date.parse(t.due) < nowMs()).length;
    const moved = db.addenda.find((a) => a.opportunity_id === bid.id && a.new_deadline && !a.applied);
    const line = bid.deadline
      ? say(`The deadline is ${both(bid.deadline)}. ${left! < 0 ? "It has passed." : `${left} ${left === 1 ? "day is" : "days are"} left.`}`, `শেষ সময় ${both(bid.deadline)}। ${left! < 0 ? "সময় শেষ হয়ে গেছে।" : `${n(left!)} দিন বাকি।`}`)
      : say("The document gives no deadline. Enter it in Intake and confirm it with the issuer.", "নথিতে শেষ সময় নেই। নথি গ্রহণ পাতায় লিখুন এবং আহ্বানকারীর কাছে নিশ্চিত করুন।");
    const extra = moved ? say(` ${moved.title} moves it to ${both(moved.new_deadline!)}. It is not applied yet.`, ` ${moved.title} এটি বদলে ${both(moved.new_deadline!)} করেছে। এখনো প্রয়োগ করা হয়নি।`) : "";
    const lateLine = late ? say(` ${late} ${late === 1 ? "task is" : "tasks are"} overdue.`, ` ${n(late)}টি কাজে দেরি হয়েছে।`) : "";
    return {
      line: line + extra + lateLine,
      facts: [...deadlineFact(), ...v.key_dates.filter((d) => d.kind !== "deadline").slice(0, 3).map((d) => ({ label: `${d.label.slice(0, 150)}, ${both(d.at)}`.slice(0, 200), quote: d.quote, href: `/app/plan${q}` })), ...tasks.slice(0, 3).map((t) => ({ label: say("Open task", "বাকি কাজ"), quote: `${t.title}: ${say("due", "শেষ তারিখ")} ${when(t.due, org?.timezone ?? bid.timezone)}`, href: `/app/plan${q}` }))],
    };
  };
  const readiness = (): Part => {
    const r = v.readiness, kinds = v.blockers.filter((b) => b.kind !== "approval");
    const top = (kinds.length ? kinds : v.blockers).slice(0, 5);
    return {
      line: say(`Readiness is ${r.score} of 100${r.capped ? `. The raw score is ${r.raw}, held back because ${r.capReason.charAt(0).toLowerCase()}${r.capReason.slice(1).replace(/\.$/, "")}` : ""}. ${v.blockers.length} blockers are open, ${open.length} of them mandatory items.${top[0] ? ` Start with this: ${top[0].title}.` : ""}`,
        `প্রস্তুতি ১০০-র মধ্যে ${n(r.score)}। ${n(v.blockers.length)}টি বাধা আছে, তার মধ্যে ${n(open.length)}টি আবশ্যিক শর্ত।${top[0] ? ` প্রথমে এটি ঠিক করুন: ${top[0].title}।` : ""}`),
      facts: top.map((b) => ({ label: b.title.slice(0, 200), quote: b.detail || b.title, href: b.href })),
    };
  };
  const requirements = (): Part => {
    const words = new Set(contentStems(expandQuery(question)).filter((w) => !/^(requir|mandatory|claus|form|open)/.test(w)));
    const near = v.requirements.map((r) => ({ r, hits: new Set(contentStems(r.quote).filter((w) => words.has(w))).size })).filter((x) => x.hits > 0).sort((a, b) => b.hits - a.hits).slice(0, 3).map((x) => x.r);
    const must = v.requirements.filter((r) => r.strength === "must").length;
    const source = db.documents.find((d) => d.opportunity_id === bid.id && d.kind === "source");
    const pages = db.pages.filter((p) => p.document_id === source?.id).sort((a, b) => a.number - b.number);
    const conflicts = /conflict|contradict|unclear|page|limit|দ্বন্দ্ব|অস্পষ্ট|পৃষ্ঠা/i.test(question) && pages.length ? extractDocument(pages, { timezone: bid.timezone }).conflicts : [];
    const shown = near.length ? near : open.slice(0, 4);
    return {
      line: say(`The bid has ${v.requirements.length} requirements, ${must} of them mandatory. ${open.length} mandatory ones are still open.${conflicts[0] ? ` ${conflicts[0].detail}` : ""}`, `মোট ${n(v.requirements.length)}টি শর্ত আছে, তার ${n(must)}টি আবশ্যিক। ${n(open.length)}টি আবশ্যিক শর্ত এখনো বাকি।${conflicts[0] ? ` নথিতে অমিল আছে: ${conflicts[0].topic}।` : ""}`),
      facts: [...conflicts.slice(0, 2).map((c) => ({ label: say(`Conflict: ${c.topic}`, `অমিল: ${c.topic}`), quote: `${c.detail} ${c.sources.map((s) => `“${s.quote}”`).join(" ")}`.slice(0, 1190), href: `/app/matrix${q}` })), ...shown.map(reqFact)],
    };
  };
  const addendum = (): Part => {
    const adds = db.addenda.filter((a) => a.opportunity_id === bid.id);
    if (!adds.length) return { line: say("No addendum has been added to this bid.", "এই দরপত্রে কোনো সংশোধনী যোগ করা হয়নি।"), facts: [] };
    const ch = addendumChanges(db, bid), of = (k: string) => ch.filter((c) => c.kind === k).length;
    const a = adds[adds.length - 1], drafts = new Set(ch.flatMap((c) => c.section_ids)).size;
    return {
      line: say(`${a.title} has ${of("new")} new, ${of("changed")} changed and ${of("removed")} removed requirements${a.new_deadline ? `, and moves the deadline to ${both(a.new_deadline)}` : ""}. ${drafts} ${drafts === 1 ? "section is" : "sections are"} affected. ${a.applied ? "It is applied." : "It is not applied yet."}`,
        `${a.title}: ${n(of("new"))}টি নতুন, ${n(of("changed"))}টি বদলানো ও ${n(of("removed"))}টি বাদ দেওয়া শর্ত${a.new_deadline ? `, আর নতুন শেষ সময় ${both(a.new_deadline)}` : ""}। ${n(drafts)}টি অংশে প্রভাব পড়ে। ${a.applied ? "এটি প্রয়োগ করা হয়েছে।" : "এটি এখনো প্রয়োগ করা হয়নি।"}`),
      facts: ch.slice(0, 6).map((c) => ({ label: say(`${{ new: "New", changed: "Changed", removed: "Removed" }[c.kind]}: clause ${c.ref}`, `${{ new: "নতুন", changed: "বদলানো", removed: "বাদ" }[c.kind]}: ধারা ${c.ref}`), quote: c.after || c.before, href: `/app/matrix${q}` })),
    };
  };
  const strategy = (): Part => {
    const g = gates(v, items), failed = g.filter((x) => x.state === "fail"), unsure = g.filter((x) => x.state === "check");
    const past = db.opportunities.filter((o) => o.outcome === "won" || o.outcome === "lost");
    const saved = db.bid_scores.find((s) => s.opportunity_id === bid.id);
    const s = saved ?? suggestFactors(v, left, past.filter((o) => o.outcome === "won").length, past.filter((o) => o.outcome === "lost").length);
    const word = (x: string) => ({ bid: say("bid", "দর দিন"), consider: say("consider", "ভেবে দেখুন"), no_bid: say("no-bid", "দর দেবেন না") })[x] ?? x;
    const verdict = failed.length ? "no_bid" : s.verdict;
    const decided = db.decisions.find((d) => d.opportunity_id === bid.id);
    return {
      line: say(`The bid score is ${s.total} of 100. By the formula that means: ${word(verdict)}. ${failed.length} eligibility ${failed.length === 1 ? "gate fails" : "gates fail"} and ${unsure.length} need a person to check. ${decided ? "A decision is on record." : "A named person makes the decision."}`,
        `দর স্কোর ১০০-র মধ্যে ${n(s.total)}। সূত্র অনুযায়ী ফল: ${word(verdict)}। ${n(failed.length)}টি যোগ্যতার শর্ত পূরণ হয়নি, ${n(unsure.length)}টি একজন মানুষকে দেখতে হবে। ${decided ? "সিদ্ধান্ত লেখা আছে।" : "সিদ্ধান্ত নেবেন একজন নির্দিষ্ট ব্যক্তি।"}`),
      facts: [{ label: say("Bid score factors", "দর স্কোরের উপাদান"), quote: Object.entries(s.factors).map(([k, x]) => `${k} ${x}`).join(", "), href: `/app/decision${q}` }, ...[...failed, ...unsure].slice(0, 4).map((x) => ({ label: `${x.why.slice(0, 150)} (${say("clause", "ধারা")} ${x.req.ref})`, quote: x.req.quote, href: `/app/decision${q}` }))],
    };
  };
  const evidence = (): Part => {
    const expiring = items.filter((e) => e.expires_on && Date.parse(e.expires_on) < nowMs() + 60 * DAY).sort((a, b) => Date.parse(a.expires_on!) - Date.parse(b.expires_on!));
    const gone = expiring.filter((e) => isExpired(e.expires_on));
    const aboutExpiry = /expir|valid|renew|মেয়াদ|মেয়াদ/i.test(question);
    const { hits } = searchEvidence(question, items, { limit: 4 });
    const strong = hits.filter((h) => h.score > 4);
    strong.forEach((h) => usedItems.add(h.item.id));
    const day = (e: EvidenceItem) => formatInZone(e.expires_on!, "UTC", lang, false);
    const exp = expiring.slice(0, 4).map((e) => ({ label: `${e.title}: ${isExpired(e.expires_on) ? say("expired", "মেয়াদ শেষ") : say("expires", "মেয়াদ শেষ হবে")} ${day(e)}`.slice(0, 200), quote: say(isExpired(e.expires_on) ? "It cannot be cited until it is renewed." : "Renew it before it is needed.", isExpired(e.expires_on) ? "নবায়ন না করা পর্যন্ত এটি প্রমাণ হিসেবে দেওয়া যাবে না।" : "দরকারের আগেই নবায়ন করুন।"), href: `/app/library${q}&item=${e.id}` }));
    if (aboutExpiry) return { facts: exp, line: expiring.length ? say(`${gone.length} library ${gone.length === 1 ? "item has" : "items have"} expired and ${expiring.length - gone.length} more expire within 60 days.${gone[0] ? ` Expired: ${gone.map((e) => e.title).slice(0, 3).join(", ")}.` : ""}`, `${n(gone.length)}টি প্রমাণের মেয়াদ শেষ, আর ${n(expiring.length - gone.length)}টির মেয়াদ ৬০ দিনের মধ্যে শেষ হবে।${gone[0] ? ` মেয়াদ শেষ: ${gone.map((e) => e.title).slice(0, 3).join(", ")}।` : ""}`) : say("No library item has expired, and none expires within 60 days.", "কোনো প্রমাণের মেয়াদ শেষ হয়নি, ৬০ দিনের মধ্যেও শেষ হবে না।") };
    return {
      facts: strong.map((h) => ({ label: h.chunk.title, quote: h.chunk.text, href: `/app/library${q}&item=${h.item.id}` })),
      line: strong[0] ? say(`The library has ${strong.length} approved ${strong.length === 1 ? "passage" : "passages"} on this. The closest is “${strong[0].chunk.title}”.`, `এ বিষয়ে প্রমাণ ভান্ডারে ${n(strong.length)}টি অনুমোদিত অংশ আছে। সবচেয়ে কাছের: “${strong[0].chunk.title}”।`) : say("The library has no approved passage on this.", "এ বিষয়ে প্রমাণ ভান্ডারে কোনো অনুমোদিত অংশ নেই।"),
    };
  };
  const drafts = (): Part => {
    const done = v.sections.filter((s) => s.status !== "empty"), red = v.sentences.filter((s) => s.proof === "red");
    return {
      line: say(`${done.length} of ${v.sections.length} sections have a draft, ${v.words} words in total. ${Math.round(100 * v.provenShare)}% of the sentences are proven and ${red.length} need evidence. Write or change a section in the studio.`, `${n(v.sections.length)}টি অংশের ${n(done.length)}টির খসড়া আছে, মোট ${n(v.words)} শব্দ। ${n(Math.round(100 * v.provenShare))}% বাক্য প্রমাণিত, ${n(red.length)}টির প্রমাণ দরকার। স্টুডিওতে লিখুন বা বদলান।`),
      facts: v.sections.map((s) => ({ s, r: red.filter((x) => x.section_id === s.id).length })).sort((a, b) => b.r - a.r).slice(0, 4).map(({ s, r }) => ({ label: s.title, quote: say(`${sectionWords(v.sentences, s.id)} of ${s.max_words} words, ${r} unproven, ${s.status.replace("_", " ")}`, `${n(s.max_words)} শব্দের মধ্যে ${n(sectionWords(v.sentences, s.id))}, ${n(r)}টি অপ্রমাণিত`), href: `/app/studio${q}&section=${s.id}` })),
    };
  };
  const about = (): Part => ({
    line: say(`“${bid.title}” is a call from ${bid.issuer}. Budget: ${bid.budget}. ${bid.page_limit ? `Page limit: ${bid.page_limit}. ` : ""}${bid.deadline ? `Deadline: ${both(bid.deadline)}.` : "No deadline is given."}`, `“${bid.title}”, আহ্বানকারী ${bid.issuer}। বাজেট: ${bid.budget}। ${bid.page_limit ? `পৃষ্ঠার সীমা: ${n(bid.page_limit)}। ` : ""}${bid.deadline ? `শেষ সময়: ${both(bid.deadline)}।` : "শেষ সময় দেওয়া নেই।"}`),
    facts: [{ label: say("Budget", "বাজেট"), quote: bid.budget, href: `/app/intake${q}` }, { label: say("How to submit", "জমার নিয়ম"), quote: bid.method, href: `/app/intake${q}` }, ...deadlineFact(), ...v.criteria.slice(0, 4).map((c) => ({ label: say(`Criterion, page ${c.page}`, `মূল্যায়নের মানদণ্ড, পৃষ্ঠা ${n(c.page)}`), quote: c.quote, href: `/app/review${q}` }))],
  });
  const TOOLS: Record<string, () => Part> = { "intake-analyst": about, "compliance-extractor": requirements, "addendum-watcher": addendum, "bid-strategist": strategy, "evidence-finder": evidence, "proposal-writer": drafts, evaluator: readiness, "deadline-manager": deadlines };

  const parts = agents.map((a) => TOOLS[a.id]?.()).filter((p): p is Part => !!p);
  const refs: string[] = normDigits(question).match(/\d+(?:\.\d+)+[a-z]?/g) ?? [];
  const named = v.requirements.filter((r) => refs.includes(r.ref)).slice(0, 3);
  const lead = named.map((r) => say(`Clause ${r.ref} says: “${r.quote}” Its status is ${r.status.replace("_", " ")}.`, `ধারা ${r.ref}: “${r.quote}”`));
  // Facts are taken in turn from each agent, so the first one cannot crowd out the others.
  const facts: Fact[] = named.map(reqFact);
  for (let i = 0; i < 12; i++) for (const p of parts) { const f = p.facts[i]; if (f && facts.length < 12 && !facts.some((x) => x.quote === f.quote && x.label === f.label)) facts.push(f); }
  const own = items.filter((e) => usedItems.has(e.id));
  return {
    agents, tools: [...new Set(agents.flatMap((a) => a.tools))],
    facts: facts.map((f) => ({ label: f.label.slice(0, 200), quote: f.quote.slice(0, 1200), href: f.href.slice(0, 300) })),
    summary: [...lead, ...parts.map((p) => p.line)].join(" ").slice(0, 1500),
    bid: `${bid.title}, ${bid.issuer}. ${say("Stage", "ধাপ")}: ${bid.stage}.`.slice(0, 600),
    // Free models may keep prompts: a passage a visitor added is not synthetic unless it is marked Public.
    synthetic: bid.synthetic && own.every((e) => e.class === "Public" || SEED.evidence_items.some((s) => s.id === e.id && s.body === e.body)),
  };
}

export type LocalAnswer = { answer: string; agents: string[]; tools: string[]; sources: Fact[]; confidence: number; mode: "offline"; run: RunInfo };
/** The same answer without the server: used when the API cannot be reached. */
export function answerLocally(question: string, c: CopilotContext, lang: AnswerLang, opportunity_id: string): LocalAnswer {
  const attack = detectInjection(question).map((f) => `${f.kind}: ${f.match}`.slice(0, 300));
  const legal = isLegal(question) ? `\n\n${LEGAL_NOTE[lang]}` : "";
  const sources = attack.length ? [] : c.facts.slice(0, 5);
  const confidence = attack.length ? 1 : Math.round((sources.length ? 0.6 + 0.4 * Math.min(1, sources.length / 3) : 0.2) * 100) / 100;
  const agent = attack.length ? "guardian" : (c.agents[0]?.id ?? "intake-analyst");
  return {
    answer: attack.length ? REFUSAL[lang] : answerOffline(lang, c.summary, c.facts) + legal, sources, confidence, mode: "offline",
    agents: attack.length ? ["Guardian"] : [...c.agents.map((a) => a.name), "Guardian"], tools: attack.length ? ["detectInjection"] : [...c.tools, "detectInjection"],
    run: { opportunity_id, agent, purpose: attack.length ? "Refuse a question that tries to change the rules" : "Answer a question in Copilot, in the browser", provider: "rules", model: "rules-v1", latency_ms: 0, tokens: 0, confidence, fallback: true, flags: attack },
  };
}
