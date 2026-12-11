# LensBot Project Instructions

## Stack & Layout
- `client/`: Next.js 16 + React 19 + Tailwind CSS v4 (`pnpm`, port `3000`).
- `server/`: Express 5 + TypeScript + Mongoose + Qdrant + Groq/OpenAI + Zod + Vitest (`pnpm`, port `8000`, health at `/api/health`).
- `docker-compose.yml`: `mongo`, `qdrant`, `server`, `client`.

## Canonical Commands
- Package manager: **pnpm** only (never `npm` or `yarn`).
- `make typecheck` — TypeScript checks across `server/` and `client/`.
- `make lint` — ESLint across `server/` and `client/`.
- `make test` — `server` typecheck + Vitest (`pnpm test`) + `client` typecheck.
- `make build` — Production builds for both `server/` and `client/`.
- `make server-up` / `make client-up` / `make docker-up` — Local & Docker stacks.

## Guardrails & Multi-Agent Conventions
- Never print, log, or commit `.env`. Keep `.env.example` synced when adding variables.
- When debugging hosted/Render issues, check `/api/health`, `MONGODB_URI`, `QDRANT_URL`, CORS origins, and Google OAuth authorized origins/redirect URIs.
- For cross-layer features, keep `client/` and `server/` edits isolated (or run parallel swarm authors in separate layers) and invoke `reviewer` + `test-verifier` before committing.
