# LensBot — AI Customer Support Platform

Multi-tenant AI customer support platform: each organization gets its own help desk at `/o/<slug>`, with a separate knowledge base, staff, tickets and analytics. The bundled demo answers questions about **Docker** using pages from the Docker docs. It is an unofficial demo, not affiliated with or endorsed by Docker, Inc.

Approved accounts create more help desks at `/new`. `make seed` also loads every folder in `server/seed/` (an `organization.json` plus markdown pages). See [docs/05-MULTI-TENANT.md](./docs/05-MULTI-TENANT.md).

- `client/` — **Next.js 16** (App Router, React 19, Tailwind CSS v4)
- `server/` — **Node.js + Express 5** (JWT rotation + `bcrypt`, 4-layer guardrails, RAG, SSE streaming)
- **Databases** — **MongoDB** (users, sessions, chats, tickets, KB metadata, config) + **Qdrant** (vector search)
- **AI Layer** — **Groq** (`qwen/qwen3.8-27b`, `meta-llama/llama-prompt-guard-2-86m`) with automatic **OpenRouter** fallback (`openrouter/free`, `nvidia/nemotron-3.5-embed-1b:free`) + optional Hugging Face Router (`BAAI/bge-small-en-v1.5`)

---

## Key Features

### AI Chat & Customer Experience
- **Real-Time Streaming Support Chat (SSE):** Token-by-token streaming responses, stop-generation control, cold-start server wake notice, and persistent conversation history for both guest visitors and signed-in users.
- **Grounded RAG with Source Citations:** Semantic vector retrieval via Qdrant Cloud (plus automatic MongoDB `$text` keyword search fallback when embeddings/vector search are unavailable) with clickable links to the source docs.
- **Smart Follow-Up Chips:** Context-aware follow-up suggestions generated after each answer (and topic-recovery pills after out-of-scope refusals) phrased naturally as user questions.
- **Emotion / Frustration Detection & Auto High-Priority Escalation:** Detects frustrated or urgent tone (combining LLM sentiment classification, deterministic frustration cues, and repeated `thumbsDown` signals), switches replies into an empathetic de-escalation tone, automatically creates or upgrades a **High Priority** support ticket, and displays a calm Priority Ticket banner with optional guest email capture.
- **Human Support Handoff & Ticket Tracking (`/o/<slug>/tickets`):** One-click *"Talk to a Human"* escalation modal and a customer ticket dashboard showing specialist replies directly inside the conversation thread.

### Guardrails, Safety & AI Reliability
- **4-Layer Guardrail Pipeline:**
  - **Layer 1 (Input Gate):** Message length cap, zero-width/bidi obfuscation stripping, regex heuristics, and Groq `llama-prompt-guard-2-86m` injection scoring.
  - **Layer 2 (Scope, Intent & Sentiment Router):** Classifies turns (`IN_SCOPE`, `GENERAL_GREETING`, `OUT_OF_SCOPE`, `ESCALATE_HUMAN`), rewrites multi-turn follow-ups for retrieval, and scores frustration.
  - **Layer 3 (Grounded RAG System Prompting):** Strict organization-only evidence boundaries with an insufficient-context guard.
  - **Layer 4 (Output Leak Guard):** Redacts accidental key/URI patterns (`gsk_`, `sk-or-v1-`, `hf_`, `mongodb+srv://`) before persistence and streaming.
- **Multi-Provider LLM Failover & Circuit Breaker:** Primary Groq inference (`qwen/qwen3.8-27b`) with automatic OpenRouter fallback (`openrouter/free`, `qwen/qwen3.8-27b:free`) and a 60-second in-memory circuit breaker on consecutive upstream failures.
- **Dual Embedding Strategy:** Primary Hugging Face Router (`BAAI/bge-small-en-v1.5`, 384-dim) with automatic OpenRouter fallback (`nvidia/nemotron-3.5-embed-1b:free`, 2048-dim) stored in dedicated Qdrant named vectors.

### Admin Portal (`/o/<slug>/admin`)
- **In-App LLM Tracing & RAG Inspector (`/o/<slug>/admin/traces`):** Built-in observability inside Admin (no external tracing SaaS required): 30-day token usage (`prompt` / `completion`), `avg` & `p95` latency, RAG retrieval speed, pipeline waterfall spans, Prompt-to-Response replay (with collapsible system prompt), and retrieved KB chunks + similarity scores.
- **Operations & AI Analytics (`/o/<slug>/admin`):** Live 30-day KPIs covering total conversations, AI turns, OpenRouter fallback rate, guardrail blocks, open & auto-escalated tickets, traced token usage, Qdrant KB sync coverage, and 👍/👎 user feedback.
- **Human Agent Ticket Inbox (`/o/<slug>/admin/tickets`):** Priority-sorted escalation queue (`high` -> `medium` -> `low`) with `High Priority` & `Auto-Escalated` badges, detected sentiment & AI summary, full conversation replay, direct specialist reply into customer chat, and resolution tracking.
- **Knowledge Base Manager (`/o/<slug>/admin/kb`):** Create, edit, upload (`.md`, `.txt`, `.pdf`), delete, and **"Re-index All"** documentation with heading-aware chunking and SHA-256 deduplication synced to Qdrant.
- **Live AI & Guardrails Configuration (`/o/<slug>/admin/ai-config`):** Update Groq/OpenRouter models, temperature, `RAG_TOP_K`, similarity thresholds, guardrail strictness (`strict` / `balanced`), and custom system instructions in MongoDB without redeploying.

