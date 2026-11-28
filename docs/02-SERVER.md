# 02 — Server Architecture (`server/` — Node.js + Express + TypeScript)

> **Runtime:** Node.js (24 LTS / 26), Express (`5.3.x`), TypeScript, `pnpm`  
> **Databases:** MongoDB (`mongoose@9.13.x`) + Qdrant (`@qdrant/js-client-rest@1.20.x`)  
> **Security:** JWT (`jsonwebtoken@9.x` Dual Access/Refresh with Rotation & Revocation) + `bcrypt@6.0.x` + `helmet@8.3.x` + `cors@2.8.x` + `express-rate-limit@8.7.x` + `zod@4.6.x`  
> **AI SDKs:** `groq-sdk@1.6.x` + `openai@7.65.x` (OpenRouter-compatible)  
> **Hosting:** Provider-agnostic Docker / Node service (Render Free / Koyeb Free / Google Cloud Run) with `Root Directory = server` and `pnpm`

---

## 1. Folder Structure (`server/`)

```text
server/
├── Dockerfile                  # Multi-stage production build (Node 22 Alpine, non-root user)
├── package.json
├── tsconfig.json
└── src/
    ├── server.ts               # HTTP bootstrap, graceful shutdown, DB connections
    ├── app.ts                  # Express app, security middleware, routes, error handler
    ├── config/
    │   ├── env.ts              # Loads ../.env (local) or .env / process.env + Zod validation
    │   ├── mongo.ts            # Mongoose connection + retry logic
    │   └── qdrant.ts           # Qdrant client + collection bootstrap (named vectors)
    ├── middleware/
    │   ├── auth.middleware.ts  # requireAuth, optionalAuth (guest+user), requireRole
    │   ├── rateLimit.middleware.ts # Tiered limiters (auth, chat, guest, admin)
    │   ├── validate.middleware.ts  # Zod body/query/params validator
    │   └── error.middleware.ts     # AppError & normalized JSON error responses
    ├── models/
    │   ├── User.model.ts
    │   ├── RefreshToken.model.ts
    │   ├── Conversation.model.ts
    │   ├── Message.model.ts
    │   ├── KnowledgeDocument.model.ts
    │   ├── Ticket.model.ts
    │   ├── AiConfig.model.ts
    │   └── AnalyticsEvent.model.ts
    ├── modules/
    │   ├── auth/               # auth.routes.ts, auth.controller.ts, auth.service.ts, auth.schema.ts
    │   ├── chat/               # chat.routes.ts, chat.controller.ts, chat.service.ts, chat.schema.ts
    │   ├── tickets/            # tickets.routes.ts, tickets.controller.ts, tickets.service.ts
    │   ├── kb/                 # kb.routes.ts, kb.controller.ts, kb.service.ts (chunk + embed + Qdrant)
    │   ├── admin/              # admin.routes.ts, admin.controller.ts (ai-config + analytics)
    │   └── ai/                 # See 03-AI.md for full AI/RAG/Guardrail modules
    ├── scripts/
    │   └── seed.ts             # Seeds initial Admin + curated ViralLens KB into Mongo & Qdrant
    └── utils/
        ├── logger.ts           # Pino structured logger (redacts secrets/tokens)
        ├── crypto.ts           # SHA-256 token hashing, content hashing
        └── sanitize.ts         # NoSQL operator stripping & input normalization
```

---

## 2. Environment Loading (`src/config/env.ts`)

