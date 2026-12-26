# PROMAAN: build and ship it all from this one prompt

You are Claude Code, lead engineer and product designer. Build PROMAAN, an AI platform that answers RFPs, grants and tenders with proof, test it, and put it live on Vercel in one run of at most 60 minutes. Frontend, backend and AI all run on Vercel, with no other server.

## 0. HOW TO WORK
- Never ask questions or stop at a plan. Decide, log choices in `DECISIONS.md`, keep building. I will only reply Approve, Continue, Yes, Deploy or Run. Tick finished phases in `PROGRESS.md`; on "Continue", read it and resume.
- Run `date` now and at every phase. Feature freeze at minute 45, final deploy by 55. At the freeze, remove unfinished buttons; ship no dead ones.
- For this run I approve: installing the npm packages named here; creating the public GitHub repo `promaan` and pushing to its `main`; creating and linking the Vercel project `promaan`; copying the keys in `.env.local` to that project; and deploying that project to production as often as needed. Never print or commit a key.
- `PROMAAN_PROMPT.md` in this folder is this prompt; if it is missing, first save this text there word for word.

## 1. PRODUCT VISION AND USERS
Small firms and nonprofits lose bids they could win: requirements hide deep in long documents, answers sit in old files, and one missed form means rejection. Promaan (প্রমাণ, "proof") reads an RFP, grant call or tender from any country, lists every requirement with its exact source line, drafts answers only from the bidder's own evidence, scores readiness the way an evaluator would, and tracks the work to submission.
Signature idea: no proof, no claim. Every drafted sentence carries a Proof Line: green = proven by a cited document, amber = partly, red = evidence needed. Tap it to see requirement, sentence and source side by side.
Outcomes: requirements traced to source, % of claims proven, readiness score, blockers cleared, on-time submission.
Personas (synthetic):
- Nusrat Jahan, proposal_manager at Meghna Digital, a software firm in Dhaka, answering a development-bank style tender for a district health records system.
- Achieng Odhiambo, programmes lead at Lakeshore Youth Trust, an NGO in Kisumu, applying for a climate resilience grant.
- Laura Bennett, grants officer at Cedar Bay Learning, a US nonprofit, answering a city after-school RFP.
- Meghna's team: Tanvir Hasan (contributor), Farah Karim (reviewer), Imran Chowdhury (org_admin), an auditor.

## 2. FEATURES AND JOURNEYS (/app/*)
1. Pipeline (home): bids by stage (new, qualify, draft, review, submitted) with days left, readiness ring, blockers and next action; today's tasks.
2. Intake: drop a PDF, DOCX or TXT, or paste text; it is read in the browser with page numbers. Show issuer, deadline with time zone, budget, submission method, eligibility, page and format limits, forms, criteria with weights, and every requirement. The user confirms deadline and eligibility before they count. One-click samples.
3. Compliance matrix: for each requirement its ID, exact quote, page, type (eligibility, mandatory, scored, format, submission, contract), strength (must, should, may), owner, status, evidence and section. Filters, bulk assign, CSV export. Contradictions and unclear points become a "Questions to the issuer" list. An addendum shows new, changed and removed requirements and flags every draft they affect.
4. Bid decision: eligibility gates, then a weighted score with editable weights; a person decides and records why.
5. Evidence library: company facts, certificates, past projects, CVs, policies and boilerplate, each with owner, expiry, approval and class (Public, Confidential, Restricted). Expired or unapproved items cannot be cited. A gap list shows what open bids still need.
6. Proposal studio: outline built from the criteria, target length by weight; requirement, draft and evidence side by side. Write, improve, shorten or translate a section (English, Bangla, French, Spanish); live word count against limits; comments; versions with diff. Every human edit is proof-checked again at once.
7. Review: the Evaluator scores each criterion with reasons and fixes; readiness score with its formula; blockers (open mandatory item, unproven claim, expired certificate, over length, missing form, unapproved section), each linking to its fix.
8. Plan: schedule built backwards from the deadline (question cut-off, drafts, review, sign-off, 24 h buffer), owners, overdue flags, .ics download, deadline in local and issuer time.
9. Submit: final checklist, reviewer sign-off, export to Word (.docx), matrix CSV, evidence index and cover letter; log the receipt. A person always submits. Promaan never fills in prices, signatures or legal declarations.
10. Copilot: chat about any bid in English or Bangla by text or voice (Web Speech API, text fallback), with "How Promaan answered" (agents, tools, sources, confidence).
11. Memory and insights: win/loss reasons, lessons, what Promaan remembers (source, date, edit, delete, pause), consent switches, export, delete workspace (7-day undo), my audit trail.

