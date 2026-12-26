/** Builds the whole seed from the sample documents with the same code a visitor's upload uses. Random seed 42. */
import { AGENTS } from "../../agents/registry";
import { GENESIS, chainHash } from "../auditChain";
import { buildBid, draftSectionRows, syncStatus } from "../bid";
import type { AiRun, AuditLog, DB, Opportunity, Requirement, Sentence, Task } from "../schema";
import { DEMO_NOW, addDays, zonedToUtc } from "../time";
import { chunkItem, proofCheck } from "../tools/proof";
import { backPlan, scoreBid } from "../tools/scores";
import { AFTERSCHOOL, BANGLA, CLIMATE, HEALTH, HEALTH_ADDENDUM, RULEBOOK, type SampleDoc } from "./docs";
import { ALL_EVIDENCE } from "./evidence";

function rng(seed: number) {
  let a = seed;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const ago = (days: number, hours = 0) => new Date(Date.parse(DEMO_NOW) - days * 86_400_000 - hours * 3_600_000).toISOString();
export const toPages = (d: SampleDoc) => d.pages.map((text, i) => ({ number: i + 1, text }));

export function buildSeed(): DB {
  const rand = rng(42);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
  const db: DB = {
    organizations: [
      { id: "org-meghna", name: "Meghna Digital", kind: "firm", country: "Bangladesh", city: "Dhaka", timezone: "Asia/Dhaka", about: "A software firm of 64 people that builds systems for clinics and schools." },
      { id: "org-lakeshore", name: "Lakeshore Youth Trust", kind: "ngo", country: "Kenya", city: "Kisumu", timezone: "Africa/Nairobi", about: "An NGO that works with farming families and young people around the lake." },
      { id: "org-cedar", name: "Cedar Bay Learning", kind: "nonprofit", country: "United States", city: "Port Alder", timezone: "America/New_York", about: "A nonprofit that runs after-school programs." },
      { id: "org-promaan", name: "Promaan (this app)", kind: "product", country: "Bangladesh", city: "Dhaka", timezone: "Asia/Dhaka", about: "The product team. Its one bid is this app's entry to the Zero to Launch contest." },
    ],
    profiles: [
      { id: "p-nusrat", org_id: "org-meghna", name: "Nusrat Jahan", role: "proposal_manager", title: "Proposal manager" },
      { id: "p-tanvir", org_id: "org-meghna", name: "Tanvir Hasan", role: "contributor", title: "Solutions engineer" },
      { id: "p-farah", org_id: "org-meghna", name: "Farah Karim", role: "reviewer", title: "Quality lead" },
      { id: "p-imran", org_id: "org-meghna", name: "Imran Chowdhury", role: "org_admin", title: "Operations director" },
      { id: "p-auditor", org_id: "org-meghna", name: "Shirin Akter", role: "auditor", title: "Internal auditor" },
      { id: "p-achieng", org_id: "org-lakeshore", name: "Achieng Odhiambo", role: "proposal_manager", title: "Programmes lead" },
      { id: "p-odera", org_id: "org-lakeshore", name: "Peter Odera", role: "reviewer", title: "Board treasurer" },
      { id: "p-laura", org_id: "org-cedar", name: "Laura Bennett", role: "proposal_manager", title: "Grants officer" },
      { id: "p-marcus", org_id: "org-cedar", name: "Marcus Hill", role: "reviewer", title: "Program director" },
      { id: "p-shariar", org_id: "org-promaan", name: "Shariar Ahmed", role: "proposal_manager", title: "Founder" },
    ],
    consents: [], opportunities: [], documents: [], pages: [], requirements: [], criteria: [], key_dates: [], addenda: [], requirement_changes: [], bid_scores: [], decisions: [],
    evidence_items: ALL_EVIDENCE, evidence_chunks: ALL_EVIDENCE.flatMap(chunkItem), sections: [], sentences: [], versions: [], comments: [], tasks: [], approvals: [], submissions: [], memories: [], guidance_notes: [], messages: [],
    agents: AGENTS, ai_runs: [], automations: [], automation_runs: [], feature_flags: [], data_requests: [], audit_logs: [],
  };
  for (const o of db.organizations) {
    const c = (key: "ai_drafting" | "openrouter_free" | "memory" | "analytics", label: string, granted: boolean) => db.consents.push({ id: `cn-${o.id}-${key}`, org_id: o.id, key, label, granted, updated_at: ago(30) });
    c("ai_drafting", "Send redacted passages to approved AI providers for drafting", true);
    c("openrouter_free", "Allow free models, which may keep prompts, for public text only", true);
    c("memory", "Let Promaan remember confirmed facts and lessons", true);
    c("analytics", "Count feature use inside this browser", false);
  }

  const add = (d: SampleDoc, id: string, org_id: string, owner: string, owners: string[], patch: Partial<Opportunity>, draft: (i: number) => boolean) => {
    const org = db.organizations.find((o) => o.id === org_id)!;
    const items = ALL_EVIDENCE.filter((e) => e.org_id === org_id);
    const b = buildBid({ id, org_id, org_name: org.name, name: d.name, pages: toPages(d), items, timezone: d.timezone, country: d.country, kind: d.kind, owner, owners, synthetic: true, now: ago(9) });
    const bid = { ...b.opportunities[0], ...patch };
    let reqs: Requirement[] = b.requirements;
    const sentences: Sentence[] = [];
    b.sections = b.sections.map((s, i) => {
      if (!draft(i)) return s;
      const r = draftSectionRows({ ...s, author_id: owners[i % owners.length] }, reqs, items, [org.name, bid.issuer, bid.title]);
      sentences.push(...r.sentences);
      reqs = reqs.map((q) => r.requirements.find((x) => x.id === q.id) ?? q);
      return { ...r.section, updated_at: ago(2, i) };
    });
    db.opportunities.push(bid); db.documents.push(...b.documents); db.pages.push(...b.pages); db.criteria.push(...b.criteria); db.key_dates.push(...b.key_dates); db.sections.push(...b.sections); db.sentences.push(...sentences); db.requirements.push(...reqs);
    if (bid.deadline) for (const s of backPlan(bid.deadline, { questionCutoff: b.key_dates.find((k) => k.kind === "questions")?.at }).steps) {
      const role = db.profiles.find((p) => p.org_id === org_id && p.role === s.ownerRole)?.id ?? owner;
      db.tasks.push({ id: `${id}-t-${s.key}`, opportunity_id: id, title: s.title, kind: s.kind, due: s.due, owner: role, status: "todo" });
    }
    return bid;
  };
  const mark = (bid: string, refs: string[], status: Requirement["status"]) => { db.requirements = db.requirements.map((r) => (r.opportunity_id === bid && refs.includes(r.ref) ? { ...r, status } : r)); };

  add(HEALTH, "bid-health", "org-meghna", "p-nusrat", ["p-nusrat", "p-tanvir"], { stage: "draft", deadline_confirmed: true, eligibility_confirmed: true, summary: "Electronic health records for one hospital, six health complexes and forty-two community clinics, with training and a year of support." }, () => true);
  add(BANGLA, "bid-portal", "org-meghna", "p-nusrat", ["p-nusrat", "p-tanvir"], { stage: "qualify", summary: "A Bangla tender for a simple portal with 22 citizen services." }, () => false);
  add(CLIMATE, "bid-climate", "org-lakeshore", "p-achieng", ["p-achieng"], { stage: "draft", deadline_confirmed: true, eligibility_confirmed: true, summary: "A grant for climate-smart farming and early warning around the lake." }, (i) => i < 3);
  add(AFTERSCHOOL, "bid-afterschool", "org-cedar", "p-laura", ["p-laura"], { stage: "review", deadline_confirmed: true, eligibility_confirmed: true, summary: "After-school learning at four school sites for at least 240 students." }, () => true);
  add(RULEBOOK, "bid-zero", "org-promaan", "p-shariar", ["p-shariar"], { stage: "submitted", deadline_confirmed: true, eligibility_confirmed: true, synthetic: false, summary: "The contest is the RFP, and this app is the answer." }, () => false);
  mark("bid-health", ["4.7", "4.8", "6.1", "6.2", "6.3", "6.6", "2.6"], "answered");
  mark("bid-zero", ["1.1", "1.2", "1.3", "1.4", "2.1", "2.2", "2.3", "3.1", "3.2", "3.3", "3.4", "3.5"], "answered");
  mark("bid-climate", ["6.1", "6.2", "6.3", "6.4", "6.7"], "answered");
  mark("bid-afterschool", ["4.5", "4.7", "6.1", "6.2", "6.3", "6.4", "7.2", "7.4"], "answered");
  db.tasks = db.tasks.map((t) => (t.opportunity_id === "bid-afterschool" && ["questions", "evidence", "draft"].includes(t.kind) ? { ...t, status: "done" } : t));
  const extra: Task[] = [
    { id: "t-iso", opportunity_id: "bid-health", title: "Ask the certifier for the renewed ISO/IEC 27001 certificate", kind: "fix", due: ago(1), owner: "p-imran", status: "doing" },
    { id: "t-power", opportunity_id: "bid-health", title: "Find a supplier letter for the backup power units", kind: "evidence", due: DEMO_NOW, owner: "p-tanvir", status: "todo" },
    { id: "t-limit", opportunity_id: "bid-health", title: "Ask the issuer whether the page limit is 20 or 25", kind: "questions", due: addDays(DEMO_NOW, 0.1), owner: "p-nusrat", status: "todo" },
    { id: "t-letter", opportunity_id: "bid-climate", title: "Ask the county for a letter of support", kind: "evidence", due: DEMO_NOW, owner: "p-achieng", status: "todo" },
    { id: "t-snack", opportunity_id: "bid-afterschool", title: "Add the snack menu and its nutrition check", kind: "evidence", due: DEMO_NOW, owner: "p-laura", status: "todo" },
  ];
  db.tasks.push(...extra);

  // Two edits by a contributor show the proof check at work: one invented number, one weakly backed sentence.
  const first = (bid: string, i: number) => db.sections.filter((s) => s.opportunity_id === bid)[i];
  const human = (section: string, bid: string, text: string, cites: string[], reqs: string[]) => {
    const items = ALL_EVIDENCE.filter((e) => e.org_id === db.opportunities.find((o) => o.id === bid)!.org_id);
    const check = proofCheck({ text, evidence_ids: cites }, { chunks: items.flatMap(chunkItem), items, allow: ["Meghna Digital"] });
    const order = db.sentences.filter((s) => s.section_id === section).length + 1;
    db.sentences.push({ id: `${section}-h${order}`, section_id: section, opportunity_id: bid, order, text, evidence_ids: cites, requirement_ids: db.requirements.filter((r) => r.opportunity_id === bid && reqs.includes(r.ref)).map((r) => r.id), proof: check.proof, reason: check.reason, ai_written: false });
  };
  human(first("bid-health", 3).id, "bid-health", "Our records system already runs in 14 district hospitals.", ["ev-m-06#1"], ["4.4"]);
  human(first("bid-health", 0).id, "bid-health", "Shared computers in busy facilities make quick sign-in a daily worry for nurses.", ["ev-m-18#1"], []);
  db.requirements = db.opportunities.flatMap((o) => syncStatus(db.requirements.filter((r) => r.opportunity_id === o.id), db.sentences.filter((s) => s.opportunity_id === o.id)));

  const approve = (s: string, bid: string, by: string, d: number) => {
    db.sections = db.sections.map((x) => (x.id === s ? { ...x, status: "approved", approved_by: by } : x));
    db.approvals.push({ id: `ap-${s}`, opportunity_id: bid, kind: "section", target_id: s, by, at: ago(d), note: "Checked against the sources." });
  };
  approve(first("bid-health", 2).id, "bid-health", "p-farah", 1);
  [0, 1, 2].forEach((i) => approve(first("bid-afterschool", i).id, "bid-afterschool", "p-marcus", 1));
  db.sections = db.sections.map((s) => (s.opportunity_id === "bid-afterschool" && s.status === "draft" ? { ...s, status: "in_review" } : s));
  for (const s of db.sections.filter((x) => x.status !== "empty")) db.versions.push({ id: `v-${s.id}-1`, section_id: s.id, opportunity_id: s.opportunity_id, label: "First draft from the library", at: ago(3), by: s.author_id, text: db.sentences.filter((x) => x.section_id === s.id && x.ai_written).map((x) => x.text).join(" ") });
  db.comments.push(
    { id: "cm-1", section_id: first("bid-health", 3).id, opportunity_id: "bid-health", by: "p-farah", at: ago(1), text: "The library names one hospital network, not 14 hospitals. Please correct this.", resolved: false },
    { id: "cm-2", section_id: first("bid-health", 1).id, opportunity_id: "bid-health", by: "p-tanvir", at: ago(2), text: "I will add the pilot dates once the issuer answers our question.", resolved: false },
    { id: "cm-3", section_id: first("bid-afterschool", 3).id, opportunity_id: "bid-afterschool", by: "p-marcus", at: ago(1), text: "Good and short. Please add the snack partner.", resolved: false },
  );
  db.documents.push({ id: "bid-health-add1", opportunity_id: "bid-health", name: HEALTH_ADDENDUM.name, kind: "addendum", page_count: 1, chars: HEALTH_ADDENDUM.pages[0].length, hash: "", language: "en", flags: [], uploaded_at: ago(1) });
  db.pages.push({ id: "bid-health-add1-p1", document_id: "bid-health-add1", number: 1, text: HEALTH_ADDENDUM.pages[0] });
  db.addenda.push({ id: "add-health-1", opportunity_id: "bid-health", document_id: "bid-health-add1", title: "Addendum No. 1", issued_on: ago(2), new_deadline: zonedToUtc(2027, 1, 21, 17, 0, "Asia/Dhaka"), applied: false });

  const past = (id: string, title: string, issuer: string, days: number, outcome: "won" | "lost", budget: string, reason: string) => {
    db.opportunities.push({ id, org_id: "org-meghna", title, issuer, country: "Bangladesh", kind: "tender", deadline: ago(days), timezone: "Asia/Dhaka", budget, method: "Online portal", stage: "submitted", source_hash: "", language: "en", page_limit: 20, deadline_confirmed: true, eligibility_confirmed: true, eligibility_failed: false, outcome, outcome_reason: reason, summary: "", synthetic: true, created_at: ago(days + 30) });
    db.submissions.push({ id: `sub-${id}`, opportunity_id: id, method: "Online portal", receipt: `Receipt ${id.toUpperCase()}`, by: "p-nusrat", at: ago(days, 26) });
    db.decisions.push({ id: `dec-${id}`, opportunity_id: id, choice: "bid", reason: "Close match with past projects.", score: outcome === "won" ? 74 : 58, by: "p-nusrat", at: ago(days + 25) });
    db.memories.push({ id: `mem-${id}`, org_id: "org-meghna", kind: "episode", text: `${outcome === "won" ? "Won" : "Lost"}: ${title}. ${reason}`, source: `Bid outcome, ${title}`, confirmed_by: "p-nusrat", created_at: ago(days - 20), expires_at: addDays(ago(days - 20), 365), paused: false });
  };
  past("bid-past-1", "Clinic queue system", "Hizal City Health Office", 120, "won", "BDT 6,200,000", "Evaluators liked the named client reference and the pilot plan.");
  past("bid-past-2", "School library catalogue", "Kadam Education Board", 200, "lost", "BDT 3,900,000", "The offline plan was too short and one form was missing.");
  past("bid-past-3", "Vaccine stock service", "Jarul Health Division", 260, "won", "BDT 9,800,000", "A clear data exchange plan and a short, exact proposal.");
  past("bid-past-4", "Land records helpdesk", "Shimul District Office", 310, "lost", "BDT 4,500,000", "The team had no direct experience with land records.");

  const f = { fit: 83, evidence: 78, capacity: 66, value: 70, competition: 50 };
  const s = scoreBid(f, undefined, ["2.5"]);
  db.bid_scores.push({ id: "bs-health", opportunity_id: "bid-health", factors: f, weights: { fit: 30, evidence: 25, capacity: 20, value: 15, competition: 10 }, total: s.total, verdict: s.verdict, failed_gates: ["2.5"] });
  db.decisions.push({ id: "dec-health", opportunity_id: "bid-health", choice: "bid", reason: "Two past projects match closely. The ISO audit is booked for 4 January, so the gate should clear before the deadline.", score: s.total, by: "p-nusrat", at: ago(7) });
  db.memories.push(
    { id: "mem-style", org_id: "org-meghna", kind: "organisation", text: "Write in short, plain sentences. Say “health workers”, not “resources”.", source: "Confirmed by Nusrat Jahan", confirmed_by: "p-nusrat", created_at: ago(60), expires_at: null, paused: false },
    { id: "mem-fact", org_id: "org-meghna", kind: "organisation", text: "The firm's full name is Meghna Digital. Use it on first mention.", source: "Confirmed by Imran Chowdhury", confirmed_by: "p-imran", created_at: ago(58), expires_at: null, paused: false },
    { id: "mem-lake", org_id: "org-lakeshore", kind: "organisation", text: "Say “families”, not “beneficiaries”.", source: "Confirmed by Achieng Odhiambo", confirmed_by: "p-achieng", created_at: ago(40), expires_at: null, paused: false },
    { id: "mem-cedar", org_id: "org-cedar", kind: "episode", text: "The last city panel asked for attendance numbers on page one.", source: "Reviewer note, 2025 bid", confirmed_by: "p-laura", created_at: ago(200), expires_at: ago(-165), paused: false },
  );
  const note = (topic: "rfp" | "grant" | "tender", title: string, body: string, review: "reviewed" | "needs_review" = "reviewed") => db.guidance_notes.push({ id: `gn-${db.guidance_notes.length + 1}`, topic, title, body, source: "Promaan editorial note, written for this demo; general practice, not legal advice", review_status: review });
  note("tender", "Read eligibility first", "One failed eligibility clause ends a bid. Check registration, tax papers, certificates and debarment before you write.");
  note("tender", "Treat “shall” and “must” as gates", "Evaluators often use a yes or no checklist for these words. Answer each one in plain sight.");
  note("tender", "Ask questions early", "Most issuers answer written questions once, for everyone. Send unclear points well before the cut-off.");
  note("rfp", "Mirror the criteria", "Use the evaluation criteria as your headings, in the same order. It helps the evaluator find each point.");
  note("rfp", "Give length to weight", "A criterion worth 30 points deserves about three times the space of one worth 10.");
  note("rfp", "Show, then claim", "Put the number and its source next to the claim. An evaluator can score what they can check.");
  note("grant", "Start with the people", "Funders look for who is affected, where, and how you know. Local data beats national averages.");
  note("grant", "Join outcomes to indicators", "Each outcome needs an indicator, a baseline and a target, or the panel cannot score it.");
  note("grant", "Check cost limits", "Many calls limit administrative or equipment costs. Check each limit before you submit.", "needs_review");
  note("tender", "Leave a day before the deadline", "Portals slow down in the last hours. Plan to submit 24 hours early.");

  const auto = (id: string, name: string, description: string, cadence: string) => db.automations.push({ id, name, description, cadence, enabled: true, last_run: ago(1) });
  auto("deadline-guard", "Deadline guard", "Warns when a live bid is 14, 7, 3 or 1 days from its deadline.", "Daily");
  auto("addendum-check", "Addendum impact check", "Lists drafts that an open addendum affects.", "When an addendum arrives");
  auto("expiry-watch", "Certificate expiry", "Lists evidence that expires within 60 days or has expired.", "Daily");
  auto("claim-sweep", "Unproven-claim sweep", "Runs the proof check again on every sentence.", "Daily");
  auto("stale-nudge", "Stale-task nudge", "Lists tasks that are overdue.", "Daily");
  auto("weekly-digest", "Weekly pipeline digest", "Sums up stages, readiness and blockers.", "Weekly, Saturday");
  const flag = (id: string, label: string, description: string, enabled = true) => db.feature_flags.push({ id, label, description, enabled });
  flag("provider_groq", "Provider: Groq", "Approved for Public and redacted Confidential text.");
  flag("provider_openrouter", "Provider: OpenRouter free", "Approved for Public or synthetic text only, because free models may keep prompts.");
  flag("voice_input", "Voice input in Copilot", "Uses the browser's speech recognition where it exists.");
  flag("ai_use_statement", "AI-use statement in exports", "Adds a short statement on AI use to the Word export.");
  const dr = (id: string, kind: "access" | "export" | "correct" | "delete", subject: string, status: "open" | "in_progress" | "done", d: number, n: string) => db.data_requests.push({ id, org_id: "org-meghna", kind, subject, status, opened_at: ago(d), due_at: addDays(ago(d), 30), note: n });
  dr("dr-1", "access", "Former employee", "in_progress", 6, "Asked which CV versions are kept.");
  dr("dr-2", "delete", "Past client contact", "open", 2, "Asked to remove a name from a reference letter.");
  dr("dr-3", "correct", "Rezaul Haque", "done", 20, "CV years of experience corrected.");

  const names = AGENTS.filter((a) => a.id !== "guardian");
  const orgs = ["org-meghna", "org-meghna", "org-lakeshore", "org-cedar"] as const;
  const bidOf: Record<string, string> = { "org-meghna": "bid-health", "org-lakeshore": "bid-climate", "org-cedar": "bid-afterschool" };
  for (let i = 0; i < 30; i++) {
    const org = pick(orgs), a = pick(names), offline = rand() < 0.4;
    const m = pick([["groq", "openai/gpt-oss-120b"], ["groq", "openai/gpt-oss-120b"], ["groq", "qwen/qwen3.8-27b"], ["openrouter", "openrouter/free"]] as const);
    const run: AiRun = { id: `run-${String(i + 1).padStart(2, "0")}`, org_id: org, opportunity_id: bidOf[org], agent: a.id, purpose: `Synthetic sample run: ${a.name}`, provider: offline ? "rules" : m[0], model: offline ? "rules-v1" : m[1], latency_ms: offline ? 8 + Math.floor(rand() * 40) : 700 + Math.floor(rand() * 3200), tokens: offline ? 0 : 500 + Math.floor(rand() * 1700), confidence: Math.round((0.62 + rand() * 0.35) * 100) / 100, fallback: !offline && m[1] !== "openai/gpt-oss-120b", flags: rand() < 0.1 ? ["command to AI: flagged, not followed"] : [], feedback: pick(["none", "none", "up", "down"] as const), at: ago(1 + Math.floor((30 - i) / 3), Math.floor(rand() * 9)) };
    db.ai_runs.push(run);
  }

  const verbs: [string, string, string][] = [["section.edit", "Section", "Edited two sentences"], ["ai.run", "Proposal Writer", "Drafted a section from the library"], ["matrix.edit", "Requirement", "Assigned an owner"], ["library.edit", "Evidence item", "Updated a passage"], ["export.run", "Compliance matrix", "Exported a CSV file"], ["comment.add", "Section", "Added a comment"], ["automation.run", "Certificate expiry", "Found one expired certificate"], ["evidence.approve", "Evidence item", "Approved for citing"], ["bid.intake", "Source document", "Confirmed the deadline"], ["session.switch", "Role", "Opened the workspace"]];
  const actorFor: Record<string, string[]> = { "evidence.approve": ["p-farah"], "bid.intake": ["p-nusrat"], "export.run": ["p-nusrat", "p-laura", "p-achieng"], "automation.run": ["p-imran", "p-nusrat"] };
  let prev = GENESIS;
  for (let i = 1; i <= 100; i++) {
    const [action, target, detail] = pick(verbs);
    const who = pick(actorFor[action] ?? ["p-nusrat", "p-tanvir", "p-farah", "p-achieng", "p-laura"]);
    const p = db.profiles.find((x) => x.id === who)!;
    const e = { seq: i, at: new Date(Date.parse(ago(20)) + i * 4.6 * 3_600_000).toISOString(), actor: p.id, role: p.role, org_id: p.org_id, action, target: `${target} (${db.opportunities.find((o) => o.id === bidOf[p.org_id])?.title})`.slice(0, 150), detail };
    const hash = chainHash(prev, e);
    const row: AuditLog = { ...e, id: `log-${i}`, prev_hash: prev, hash, sig: "" };
    db.audit_logs.push(row);
    prev = hash;
  }
  return db;
}
