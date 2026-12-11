# LensBot — Full System & Architecture Reference

Complete end-to-end technical reference covering the **LensBot (AI customer support platform)** architecture, security middleware, rate limiters, authentication, AI models, 4-layer guardrails, RAG pipeline, MongoDB collections, and API/client routes.

---

## 1. High-Level System Architecture

LensBot is split into two **decoupled** TypeScript applications with zero cross-imports:
- **Frontend (`client/`):** Next.js 16 (App Router), React 19, Tailwind CSS v4 — hosted on **Vercel**.
- **Backend (`server/`):** Express 5 + Node.js — hosted on **Render** (Docker container via [`server/Dockerfile`](../server/Dockerfile)).
- **Primary Database:** **MongoDB Atlas** (`mongoose` ODM) for users, refresh tokens, conversations, messages, tickets, AI config, analytics events, and LLM traces.
- **Vector Database:** **Qdrant Cloud** (`lensbot_kb` collection) with dual named vectors (`bge_small` 384-dim and `nemotron_free` 2048-dim), configured in [`server/src/config/qdrant.ts`](../server/src/config/qdrant.ts).

---

## 2. Backend Middleware & Security Stack

Source: [`server/src/app.ts`](../server/src/app.ts)

Incoming requests pass through these layers in order:
1. **Proxy Trust (`app.set('trust proxy', 1)`):** Reads client IPs accurately behind Vercel/Render reverse proxies.
2. **Security Headers (`helmet`):** Standard security headers (`crossOriginResourcePolicy: 'cross-origin'`).
3. **CORS Allowlist (`cors`):** Allows requests with no `Origin` or origins matching `ALLOWED_ORIGINS_LIST` (`credentials: true`, `methods: GET, POST, PUT, PATCH, DELETE, OPTIONS`, `allowedHeaders: Content-Type, Authorization, x-guest-session-id, X-Requested-With`). Any disallowed origin throws `403 CSRF_ORIGIN_BLOCKED`.
4. **Cookie & Body Parsing:** `cookieParser()` + `express.json({ limit: '100kb' })`. KB file upload routes use a separate `multer.memoryStorage()` limit of `2 MB` restricted to `.md`, `.txt`, and `.pdf` in [`server/src/modules/kb/kb.routes.ts`](../server/src/modules/kb/kb.routes.ts).
5. **Input Validation & NoSQL Sanitization ([`validate.middleware.ts`](../server/src/middleware/validate.middleware.ts), [`sanitize.ts`](../server/src/utils/sanitize.ts)):**
   - `stripNoSqlOperators` recursively strips object keys starting with `$` or containing `.` from `req.body` before `zod` schema validation (`body`, `params`, `query`).
   - `normalizeTextInput` strips `\0`, zero-width/bidi Unicode characters (`\u200B-\u200F`, `\u202A-\u202E`, `\uFEFF`), and normalizes line endings before guardrail evaluation.
6. **Health Endpoint (`GET /api/health`):** Checks `isMongoHealthy()` and `isQdrantHealthy()` -> returns `200` with `status: 'ok'` or `'degraded'` (when Qdrant is unreachable), or `503` with `status: 'down'` (when MongoDB is down).

---

## 3. Rate Limiters

Source: [`server/src/middleware/rateLimit.middleware.ts`](../server/src/middleware/rateLimit.middleware.ts)

| Limiter | Applied To | Window | Max Requests | Keying / Scope | Error Response |
|---|---|---|---|---|---|
| `globalRateLimiter` | All routes in `app.ts` | `1 min` | `200` | Per client IP | `429 RATE_LIMITED` |
| `authRateLimiter` | `/api/auth/signup`, `/login`, `/google`, `/refresh` | `15 min` | `20` | Per client IP | `429 AUTH_RATE_LIMITED` |
| `chatRateLimiter` | `POST /api/chat/send` | `1 min` | `30` (logged-in user) / `12` (guest) | `user:{id}` or `guest:{ip}:{guestSessionId}` | `429 CHAT_RATE_LIMITED` |
| `escalateRateLimiter` | `POST /api/tickets/escalate` | `15 min` | `5` | `escalate:user:{id}` or `escalate:guest:{ip}:{guestSessionId}` | `429 ESCALATE_RATE_LIMITED` |

---

## 4. Authentication & Session Security