### Authentication, Security & Architecture
- **Google SSO + Password Auth & Guest History Sync:** Google Identity Services Sign-In (`POST /api/auth/google`) displaying Google profile pictures in the top navigation bar, email/password auth with `bcrypt` and password visibility toggle, seamless guest-to-account conversation migration, rotating `HttpOnly` refresh cookies with reuse detection, account lockout after failed attempts, per-route rate limiting, and NoSQL operator sanitization.
- **Decoupled Cloud-Ready Architecture:** Zero shared code imports between `client/` (Next.js 16 on Vercel) and `server/` (Express 5 on Render), unified `.env` workflow, Docker Compose & `Makefile` automation, and `/api/health` readiness monitoring.

---

## Screenshots

The demo organization is an unofficial Docker help desk built on a sample of [docker/docs](https://github.com/docker/docs).

### Customer Support Chat

#### Welcome screen
Each organization has its own help desk. Guests can ask right away, using the starter questions or their own.

![Welcome screen](./docs/screenshots/01-chat-welcome.png)

#### Cited answers and follow-ups
Answers cite the knowledge base pages they came from and suggest follow-up questions.

![Cited answers and follow-ups](./docs/screenshots/02-chat-citations.png)

#### Automatic escalation
An urgent or frustrated message creates a high-priority ticket and shows a banner with an optional guest email field.

![Automatic escalation](./docs/screenshots/03-chat-escalation.png)

### Admin Portal

#### Help desk directory
The home page lists every organization.

![Help desk directory](./docs/screenshots/04-help-desks.png)

#### Analytics
Conversations, AI turns, guardrail blocks, tickets, token usage and knowledge base coverage.

![Analytics](./docs/screenshots/05-admin-analytics.png)

#### Ticket inbox
The escalation queue with the conversation transcript and a reply box.

![Ticket inbox](./docs/screenshots/06-admin-tickets.png)

#### LLM traces
Each turn broken into pipeline steps with timings, models and token counts.

![LLM traces](./docs/screenshots/07-admin-traces.png)

#### Knowledge base
Add, upload, edit and re-index documents.

![Knowledge base](./docs/screenshots/08-admin-kb.png)

#### AI and guardrails
Models, temperature, retrieval settings and guardrail strictness.

![AI and guardrails](./docs/screenshots/09-admin-ai-config.png)

#### Staff
Give an existing account the admin or agent role.

![Staff](./docs/screenshots/10-admin-staff.png)

---

## Repository Layout

```text
lensbot/
├── .env.example         # Root env template (copy to .env)
├── Makefile             # Unified local, Docker, seed & check commands
├── docker-compose.yml   # Full stack: client (:3000), server (:8000), mongo (:27017), qdrant (:6333)
├── client/              # Standalone Next.js 16 frontend (deploy Root Directory = client)
├── server/              # Standalone Express 5 backend (deploy Root Directory = server)
└── docs/                # System architecture specs (00-ARCHITECTURE .. 03-AI)
```

> `client/` and `server/` share **zero code imports** so each builds and deploys independently. Locally, both read the **single root `.env`** automatically.

---

## Prerequisites

- **Node.js** `>= 22` (tested on `v26.13.0`)
- **pnpm** `>= 10` (tested on `v12.21.0`)
- **Docker** & **Docker Compose**
- **GNU Make**

---

## 1. Environment Setup (Single Root `.env`)

Create `.env` in the repository root:

```bash
make env
```

Set your secrets and API keys in `.env`:

| Variable | Local / Docker Default | Notes |
|---|---|---|
| `PORT` | `8000` | Backend HTTP port (`NEXT_PUBLIC_API_URL=http://localhost:8000/api`) |
| `MONGODB_URI` | `mongodb://localhost:27017/lensbot` | Auto-rewrites `localhost` -> `mongo` in Docker; paste Atlas `mongodb+srv://` URI for cloud |
| `QDRANT_URL` | `http://localhost:6333` | Auto-rewrites `localhost` -> `qdrant` in Docker; paste Qdrant Cloud URL for cloud |
| `QDRANT_API_KEY` | *(empty locally)* | Required for Qdrant Cloud |
| `JWT_ACCESS_SECRET` | *(generate 64-char hex)* | `openssl rand -hex 32` |
| `JWT_REFRESH_SECRET` | *(generate 64-char hex)* | `openssl rand -hex 32` |
| `GROQ_API_KEY` | *(required)* | Primary LLM & prompt guard ([console.groq.com](https://console.groq.com)) |
| `OPENROUTER_API_KEY` | *(required)* | Fallback LLM + free embeddings ([openrouter.ai](https://openrouter.ai)) |
| `HF_API_TOKEN` | *(optional)* | Primary 384-dim embeddings; falls back to OpenRouter 2048-dim if unset/402 |

---

## 2. Running Locally

### Option A — Full Stack in Docker (Single Command)

Starts `mongo`, `qdrant`, `server` (`:8000`), and `client` (`:3000`):

```bash
make docker-up
```

In a second terminal, seed the Admin user and the Docker Knowledge Base:

```bash
make docker-seed
```

### Option B — Local Hot-Reload Development

1. Install dependencies in both apps:
   ```bash
   make install
   ```
2. Start backend (auto-starts local `mongo` & `qdrant` containers if using `localhost` URIs, then runs `tsx watch`):
   ```bash
   make server-up
   ```
3. Start frontend in a second terminal (`next dev`):
   ```bash
   make client-up
   ```
4. Seed Admin + Docker KB (once):
   ```bash
   make seed
   ```

### Local Endpoints & Seeded Admin

- **Frontend UI:** `http://localhost:3000`
- **Admin Portal:** `http://localhost:3000/o/docker/admin` *(default seed: in `.env`)*
- **API Health:** `http://localhost:8000/api/health`
- **Qdrant Dashboard:** `http://localhost:6333/dashboard` *(when using local Docker Qdrant)*

---

## 3. Makefile Reference

Run `make` or `make help` for the interactive command screen:

| Command | Action |
|---|---|
| `make env` | Create `.env` from `.env.example` if missing |
| `make install` | Run `pnpm install` in `server/` and `client/` |
| `make server-up` | Start local DB containers (if localhost) + run Express dev server on `:8000` |
| `make client-up` | Run Next.js 16 dev server on `:3000` |
| `make docker-up` | Build & run full stack in Docker (attached) |
| `make docker-up-d` | Build & run full stack in Docker (detached) |
| `make docker-down` / `docker-logs` / `docker-clean` | Manage containers, logs, or wipe local volumes |
| `make seed` / `make docker-seed` | Seed Admin user & the Docker KB docs into MongoDB + Qdrant |
| `make test-integration` | Tenant isolation tests against local Mongo + Qdrant containers |
| `make test` | Run server Vitest suite + TypeScript checks across both apps |
| `make lint` | Run ESLint across `server/` and `client/` |
| `make audit` | Run `pnpm audit` across `server/` and `client/` |
| `make build` | Build production bundles (`server/dist` & `client/.next`) |

---

## 4. API Surface (`server/`)

| Group | Endpoints |
|---|---|
| **Auth** | `POST /api/auth/signup`, `login`, `google`, `refresh`, `logout`, `claim-guest`; `GET /api/auth/me` |
| **Organizations** | `GET/POST /api/orgs`; `GET /api/o/:slug`, `GET /api/o/:slug/me` |
| **Chat** | under `/api/o/:slug/chat`: `POST send` (SSE or JSON), `GET history`, `GET/DELETE conversations/:id`, `PATCH messages/:id/feedback` |
| **Tickets** | under `/api/o/:slug/tickets`: `POST escalate`, `PATCH :id/guest-email`, `GET mine` |
| **Admin / Agent** | under `/api/o/:slug/admin`: `kb` (and `kb/reindex`), `tickets` (and `:id`, `:id/reply`, `:id/status`), `ai-config`, `analytics`, `traces`, `members`, `settings` |
| **Health** | `GET /api/health` (MongoDB + Qdrant connectivity & uptime) |

---

## Architecture Docs

- [00-ARCHITECTURE.md](./docs/00-ARCHITECTURE.md) — System blueprint, `.env`, `Makefile`/Docker & hosting matrix
- [01-CLIENT.md](./docs/01-CLIENT.md) — Next.js 16 frontend, routes, SSE client & Vercel setup
- [02-SERVER.md](./docs/02-SERVER.md) — Express 5 API, JWT+`bcrypt` security, rate limiters & MongoDB schemas
- [03-AI.md](./docs/03-AI.md) — RAG, Qdrant named vectors, Groq + OpenRouter fallback & 4-layer guardrails
- [04-FULL-SYSTEM-REFERENCE.md](./docs/04-FULL-SYSTEM-REFERENCE.md) — Full technical walkthrough (rate limiters, guardrails, models, schemas & routes)
