# Progress

- [x] Phase 1: scaffold, schema, document tools, seed, store, access policy, audit chain, UI kit, shell, Pipeline, first deploy
- [x] Phase 2: intake, matrix, decision, library, studio, review, API, agents, copilot, plan, submit, memory, admin, audit, public pages
- [x] Phase 3: eval, live smoke test (API, desktop, phone, journey, files, clicks), fixes, final deploy

On "Continue": read this file, then run `npm run check` and pick up the first open line.

## Left for later

- Add `GROQ_API_KEY` or `OPENROUTER_API_KEY` in Vercel, then run the smoke test again. Live model answers have not been tested yet.
- Prompts edited in `/admin` stay in the visitor's sandbox. The server uses `src/agents/registry.ts`.
- Some reasons made by code (proof check, gates, permissions) are in English in the Bangla view.
