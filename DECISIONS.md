# Decisions

Choices made while building, with the reason. Newest last.

1. **Offline first.** No `.env.local` was in the folder, so no AI keys were set. The model chain is complete, but the live app runs on rules ("Offline mode") until `GROQ_API_KEY` or `OPENROUTER_API_KEY` is added in Vercel.
2. **The seed is generated.** `scripts/build-seed.ts` runs the same extractor, matcher and proof check that a visitor's upload uses, with random seed 42, and writes `src/lib/seed/seed.json` plus its checksum. A test rebuilds it and compares the checksum.
3. **The contest rulebook has its own workspace.** Workspaces never see each other's bids, so the rulebook bid sits in "Promaan (this app)" and is shown on `/self-audit`.
4. **A Bangla tender was added.** The prompt asks for a Bangla test document. It is also a live bid for Meghna Digital in the "Qualify" stage.
5. **Rare words count more.** The first evidence match linked "backup power units" to a backup *data* plan. Matching now weights words by how rare they are in the library, and a named certificate must match exactly.
6. **Process rules are not drafted.** Deadlines, page limits and forms are confirmed by a person. They stay in the matrix and never become a sentence in the draft.
7. **Amber text uses a darker shade.** #B7791F on paper is below AA contrast for small text, so icons and lines use it and words use #7C4F0E.
8. **The browser keeps the audit rows.** Functions keep no state, so the server signs each event and the visitor's browser stores it. The server can verify the chain but does not hold a copy.
9. **`'unsafe-inline'` stays in the script policy.** Next inlines its bootstrap script. A nonce would make every page dynamic; this is on the production roadmap.
10. **Expired ISO certificate means a failed gate.** The sample bid shows "no-bid until fixed" beside a person's recorded decision and reason, which is how the two are meant to differ.
11. **The server checks "synthetic" itself.** Free models may keep prompts, so the server allows them only for the seed bids and never takes the browser's word for it.
12. **A person who drafts becomes the author.** A reviewer who writes a section cannot approve it, and any change to an approved section sends it back to draft.
13. **Model scores have a ceiling.** The Evaluator cannot score a criterion above 50 while most of its sentences are unproven, or above 75 while a requirement is open.
14. **Copilot confidence stops at 90%.** It measures matching numbers and sources, not whether the answer fits the question. Legal questions stop at 40%.
