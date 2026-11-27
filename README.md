# LensBot — ViralLens AI Customer Support

Domain-scoped AI customer support platform for **[ViralLens](https://virallens.com/)**:

- `client/` — **Next.js 16** (App Router, React 19, Tailwind CSS v4)
- `server/` — **Node.js + Express 5** (JWT rotation + `bcrypt`, 4-layer guardrails, RAG, SSE streaming)
- **Databases** — **MongoDB** (users, sessions, chats, tickets, KB metadata, config) + **Qdrant** (vector search)
- **AI Layer** — **Groq** (`qwen/qwen3.8-27b`, `meta-llama/llama-prompt-guard-2-86m`) with automatic **OpenRouter** fallback (`openrouter/free`, `nvidia/nemotron-3.5-embed-1b:free`) + optional Hugging Face Router (`BAAI/bge-small-en-v1.5`)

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
| **Tickets** | `POST /api/tickets/escalate`, `GET /api/tickets/mine` |
| **Admin / Agent** | `/api/admin/kb` (`GET/POST/PUT/DELETE`, `POST /reindex`), `/api/admin/tickets` (`GET`, `/:id/reply`, `/:id/status`), `GET/PUT /api/admin/ai-config`, `GET /api/admin/analytics` |
| **Health** | `GET /api/health` (MongoDB + Qdrant connectivity & uptime) |

---

## 5. Cloud Deployment (Free Tier -> Paid)

1. **Databases:** Provision **MongoDB Atlas M0** (`MONGODB_URI`) and **Qdrant Cloud Free Tier** (`QDRANT_URL`, `QDRANT_API_KEY`).
2. **Backend (`server/` -> Render Free / Koyeb Free / Cloud Run):**
   - Set **Root Directory** = `server` (Docker `server/Dockerfile` or `pnpm install --frozen-lockfile && pnpm build` -> `pnpm start`).
   - Add Server, DB, Auth, and AI env vars from `.env.example`, setting `CLIENT_URL` and `ALLOWED_ORIGINS` to your Vercel URL.
   - Run `pnpm seed` once against production DBs.
3. **Frontend (`client/` -> Vercel Hobby Free):**
   - Set **Root Directory** = `client`, Package Manager = `pnpm`.
   - Set `NEXT_PUBLIC_API_URL=https://<your-backend-host>/api` and `NEXT_PUBLIC_APP_NAME=ViralLens Support`.
4. **Paid Upgrade Path:** Scale host plans, Atlas cluster, Qdrant cluster, or swap models in `.env` / `/admin/ai-config` with zero code changes.

---

## Architecture Docs

- [00-ARCHITECTURE.md](./docs/00-ARCHITECTURE.md) — System blueprint, `.env`, `Makefile`/Docker & hosting matrix
- [01-CLIENT.md](./docs/01-CLIENT.md) — Next.js 16 frontend, routes, SSE client & Vercel setup
- [02-SERVER.md](./docs/02-SERVER.md) — Express 5 API, JWT+`bcrypt` security, rate limiters & MongoDB schemas
- [03-AI.md](./docs/03-AI.md) — ViralLens RAG, Qdrant named vectors, Groq + OpenRouter fallback & 4-layer guardrails
