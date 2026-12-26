# Promaan

Promaan (প্রমাণ, "proof") answers RFPs, grants and tenders from the bidder's own evidence. **No proof, no claim:** every drafted sentence shows whether a cited document backs it.

- Live app: https://promaan.vercel.app
- Master prompt: [PROMAAN_PROMPT.md](PROMAAN_PROMPT.md), also at `/prompt`
- Choices and reasons: [DECISIONS.md](DECISIONS.md)

## What it does

1. **Read.** Drop a PDF, DOCX or TXT file, or paste text. Code finds every "must", "should" and "may" with its exact quote and page, in English, Bangla, French and Spanish.
2. **Decide.** Check the eligibility gates, weigh the score, and record who decided and why.
3. **Draft.** Sections are written from approved, unexpired evidence. Each name, number, date and certificate is checked against the cited passage.
4. **Finish.** Review readiness, clear blockers, plan back from the deadline, sign off, and export to Word.

All people, firms, issuers and bids in the demo are synthetic. Only the contest rulebook is real.

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
npm run seed         # rebuild the seed data (random seed 42)
npm run check        # types, tests and eval
npm run smoke -- https://promaan.vercel.app all
```

The app works without keys, in offline mode. To switch the models on, set these in `.env.local` or in Vercel:

| Name | Use |
| --- | --- |
| `GROQ_API_KEY` | First choice for sorting, drafting and copilot answers |
| `OPENROUTER_API_KEY` | Free models, for public or synthetic text only |
| `SESSION_SECRET` | Signs the role cookie and the audit rows. Required in production |

## Where things are

| Path | What |
| --- | --- |
| `src/lib/schema.ts` | Every table and field, with its privacy class |
| `src/lib/tools/` | Extractor, quote check, proof check, Guardian, scores and schedule |
| `src/lib/authorize.ts` | The one policy table for roles |
| `src/lib/auditChain.ts`, `src/lib/server/audit.ts` | Hash chain and signatures |
| `src/agents/registry.ts` | Agents, prompts, tools and the router |
| `src/app/api/` | The API on Vercel functions |
| `scripts/` | Seed, eval and live smoke test |

## Limits

- The sandbox lives in one browser. There is no server database and no real sign-in.
- The rate limit is kept per function instance, so it is best effort.
- Translation needs an AI provider. Offline drafts are assembled from library passages.
- Extractor scores come from samples the team wrote. Expect lower numbers on real documents.
