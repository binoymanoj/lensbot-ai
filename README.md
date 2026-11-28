# LensBot — ViralLens AI Customer Support

Domain-scoped AI customer support platform for **[ViralLens](https://virallens.com/)**:

- `client/` — **Next.js 16** (App Router, React 19, Tailwind CSS v4)
- `server/` — **Node.js + Express 5** (JWT rotation + `bcrypt`, 4-layer guardrails, RAG, SSE streaming)
- **Databases** — **MongoDB** (users, sessions, chats, tickets, KB metadata, config) + **Qdrant** (vector search)
- **AI Layer** — **Groq** (`qwen/qwen3.8-27b`, `meta-llama/llama-prompt-guard-2-86m`) with automatic **OpenRouter** fallback (`openrouter/free`, `nvidia/nemotron-3.5-embed-1b:free`) + optional Hugging Face Router (`BAAI/bge-small-en-v1.5`)

---

## Screenshots & Visual Walkthrough

### Customer Support Chat

#### Welcome Screen & ViralLens Prompt Starters
Clean support chat workspace with guest mode, collapsible/resizable history sidebar, prompt starters, and 6 persisted light/dark themes.

![ViralLens Customer Support Welcome](./docs/screenshots/01-chatbot-welcome.png)

#### RAG Citations & Smart Follow-Up Chips
Grounded answers cite verified ViralLens knowledge base sources and render contextual follow-up chips (`event: followups`) phrased around ViralLens capabilities.

![RAG Citations and Smart Follow-Up Chips](./docs/screenshots/02-chatbot-followups.png)

#### Sentiment Detection & Auto High-Priority Escalation
Frustrated or urgent messages automatically create a **High Priority** human support ticket, switch the assistant into an empathetic de-escalation tone, and show an inline priority ticket banner (with optional guest email capture).

![Auto High-Priority Ticket Escalation](./docs/screenshots/03-chatbot-priority-escalation.png)

#### Light & Dark Theme Switcher
Switch seamlessly between dark themes (*Midnight Indigo*, *Ocean Graphite*, *Obsidian Mono*) and light themes (*Crisp Daylight*, *Sage Paper*, *Warm Sand*).

![Theme Switcher and Crisp Daylight Mode](./docs/screenshots/04-chatbot-themes.png)

---

### Admin & Human Agent Portal (`/admin`)

#### Operations & AI Analytics
Real-time operational metrics covering 30-day turns, Groq vs. OpenRouter fallback rates, guardrail blocks, auto-escalations, token usage, average latency, Qdrant KB coverage, and feedback ratings.

![Operations and AI Analytics Dashboard](./docs/screenshots/05-admin-analytics.png)

#### Human Agent Ticket Inbox
Priority-sorted escalation queue showing **High Priority** and **Auto-Escalated** badges with detected sentiment, AI summary, full conversation replay, and direct specialist reply into the customer thread.

![Human Agent Ticket Inbox](./docs/screenshots/06-admin-tickets.png)

#### In-App LLM Tracing & RAG Inspector
Built-in observability inside `/admin/traces`: 30-day token usage (`prompt` / `completion`), `avg` & `p95` latency, pipeline span waterfall, Prompt-to-Response replay (with system prompt inspection), and Qdrant/MongoDB RAG chunk scores.

![LLM Tracing and RAG Inspector](./docs/screenshots/07-admin-traces.png)

#### Knowledge Base Manager (`MongoDB + Qdrant`)
Create, edit, upload (`.md`, `.txt`, `.pdf`), delete, and re-index ViralLens documentation chunks synced to Qdrant vector search.

![Knowledge Base Manager](./docs/screenshots/08-admin-kb.png)

#### Live AI Models & Guardrail Configuration
Tune Groq/OpenRouter models, temperature, `RAG_TOP_K`, similarity thresholds, guardrail strictness, and custom system addendums live in MongoDB without redeploying.

![AI Models and Guardrail Configuration](./docs/screenshots/09-admin-ai-config.png)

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

In a second terminal, seed the Admin user and ViralLens Knowledge Base (12 docs across all `virallens.com` subdomains):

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
4. Seed Admin + ViralLens KB (once):
   ```bash
   make seed
   ```

### Local Endpoints & Seeded Admin

- **Frontend UI:** `http://localhost:3000`
- **Admin Portal:** `http://localhost:3000/admin` *(default seed: in `.env`)*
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
| `make seed` / `make docker-seed` | Seed Admin user & 12 ViralLens KB docs into MongoDB + Qdrant |
| `make test` | Run server Vitest suite + TypeScript checks across both apps |
| `make lint` | Run ESLint across `server/` and `client/` |
| `make audit` | Run `pnpm audit` across `server/` and `client/` |
| `make build` | Build production bundles (`server/dist` & `client/.next`) |

---

## 4. API Surface (`server/`)

| Group | Endpoints |
|---|---|
| **Auth** | `POST /api/auth/signup`, `login`, `refresh`, `logout`, `claim-guest`; `GET /api/auth/me` |
| **Chat** | `POST /api/chat/send` (SSE or JSON), `GET /api/chat/history`, `GET/DELETE /api/chat/conversations/:id`, `PATCH /api/chat/messages/:id/feedback` |
| **Tickets** | `POST /api/tickets/escalate`, `PATCH /api/tickets/:id/guest-email`, `GET /api/tickets/mine` |
| **Admin / Agent** | `/api/admin/kb` (`GET/POST/PUT/DELETE`, `POST /reindex`), `/api/admin/tickets` (`GET`, `/:id`, `/:id/reply`, `/:id/status`), `GET/PUT /api/admin/ai-config`, `GET /api/admin/analytics`, `GET /api/admin/traces` (`GET`, `/:id`) |
| **Health** | `GET /api/health` (MongoDB + Qdrant connectivity & uptime) |

---

## Architecture Docs

- [00-ARCHITECTURE.md](./docs/00-ARCHITECTURE.md) — System blueprint, `.env`, `Makefile`/Docker & hosting matrix
- [01-CLIENT.md](./docs/01-CLIENT.md) — Next.js 16 frontend, routes, SSE client & Vercel setup
- [02-SERVER.md](./docs/02-SERVER.md) — Express 5 API, JWT+`bcrypt` security, rate limiters & MongoDB schemas
- [03-AI.md](./docs/03-AI.md) — ViralLens RAG, Qdrant named vectors, Groq + OpenRouter fallback & 4-layer guardrails