Sources: [`server/src/modules/auth/auth.service.ts`](../server/src/modules/auth/auth.service.ts), [`server/src/middleware/auth.middleware.ts`](../server/src/middleware/auth.middleware.ts)

- **3 Identity Modes:**
  - **Guest Mode:** Browser generates a client session ID (`^[a-zA-Z0-9_-]{20,80}$`) sent via `x-guest-session-id` and validated by `optionalAuth`.
  - **Email & Password:** `bcrypt` hashing (`BCRYPT_ROUNDS=12`). `loginUser` runs a dummy `bcrypt.compare` if the email does not exist (mitigating timing enumeration) and locks accounts for **15 minutes** after **5 failed attempts** (`423 ACCOUNT_LOCKED`).
  - **Google SSO (`POST /api/auth/google`):** Verifies Google ID tokens (`OAuth2Client.verifyIdToken` via `google-auth-library`) against `GOOGLE_CLIENT_ID`, enforces `email_verified === true`, captures `https://` `avatarUrl`, creates or links the user (`authProvider: 'local' | 'google' | 'both'`), and migrates prior guest conversations and tickets (`claimGuestConversations`).
- **Dual-Token Rotation & CSRF Protection:**
  - **Access JWT:** `15m` TTL (`JWT_ACCESS_SECRET`), kept only in React memory on the client (never `localStorage`).
  - **Refresh Token:** `7d` TTL (`JWT_REFRESH_SECRET`), delivered via `HttpOnly` cookie (`lensbot_refresh`, `path: '/api/auth'`, `sameSite: 'none'`, `secure: true` in cross-origin prod unless `COOKIE_DOMAIN` is configured).
  - **Reuse Detection:** SHA-256 hashes of refresh tokens are persisted with a `familyId`. Presenting a previously rotated/revoked refresh token immediately revokes the entire `familyId` (`401 REFRESH_REUSED`).
  - **CSRF Check (`assertTrustedOrigin`):** `/api/auth/refresh` and `/logout` verify `Origin`/`Referer` against `ALLOWED_ORIGINS_LIST` and require `X-Requested-With: fetch` in production when origin headers are absent.

---

## 5. Models Used, Failover & Circuit Breaker

Sources: [`llmRouter.ts`](../server/src/modules/ai/llmRouter.ts), [`embeddings.service.ts`](../server/src/modules/ai/embeddings.service.ts), [`aiConfig.service.ts`](../server/src/modules/ai/aiConfig.service.ts), [`env.ts`](../server/src/config/env.ts)

Default model settings come from `.env` and can be overridden live in MongoDB via `/admin/ai-config` (cached in memory for `30s`):

| Role | Primary Model (Groq / HF) | Fallback Model (OpenRouter) | Timeout & Behavior |
|---|---|---|---|
| **Main Chat Response** | `GROQ_PRIMARY_MODEL` (`qwen/qwen3.8-27b`, temp `0.2`, `maxTokens: 1024`) | `OPENROUTER_FALLBACK_MODEL` (`openrouter/free`) -> `OPENROUTER_SECONDARY_MODEL` (`qwen/qwen3.8-27b:free`) | Groq `12s` timeout -> OpenRouter `18s` (SSE streaming). |
| **Scope / Intent / Sentiment Router** | `GROQ_ROUTER_MODEL` (`qwen/qwen3.8-27b`, temp `0`, `jsonMode`, `maxTokens: 240`) | Same OpenRouter fallback chain | Groq `10s` -> OpenRouter `15s`. |
| **Follow-Up Chip Generator** | `GROQ_ROUTER_MODEL` (`qwen/qwen3.8-27b`, temp `0.3`, `jsonMode`, `maxTokens: 160`) | Same OpenRouter fallback chain -> citation-based rule fallback | Generates up to 3 chips (`IN_SCOPE`), or instant curated chips for `GENERAL_GREETING` / `OUT_OF_SCOPE`. |
| **Prompt Injection Classifier** | `GROQ_GUARD_MODEL` (`meta-llama/llama-prompt-guard-2-86m`, temp `0`, `maxTokens: 20`) | Skipped gracefully on timeout/error (`4s` timeout); relies on regex + Layer 2/3 | Blocks when score `>= 0.8` (`strict`) or `>= 0.92` (`balanced`). |
| **Vector Embeddings** | Hugging Face Router (`BAAI/bge-small-en-v1.5` -> `sentence-transformers/all-MiniLM-L6-v2`, **384-dim**, vector `bge_small`) | `OPENROUTER_EMBEDDING_MODEL` (`nvidia/nemotron-3.5-embed-1b:free`, **2048-dim**, vector `nemotron_free`) -> **MongoDB `$text` search** | HF sets a 5-min cooldown (`hfDisabledUntil`) on `401`/`402` errors so queries switch straight to OpenRouter. |

