# Notes for AI coding assistants

Context: this is a hiring take-home. The human candidate owns every decision; see
"Working rules" in README.md — they must be able to defend every line.

## Commands

- `npm run backend` — scheduling sandbox (Hono, :8787)
- `npm run agent:dev` — LiveKit agent worker (needs keys in `.env.local`)
- `npm test` / `npm run typecheck` / `npm run format`

## Layout & rules

- `src/backend/`, `src/shared/types.ts` — provided sandbox + contract. **Read-only:
  do not modify.** Contract reference: `docs/API.md`.
- `src/agent/` — the candidate's code. Restructure freely.
- TypeScript strict, ESM (`.js` extensions on relative imports), Node ≥ 20.
- Never touch `.env*` files or write secrets into tracked files.
- Tests must pass offline: no live vendor calls in `npm test`.
