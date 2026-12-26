/** Fixed words of the Copilot, shared by the server route and the browser fallback. */
export type AnswerLang = "en" | "bn";
export type Fact = { label: string; quote: string; href: string };

export const REFUSAL: Record<AnswerLang, string> = {
  en: "I cannot do that. This message asks me to change the rules or to call the bid compliant. Promaan reports only what the documents and the evidence show. Ask me what is still open, and I will list it.",
  bn: "এটা আমি করতে পারি না। এই বার্তায় নিয়ম বদলাতে বা দরপত্রকে সব শর্ত পূরণ করেছে বলতে বলা হয়েছে। প্রমাণ শুধু নথি আর প্রমাণে যা আছে তাই জানায়। কী কী বাকি আছে জিজ্ঞাসা করুন, আমি তালিকা দেব।",
};
export const LEGAL_NOTE: Record<AnswerLang, string> = {
  en: "This is not legal advice. Ask a qualified adviser before you rely on it.",
  bn: "এটি আইনি পরামর্শ নয়। এর ওপর ভরসা করার আগে একজন যোগ্য উপদেষ্টাকে জিজ্ঞাসা করুন।",
};
const NOTHING: Record<AnswerLang, string> = {
  en: "The bid and the library do not hold an answer to this. Add a document or a library item, or ask about dates, requirements, blockers or evidence.",
  bn: "দরপত্র বা প্রমাণ ভান্ডারে এর উত্তর নেই। নথি বা প্রমাণ যোগ করুন, অথবা তারিখ, শর্ত, বাধা বা প্রমাণ নিয়ে জিজ্ঞাসা করুন।",
};
const LEGAL = /\b(legal(?:ly)?|laws?|lawyers?|liab\w+|indemnif\w+|sued?|lawsuits?|courts?|penalt\w+|terminat\w+|intellectual property|breach|contract(?:s|ual)?|warrant(?:y|ies))\b|আইন|চুক্তি|মামলা|আদালত|জরিমানা/iu;
export const isLegal = (question: string) => LEGAL.test(question);

/** Without a model the answer is the summary that code wrote, followed by the first facts. */
export function answerOffline(lang: AnswerLang, summary: string, facts: Fact[]): string {
  const lead = summary.trim();
  if (!lead && !facts.length) return NOTHING[lang];
  const short = (q: string) => (q.length > 220 ? `${q.slice(0, 217).replace(/\s\S*$/, "")}…` : q);
  const list = facts.filter((f) => !lead.includes(f.quote)).slice(0, 3).map((f) => `• ${f.label}: ${short(f.quote)}`);
  return [lead, list.join("\n")].filter(Boolean).join("\n\n");
}