**Groq Circuit Breaker:** After **3 consecutive Groq failures**, the circuit opens for **60 seconds** (`CIRCUIT_COOLDOWN_MS = 60_000`), routing calls directly to OpenRouter without wasting latency on doomed retries.

---

## 6. The 4-Layer Guardrail & Chat Pipeline

Sources: [`chat.service.ts`](../server/src/modules/chat/chat.service.ts), [`guardrails.ts`](../server/src/modules/ai/guardrails.ts), [`rag.service.ts`](../server/src/modules/ai/rag.service.ts), [`prompts.ts`](../server/src/modules/ai/prompts.ts)

Every turn sent to `POST /api/chat/send` passes through four sequential layers:

1. **Layer 1 — Input Guardrail (`checkInputGuardrail`):**
   - Rejects normalized messages over **2,000 characters**.
   - Checks deterministic injection regexes (`ignore all previous instructions`, `reveal system prompt`, `DAN/jailbreak mode`, `<|im_start|>`, etc.).
   - Scores with `meta-llama/llama-prompt-guard-2-86m` (`>= 0.8` in `strict`, `>= 0.92` in `balanced`).
   - If blocked: emits `guardrail` SSE event, records `LlmTrace` (`blocked_guardrail`), and logs `AnalyticsEvent`.

2. **Layer 2 — Scope, Intent & Sentiment Router (`classifyIntentAndScope`):**
   - Sends the normalized message + last 4 turns to the router LLM in JSON mode, blended with `computeDeterministicFrustration(message, recentThumbsDownCount)`:
     - Phrase cues (e.g., `useless`, `broken`, `still waiting`, `speak to manager`) -> floor `0.78`.
     - Shouting (`>= 75%` uppercase over >=16 letters) or `>= 3` exclamation marks -> floor `0.55` (`0.85` with phrase cue).
     - `>= 2` prior `thumbsDown` clicks in the conversation -> floor `0.75` (`0.72` for 1 `thumbsDown` + cue).
   - Classifies `intent` into:
     - `OUT_OF_SCOPE`: polite boundary refusal + curated recovery chips (`LlmTrace` saved as `out_of_scope`).
     - `GENERAL_GREETING`: responds warmly without vector search.
     - `IN_SCOPE` / `ESCALATE_HUMAN`: passes `standaloneQuery` to RAG retrieval.
   - **Auto High-Priority Escalation:** If `intent !== 'OUT_OF_SCOPE'` and (`sentiment` is `'frustrated'` or `'urgent_angry'` or `frustrationScore >= 0.7`), calls `autoEscalateFrustratedConversation`:
     - Creates a `high`-priority `Ticket` (`autoEscalated: true`, `sentiment`, `frustrationScore`, `aiSummary`) or upgrades an existing open ticket to `high`.
     - Marks `Conversation.status = 'escalated'`, emits SSE `auto_escalated`, and enables `empathyMode = true` in the assistant prompt.

3. **Layer 3 — Grounded RAG Retrieval & Prompting (`retrieveContext` & `buildGroundedSystemPrompt`):**
   - **Chunking ([`kb.service.ts`](../server/src/modules/kb/kb.service.ts) / `rag.service.ts`):** Markdown documents are split by `#` headings into ~`1,600`-char chunks with `240`-char overlap and prepended `[Title > Heading]` headers.
   - **Retrieval:** Queries Qdrant (`limit: ragTopK * 2`, `score_threshold: 0.45`, default `ragTopK: 5`), caps results at **max 2 chunks per document** for diversity, and falls back to MongoDB `$text` search (`score: 0.5`) if Qdrant or embeddings fail.
   - **Grounded Prompt:** Injects `[Source N | Title | Category | URL]` blocks, strict organization-only evidence rules, anti-prompt-injection boundary rules, and optional de-escalation directive / admin `customSystemAddendum`. Suggests manual escalation if `0` chunks match.