To support **one single `.env` at the repo root** locally while keeping `server/` independently deployable:
1. If `fs.existsSync(path.resolve(process.cwd(), '../.env'))`, load it via `dotenv`.
2. Else if `fs.existsSync(path.resolve(process.cwd(), '.env'))`, load it via `dotenv`.
3. Validate `process.env` with a strict **Zod schema**. Any missing critical secret (`MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `GROQ_API_KEY`, etc.) fails fast on boot with a readable diagnostic error.

---

## 3. High-Security Auth & Hardening Design

### 3.1 Password Security (`bcrypt`)
- Passwords hashed using `bcrypt` with `BCRYPT_ROUNDS=12`.
- Password policy enforced via Zod: minimum 8 chars (max 72 chars due to bcrypt truncation limit), at least 1 uppercase, 1 lowercase, 1 digit, and 1 special character.
- `passwordHash` has `select: false` in Mongoose so it is never accidentally serialized.

### 3.2 Dual-Token JWT + Refresh Token Rotation
- **Access Token**:
  - Signed with `JWT_ACCESS_SECRET`, TTL `15m`.
  - Payload: `{ sub: userId, role, type: 'access' }`.
  - Returned in JSON response and verified via `Authorization: Bearer <token>`.
- **Refresh Token**:
  - Signed with `JWT_REFRESH_SECRET`, TTL `7d`.
  - Payload: `{ sub: userId, jti, familyId, type: 'refresh' }`.
  - Delivered via `HttpOnly` cookie (`lensbot_refresh`):
    - Development (`http://localhost`): `httpOnly: true, secure: false, sameSite: 'lax', path: '/api/auth'`
    - Production (`https://`): `httpOnly: true, secure: true, sameSite: 'none', path: '/api/auth'` *(Note: if both apps share a custom root domain like `support.virallens.com` & `api.virallens.com`, setting `COOKIE_DOMAIN=.virallens.com` allows `sameSite: 'lax'` first-party cookies, avoiding third-party cookie blocking in Safari/ITP).*
  - **Token Rotation & Reuse Detection**:
    - Every refresh token's SHA-256 hash is persisted in MongoDB `RefreshToken` with `familyId` and `expiresAt` (TTL index auto-cleans expired records).
    - Calling `POST /api/auth/refresh` revokes the used token, issues a new pair in the same `familyId`, and links `replacedByHash`.
    - If an already-revoked refresh token is presented (replay attack), **all tokens in that `familyId` are immediately revoked** and the user must re-authenticate.

### 3.3 Brute-Force, Injection & API Hardening
- **Account Lockout**: 5 consecutive failed logins increment `failedLoginAttempts` and lock the account (`lockUntil`) for 15 minutes (`423 Locked`).
- **Rate Limiting (`express-rate-limit`)**:
  - `/api/auth/*`: 15 requests / 15 min per IP.
  - `/api/chat/send` (Authenticated): 30 requests / min per user.
  - `/api/chat/send` (Guest): 12 requests / min per IP + `x-guest-session-id`.
  - Global baseline: 200 requests / min per IP.
- **HTTP & Payload Security**:
  - `helmet()` security headers enabled.
  - Strict `cors()` allowlist checked against `ALLOWED_ORIGINS` (`credentials: true`).
  - Request body size capped (`express.json({ limit: '100kb' })`; KB file upload route capped separately at `2mb`).
  - Strip MongoDB `$` and `.` keys on untrusted inputs (`sanitize.ts` via `validateRequest`) + strict Zod schemas.

---

## 4. MongoDB Data Models (`Mongoose`)

| Collection | Key Fields | Indexes |
|---|---|---|
| **`users`** | `name`, `email`, `passwordHash` (`select: false`, nullable for Google SSO), `googleId`, `authProvider` (`local` \| `google` \| `both`), `avatarUrl`, `role` (`customer` \| `agent` \| `admin`), `failedLoginAttempts`, `lockUntil`, `lastLoginAt` | `email` (unique), `googleId` (unique, sparse) |
| **`refresh_tokens`** | `userId`, `tokenHash`, `familyId`, `expiresAt`, `revokedAt`, `replacedByHash`, `userAgent`, `ip` | `tokenHash` (unique), `familyId`, `expiresAt` (TTL `expireAfterSeconds: 0`) |
| **`conversations`** | `userId` (nullable), `guestSessionId` (nullable), `title`, `status` (`active` \| `escalated` \| `closed`), `messageCount`, `lastMessageAt` | `{ userId: 1, lastMessageAt: -1 }`, `{ guestSessionId: 1, lastMessageAt: -1 }` |
| **`messages`** | `conversationId`, `role` (`user` \| `assistant` \| `agent`), `content`, `citations[]`, `followUps[]`, `sentimentMeta` (`label`, `frustrationScore`), `guardrailMeta` (`blocked`, `layer`, `category`), `aiMeta` (`provider`, `model`, `fallbackUsed`, `latencyMs`, `promptTokens`, `completionTokens`), `feedback` (`up` \| `down` \| `null`) | `{ conversationId: 1, createdAt: 1 }` |
| **`knowledge_documents`** | `title`, `category`, `sourceUrl`, `content`, `contentHash`, `chunkCount`, `status` (`pending` \| `indexed` \| `failed`), `errorMessage`, `embeddingModel`, `createdBy` | `contentHash`, `category`, text index on `title` + `content` (fallback keyword search) |
| **`tickets`** | `conversationId`, `userId` (nullable), `guestEmail` (nullable), `subject`, `reason`, `status` (`open` \| `in_progress` \| `resolved`), `priority` (`low` \| `medium` \| `high`), `autoEscalated`, `sentiment`, `frustrationScore`, `aiSummary`, `assignedTo`, `agentNotes[]` | `{ status: 1, createdAt: -1 }`, `{ priority: 1, createdAt: -1 }`, `{ userId: 1 }` |
| **`ai_configs`** | `singletonKey` (`default`), `primaryProvider`, `primaryModel`, `routerModel`, `guardModel`, `fallbackModel`, `temperature`, `ragTopK`, `ragScoreThreshold`, `guardrailStrictness`, `customSystemAddendum`, `updatedBy` | `singletonKey` (unique) |
| **`llm_traces`** | `conversationId`, `userMessage`, `assistantResponse`, `status` (`completed` \| `blocked_guardrail` \| `out_of_scope` \| `error`), `totalLatencyMs`, `tokenUsage`, `routing` (`intent`, `sentiment`, `frustrationScore`, `autoEscalated`), `rag` (`mode`, `queryUsed`, `chunks[]`), `generation` (`model`, `systemPrompt`, `followUps[]`), `steps[]` | `{ createdAt: -1 }`, `{ conversationId: 1 }`, `{ status: 1 }`, `createdAt` (60-day TTL) |
| **`analytics_events`** | `eventType` (`chat` \| `fallback` \| `guardrail_block` \| `escalation` \| `feedback`), `metadata`, `createdAt` | `{ eventType: 1, createdAt: -1 }`, `createdAt` (90-day TTL) |

---

## 5. REST & SSE API Specification

### 5.1 Auth Routes (`/api/auth`)
- `POST /api/auth/signup` — Create `customer` account, return `accessToken` + `user` + set refresh cookie.
- `POST /api/auth/login` — Verify `bcrypt` hash, enforce lockout policy, issue `accessToken` + refresh cookie.
- `POST /api/auth/google` — Verify Google ID token (`google-auth-library`), require `email_verified`, link or create user, claim guest history, issue `accessToken` + refresh cookie.
- `POST /api/auth/refresh` — Rotate refresh cookie and issue new `accessToken`.
- `POST /api/auth/logout` — Revoke current refresh token family and clear cookie.
- `GET /api/auth/me` — *(Protected)* Return authenticated user profile.
- `POST /api/auth/claim-guest` — *(Protected)* Transfers conversations matching `guestSessionId` to `req.user.id`.

### 5.2 Chat Routes (`/api/chat`)
- `POST /api/chat/send` — *(Optional Auth: User JWT or `x-guest-session-id`)*
  - Body: `{ conversationId?: string, message: string, stream?: boolean }`
  - Runs 4-Layer Guardrails + RAG + Groq/OpenRouter streaming.
  - Supports `stream: true` (`text/event-stream` SSE) and `stream: false` (JSON response for simple API clients/testing).
- `GET /api/chat/history` — *(Optional Auth)* Lists conversations for authenticated user or `x-guest-session-id` (query: `page`, `limit`).
- `GET /api/chat/conversations/:id` — *(Optional Auth, ownership checked)* Returns conversation metadata + ordered messages.
- `DELETE /api/chat/conversations/:id` — *(Optional Auth, ownership checked)* Deletes conversation and its messages.
- `PATCH /api/chat/messages/:id/feedback` — *(Optional Auth, ownership checked)* Sets `feedback: 'up' | 'down'`.

### 5.3 Escalation & Ticket Routes (`/api/tickets`)
- `POST /api/tickets/escalate` — *(Optional Auth, rate-limited)* Escalates a conversation to human support (`conversationId`, `subject`, `reason`, optional `guestEmail`). Marks conversation `status: 'escalated'`.
- `PATCH /api/tickets/:id/guest-email` — *(Optional Auth, guest session verified)* Attaches a guest's contact email to an auto-escalated ticket.
- `GET /api/tickets/mine` — *(Protected)* Returns tickets belonging to the logged-in customer.

### 5.4 Admin & Agent Routes (`/api/admin`)
- **Knowledge Base (`admin` only)**:
  - `GET /api/admin/kb` — List KB documents with Qdrant indexing metadata.
  - `POST /api/admin/kb` — Create KB doc (JSON or multipart `.md`/`.txt`/`.pdf` upload) -> chunk, embed, upsert to Qdrant.
  - `PUT /api/admin/kb/:id` — Update KB doc and re-index vectors if `contentHash` changed.
  - `DELETE /api/admin/kb/:id` — Delete from MongoDB and delete points by `docId` filter in Qdrant.
  - `POST /api/admin/kb/reindex` — Re-sync all KB docs to Qdrant.
- **Ticket Inbox (`agent` or `admin`)**:
  - `GET /api/admin/tickets` — List/filter tickets (`open`, `in_progress`, `resolved`).
  - `POST /api/admin/tickets/:id/reply` — Posts an `agent` message directly into the customer's `Conversation` and updates ticket status.
  - `PATCH /api/admin/tickets/:id/status` — Transition ticket status / assign agent.
- **AI Config, Tracing & Analytics (`admin` only)**:
  - `GET /api/admin/ai-config` / `PUT /api/admin/ai-config`
  - `GET /api/admin/analytics` — Aggregated counts, escalation/sentiment totals, and 30d token/latency stats.
  - `GET /api/admin/traces` — Paginated, filterable LLM trace explorer with 30d token & latency (`avg` / `p95`) summary.
  - `GET /api/admin/traces/:id` — Full prompt-to-response trace replay, waterfall spans, system prompt, and retrieved RAG chunks.

### 5.5 Health Endpoint
- `GET /api/health` — Returns `{ status: 'ok' | 'degraded', mongo: 'up' | 'down', qdrant: 'up' | 'down', uptimeSec }`. Used by Docker healthchecks and optional free-tier keep-alive pings.

---

## 6. Deployment & Docker Notes (`server/`)

- **Dockerfile**: Multi-stage build (`builder` compiles TypeScript -> `dist/`, `runner` copies `dist/` + production `node_modules` only, runs as non-root `node` user on `PORT`).
- **Free-Tier RAM Budget (512 MB)**:
  - Because embeddings are offloaded to **Hugging Face Router / OpenRouter APIs** (no heavy local ONNX/Python runtime inside the Node container), resting Node.js RSS stays around **~70–110 MB**, comfortably fitting within **Render Free (512 MB)** and **Koyeb Free (512 MB)**.
