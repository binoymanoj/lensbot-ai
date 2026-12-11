# LensBot Server (`server/`)

- Structure: `src/app.ts`, `src/server.ts`, `src/config/`, `src/models/`, `src/modules/`, `src/middleware/`, `src/scripts/`, `src/__tests__/`.
- ESM TypeScript (`"type": "module"`): preserve `.js` extensions on relative imports if configured by `tsconfig.json`.
- Validate request payloads with `zod` schemas and maintain rate limiters, JWT/cookie auth, and Google OAuth (`google-auth-library`) checks.
- Verify changes with `pnpm typecheck`, `pnpm lint`, and `pnpm test` (`vitest run`).