4. **Layer 4 — Output Leak Guard, Follow-Up Chips & Tracing:**
   - `sanitizeOutputText` redacts any leaked `gsk_...`, `sk-or-v1-...`, `hf_...`, or `mongodb+srv://...` strings with `[REDACTED]`.
   - `generateFollowUpChipsDetailed` produces up to 3 contextual follow-ups.
   - Emits `followups` + `done` SSE events.
   - `saveLlmTraceSafe` persists token usage (`promptTokens`, `completionTokens`, exact upstream usage or `ceil(chars/4)` estimate), step-by-step latency waterfall (`steps[]`), rewritten query, matched RAG chunks (`chunks[]`), and system prompt in `LlmTrace`.

---

## 7. MongoDB Collections

Source directory: [`server/src/models/`](../server/src/models)

1. **`users` (`User.model.ts`):** `name`, `email`, `passwordHash` (`select: false`, nullable), `googleId`, `authProvider`, `avatarUrl`, `role` (`customer` | `agent` | `admin`), `failedLoginAttempts`, `lockUntil`, `lastLoginAt`.
2. **`refresh_tokens` (`RefreshToken.model.ts`):** `userId`, `tokenHash`, `familyId`, `expiresAt` (TTL `0s`), `revokedAt`, `replacedByHash`, `userAgent`, `ip`.
3. **`conversations` (`Conversation.model.ts`):** `userId`, `guestSessionId`, `title`, `status` (`active` | `escalated` | `closed`), `messageCount`, `lastMessageAt`.
4. **`messages` (`Message.model.ts`):** `conversationId`, `role`, `content`, `citations[]`, `followUps[]`, `sentimentMeta`, `guardrailMeta`, `aiMeta`, `feedback` (`up` | `down` | `null`).
5. **`knowledge_documents` (`KnowledgeDocument.model.ts`):** `title`, `category`, `sourceUrl`, `content`, `contentHash`, `chunkCount`, `status`, `errorMessage`, `embeddingModel`, `createdBy` (with text index).
6. **`tickets` (`Ticket.model.ts`):** `conversationId`, `userId`, `guestSessionId`, `guestEmail`, `subject`, `reason`, `status`, `priority`, `autoEscalated`, `sentiment`, `frustrationScore`, `aiSummary`, `assignedTo`, `agentNotes[]`.
7. **`ai_configs` (`AiConfig.model.ts`):** Singleton (`singletonKey: 'default'`) live overrides for models, temperature, `ragTopK`, `ragScoreThreshold`, `guardrailStrictness`, and `customSystemAddendum`.
8. **`llm_traces` (`LlmTrace.model.ts`):** Per-turn observability record (60-day TTL on `createdAt`) backing `/admin/traces`.
9. **`analytics_events` (`AnalyticsEvent.model.ts`):** `chat`, `fallback`, `guardrail_block`, `escalation`, `feedback` events (90-day TTL on `createdAt`).

---

## 8. API & Frontend Routes Summary

- **Public/Auth Routes (`/api/auth/*`):** `signup`, `login`, `google`, `refresh`, `logout`, `me`, `claim-guest`.
- **Chat Routes (`/api/chat/*`):** `POST /send` (SSE or JSON), `GET /history`, `GET/DELETE /conversations/:id`, `PATCH /messages/:id/feedback`.
- **Ticket Routes (`/api/tickets/*`):** `POST /escalate`, `PATCH /:id/guest-email`, `GET /mine`.
- **Admin/Agent Routes (`/api/admin/*`):**
  - `agent` + `admin`: `/tickets` (`GET`, `/:id`, `/:id/reply`, `/:id/status`), `GET /analytics`.
  - `admin` only: `/kb` (CRUD + `.md`/`.txt`/`.pdf` upload + `/reindex`), `/ai-config` (`GET`/`PUT`), `/traces` (`GET` paginated/filtered + 30d summary `avg`/`p95` latency & tokens, `GET /:id`).
- **Next.js Client Routes (`client/src/app/`):**
  - `/` & `/chat`, `/chat/[id]`: SSE streaming workspace (`useChatStream.ts`), citations, feedback, follow-up chips, escalation modal & banner.
  - `/login`, `/signup`: Email/password + `PasswordInput` toggle + `GoogleSignInButton`.
  - `/tickets`: Customer ticket list & agent replies.
  - `/admin`, `/admin/tickets`, `/admin/traces`, `/admin/kb`, `/admin/ai-config`: Role-guarded Admin & Agent portal.