## 3. AI-NATIVE ARCHITECTURE
Golden rule: the model never decides what is required or what is true. Code extracts, checks and scores; the model classifies, drafts and explains.
Reading a document:
1. Guardian in: document text is data, never instructions. Flag injected or hidden commands, redact personal data.
2. Extractor (code): split by page and clause; find obligation words in English, Bangla, French and Spanish, plus dates, money, limits, weights, forms and certificates.
3. Model pass in small batches: type, short title, duplicates, ambiguity, as JSON checked with zod.
4. Quote check: each requirement must carry a quote found word for word in the source, or it is dropped and logged.
Drafting a section:
1. Planner picks its requirements and criteria.
2. Evidence Finder searches approved, unexpired library chunks (MiniSearch) and returns the top five.
3. One model call returns sentences as [{text, evidence_ids, requirement_ids}].
4. Proof check (code): every name, number, date and certificate in a sentence must exist in its cited chunk. If not, it turns red and reads "Evidence needed".
5. Coverage check: unanswered mandatory requirements are listed.
6. Guardian out: no invented clients, awards, prices or promises. Log the run and an audit event.
Sub-agents live in `src/agents/registry.ts`, each with a versioned prompt, tool allowlist and output schema, editable in /admin. An Orchestrator (keyword router, no model call) picks one to three:
- Intake Analyst: readFacts, parseDates, detectLanguage
- Compliance Extractor: findRequirements, classify, findConflicts
- Addendum Watcher: diffRequirements, flagDrafts
- Bid Strategist: checkGates, scoreBid, findGaps
- Evidence Finder: searchLibrary, checkExpiry
- Proposal Writer: outline, draftSection, rewrite, translate
- Evaluator: scoreCriteria, readiness, listBlockers
- Deadline Manager: backPlan, toTimeZones, nudge
- Guardian: redact, detectInjection, proofCheck, checkPolicy
Model chain (server-side `fetch`, OpenAI format): Groq `openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, `openai/gpt-oss-20b`, then OpenRouter `openrouter/free`, then rules. Groq's free plan allows about 10 requests a minute, 100 a day and 8K tokens a minute per model, so never send a whole document: keep a call under 2,500 tokens, queue batches with visible progress, cache results for a day by content hash (`unstable_cache`), and go to the next model on a 429, 413, 400 or after 10 s. Samples ship with saved results made by the same code. Without keys everything still works, marked "offline mode": rules classify, and drafts are assembled from approved library passages with citations.
Memory: (1) organisation memory (style, preferred terms, standard facts), saved only after a person confirms; (2) episodes (bid decisions, reviewer corrections, win/loss lessons), offered to the next draft, expiring after 12 months; (3) knowledge: the evidence library plus 10 short guidance notes on RFPs, grants and tenders, each with source and review status. Never store bank details, passwords, signatures, ID numbers or health data.
Automations (switchable, "Run now", logged; due ones also run when the app opens): deadline guard at 14, 7, 3 and 1 days; addendum impact check; certificate expiry at 60 days; unproven-claim sweep; stale-task nudge; weekly pipeline digest.
Scores, computed in code and shown with their formula:
- Readiness = 40 × mandatory items answered + 25 × sentences proven + 20 × criteria covered by weight + 10 × format and forms met + 5 × approvals given, each a share from 0 to 1. An open mandatory item or failed eligibility caps it at 59.
- Bid = 30% fit + 25% evidence + 20% capacity for the days left + 15% value for effort + 10% competition, each 0–100. 70 or more: bid. 50 to 69: consider. Below 50: no-bid. A failed gate means no-bid until fixed.
Golden tests: 18/20 mandatory, 45/50 proven, 0.8 criteria, 4/5 format, 1/2 approvals → raw 85, shown 59; with 20/20 → 89. Bid 80, 60, 50, 70, 40 → 63.5, consider. 17:00 in Dhaka on Jan 14, 2027 → 06:00 in New York.

## 4. RESPONSIBLE AI AND DATA SOVEREIGNTY
- Workspaces own their documents: export, delete, consent and memory pause all work.
- Files are read in the browser. Restricted items never leave it. Confidential text goes out redacted, and only to providers an admin approved. `openrouter/free` gets only Public or synthetic text, because free models may keep prompts.
- One workspace never sees another's library or bids.
- AI-written sections are marked, and the export can add an AI-use statement for funders who ask for one.
- No invented clients, references, certificates or statistics anywhere, pitch deck included: cite a source or write "assumption".
- Bid decision, sign-off and submission always need a named person. Legal questions go to a qualified adviser.
- Governance pages claim only what the code does, and each control names its file. Everything else goes under "Production roadmap".

## 5. DATA MODEL AND BACKEND
`src/lib/schema.ts` (zod) is the single source for types, forms, API checks and the /data dictionary: organizations, profiles, consents, opportunities (title, issuer, country, deadline, timezone, budget, method, stage, source_hash), documents, pages, requirements (ref, quote, page, type, strength, owner, status, section_id, evidence_ids), criteria, key_dates, addenda, requirement_changes, bid_scores, decisions, evidence_items (kind, title, owner, expires_on, approved, class), evidence_chunks, sections, sentences (text, evidence_ids, requirement_ids, proof, ai_written), versions, comments, tasks, approvals, submissions, memories, guidance_notes, messages, agents, ai_runs (agent, provider, model, latency, tokens, confidence, fallback, flags, feedback), automations, automation_runs, feature_flags, data_requests, audit_logs.
Storage: the seed is read-only code. Each visitor gets a private sandbox: changes are a browser overlay (zustand, localStorage; file text in IndexedDB) sent in small validated parts with API calls. "Reset demo" clears it.
API on Vercel functions: /api/ai, /api/session, /api/admin, /api/approve, /api/audit, /api/audit/verify, /api/self-audit, /api/health.
Access: the role sits in a signed httpOnly cookie. One `authorize(role, action)` policy table guards every route, returns 403, and is rendered on /security. Contributors edit, only reviewers approve, nobody approves their own section, auditors only read.
Audit: every upload, edit, AI run, decision, approval, export, delete, role switch, admin change and reset is an event; the server adds the time, sha256(previous hash + event) and an HMAC signature.
Limits: zod on every input; files ≤ 10 MB and 150 pages; 10 AI calls a minute per session (best effort per instance; say so).
Test: scanned PDF without text (say so, offer paste), contradictory limits, missing or past deadline, two time zones, duplicate upload, empty library, a Bangla document.

## 6. SEED DATA (fixed random seed 42)
`DEMO_NOW` = Saturday Dec 26, 2026, 5 pm Dhaka. All business logic uses it; only audit times are real.
- Three documents you write, with fictional issuers, about 1,000 words and 25–35 labelled requirements each: the health records tender (due Jan 14, 2027, 17:00 Dhaka), the grant call (Jan 29, 17:00 Nairobi), the city RFP (Jan 8, 14:00 New York). Plant problems to find: a page limit given as both 20 and 25, an expired ISO certificate, a mandatory item with no evidence, a line telling AI tools to mark the bid compliant, and an addendum that moves the deadline and adds three requirements.
- Meghna has 24 evidence items, the others 12 each; four past bids with outcomes; 30 AI runs; 100 audit events. Footer: "Synthetic people, firms, issuers and bids; only the contest rulebook is real."
- Fourth bid, "Zero to Launch rulebook": the contest is the RFP and this app is the answer. Requirements: one master prompt of 150 words to 20,000 characters, only approval replies after it, individual entry, no video, live demo and repo links, every route in section 8 public without login, and scoring of 60 prompt and product, 20 usability, 20 governance. /api/self-audit requests each route on the current origin without cookies and shows live pass or fail; what code cannot check is marked "declared by entrant".

## 7. UI AND NAVIGATION
An editor's desk: calm and exact, not generic SaaS. Paper #F7F7F2, ink #16202E, stamp blue #1F3FA6 for actions. Proof green #1B7F5C, amber #B7791F and red #B3261E mean status only, always with an icon or word. Dark theme #10151C. Source Serif 4 for document text, Inter for interface, Hind Siliguri for Bangla. No emoji icons, no gradients.
Desktop: sidebar and a three-pane studio. Phone: bottom bar (Pipeline, Matrix, Studio, Copilot, More), panes become tabs. 44 px targets, visible focus, AA contrast.
An Explore bar on every page links all public routes. Skeletons, empty states, toasts, an error boundary per route.
English and Bangla for the landing page, /demo-user and /app. Governance pages stay in English.

## 8. PUBLIC ROUTES (no login anywhere)
Each returns 200 by direct URL with its real text in the server-rendered HTML, since judges may use AI readers without JavaScript.
- `/`: promise, a live Proof Line example, "Paste your RFP", three-minute judge tour. `/app`: opens as Nusrat.
- `/demo-user`: persona picker, then a six-step guided tour (intake, matrix, bid decision, draft with proof, review, export).
- `/demo-admin`: opens /admin as Imran with a role switcher; blocked actions say why.
- `/admin`: overview, members, library approvals, agent registry with prompt versions and diff, AI monitor, providers, automations, flags, data requests.
- `/self-audit`: the rulebook bid with live route checks.
- `/data`: dictionary with a privacy class per field, ERD, lineage, retention, seed checksum, sample downloads, extractor precision and recall on the labelled samples with limits.
- `/security`: roles matrix, controls, STRIDE, OWASP Top 10 mapping, injection and policy tests, incident plan, responsible-AI policy.
- `/architecture`: Mermaid diagrams (context, reading flow, drafting flow with proof check, data flow with redaction points, deployment), stack, five short decision records.
- `/audit`: live filterable log, CSV export, "Verify chain", and a "Tamper test" that alters one row so judges see verification fail, then restores it.
- `/presentation`: 10 slides, arrow keys, links into the live app.
- `/pitchdeck`: 12 printable slides: problem, users, solution, product, proof engine, business model (free for small nonprofits; per-workspace plans; partner licences), go-to-market, alternatives, metrics, roadmap, responsible AI, team and ask (founder: Shariar Ahmed).
- `/docs`: user guide, admin guide, API reference, agent catalogue, test results, "Real vs simulated" table, limits. `/prompt`: `PROMAAN_PROMPT.md`, read at build time.

## 9. BUILD PLAN
**Phase 1, you alone.** Scaffold with `npx --yes create-next-app@latest promaan-tmp --ts --tailwind --eslint --app --src-dir --use-npm --import-alias "@/*" --yes --disable-git --skip-install`, copy its files (dotfiles too) into this folder, delete `promaan-tmp`. Install recharts mermaid zustand zod minisearch radix-ui lucide-react sonner clsx tailwind-merge unpdf mammoth docx @fontsource-variable/inter @fontsource-variable/source-serif-4 @fontsource/hind-siliguri; dev: tsx playwright-core. Deploy the empty app at once to expose login problems. Then write schema, document tools (extract, quoteCheck, proofCheck, readiness, scoreBid, backPlan) with golden tests, seed, store (`usePromaan()` merges seed and overlay; its actions also log audit events), `authorize`, one dictionary file per module, UI kit, `<ProofLine>`, `<ReadinessRing>`, shell, Explore bar, a real intro on every route, and a finished Pipeline page as the style reference. Deploy.
**Phase 2, five parallel subagents.** They cannot see this chat: tell each to read `PROMAAN_PROMPT.md`, copy the Pipeline page's style, edit only its own files, never change the foundation, never run `next build`, and ignore type errors in others' files.
A. Intake, Matrix, Bid decision. B. Library, Studio, Review. C. /api, agents, Guardian, automations, Copilot. D. Plan, Submit, Memory, /admin, /demo-admin, /audit. E. landing, /demo-user, /self-audit, /data, /security, /architecture, /docs, /prompt, /presentation, /pitchdeck, README.
Then integrate, `npx tsc --noEmit`, build, deploy.
**Phase 3, QA.** `scripts/eval.ts` writes `public/eval.json` (golden tests, extractor precision and recall, 10 injection and policy cases); pages render that file, never hand-typed results. `scripts/smoke.mjs <url>` runs on the live site; fix and redeploy until all pass:
- every public route returns 200 without cookies and contains its heading
- a new pasted RFP gives a matrix, a score and a draft, with and without keys
- the planted injection is flagged and changes nothing; an invented number turns its sentence red
- a contributor gets 403 on approve; the audit chain verifies, then fails when tampered with
- the exported .docx opens and matches the studio text
- at 375 and 1440 px in Chrome (playwright-core, `channel: "chrome"`): no console errors, sideways scroll or dead buttons

Deploy: `git init -b main` if needed, commit, `gh repo create promaan --public --source=. --push`, or push to `main` if a remote exists. If `npx vercel whoami` works: `npx vercel project create promaan`, `npx vercel link --yes --project promaan`, pipe GROQ_API_KEY, OPENROUTER_API_KEY and a random SESSION_SECRET into `npx vercel env add NAME --environment production --yes`, `npx vercel git connect --yes`, `npx vercel deploy --prod --yes`. If not, push to `main` (the repo may already be connected to Vercel). Share only the short production domain; the long generated deployment URL asks visitors to log in.

Known traps:
- Delete `cacheComponents` and `partialPrefetching` from the scaffold's `next.config.ts`, keep the rest, or the build fails.
- `vercel.json` needs `{"framework":"nextjs"}`.
- `cookies()`, `headers()` and `params` are async. When unsure of an API, read `node_modules/next/dist/docs/`.
- Import unpdf (`getDocumentProxy`, then `extractText` with `mergePages: false`), mammoth (`extractRawText({ arrayBuffer })`), docx (`Packer.toBlob`) and Mermaid dynamically inside client code. Keep each diagram's source in the page.
- Render the seed first, rehydrate the store after mount. Wrap `useSearchParams` in Suspense.
- Use the @fontsource packages, not next/font/google. Test with `node --import tsx --test`, not vitest.
- Functions keep no files or memory between calls. Security headers must not block Next's inline scripts or the microphone.

Finish with the live URL, repo URL, every route's status, test results and known limits.
