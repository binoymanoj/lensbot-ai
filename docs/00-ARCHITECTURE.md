# 00 — System Architecture: LensBot (ViralLens AI Customer Support Agent)

> **Project:** LensBot — Production-Ready AI Customer Support Platform for **[ViralLens](https://virallens.com/)**  
> **Stage:** Architecture & Specification (Step 1 of Step-by-Step Build)  
> **Toolchain:** TypeScript across both `client/` and `server/`, managed with **`pnpm`** (`pnpm-lock.yaml` per app for independent deployment)  
> **Deployment Philosophy:** 100% Free-Tier Cloud First (`Vercel` + `Render/Koyeb/Cloud Run` + `MongoDB Atlas M0` + `Qdrant Cloud` + `Groq/OpenRouter/HuggingFace`), seamlessly upgradable to paid tiers via configuration only.

---

## 1. Business Requirements & Scope

Derived from the Full-Stack AI Customer Support Challenge specification and extended for production use at **ViralLens**:

### 1.1 Core Functional Requirements
1. **Authentication & Role-Based Security (`JWT + bcrypt`)**
   - User Signup, Login, Logout, Token Refresh, and Current User (`/auth/signup`, `/auth/login`, `/auth/logout`, `/auth/refresh`, `/auth/me`).
   - Passwords hashed with `bcrypt` (cost factor 12).
   - Protected routes and role-based access control (`customer`, `agent`, `admin`).
   - **Guest Chat Mode**: Anonymous visitors can chat immediately via a guest session token, with the option to sign up/log in and **claim/merge** their guest conversation history into their account.
2. **Real-Time Customer Support Chat System**
   - Streaming AI responses via Server-Sent Events (SSE) with typing/thinking indicators.
   - Persistent, user-scoped (and guest-scoped) conversation history stored in MongoDB.
   - Conversation sidebar to view, resume, or delete past chats.
   - Grounded source citations displayed under assistant responses and message feedback (`thumbs up / thumbs down`).
3. **Human Handoff & Ticket Escalation**
   - Customers can escalate a conversation to a human support agent (or the AI automatically suggests escalation when confidence is low or requested).
   - Support Agents / Admins have a dedicated **Ticket Inbox** to view, respond to, and resolve escalated conversations.
4. **Domain-Locked ViralLens RAG & 4-Layer Guardrails**
   - Answers **only** questions related to **ViralLens** (AI & Tech Solutions, AI Research, Digital Marketing & Growth, AI Creative Studio, onboarding, support, company info) and polite conversational greetings/clarifications.
   - Rejects out-of-scope queries (unrelated trivia, coding homework, politics, competitor promotion) and blocks prompt-injection / jailbreak attempts.
5. **Admin Portal & Live Configurability**
   - Knowledge Base (KB) management (create, edit, upload `.md`/`.txt`/`.pdf`, delete, re-index into Qdrant).
   - Live AI & Guardrail configuration UI (model selection, temperature, top-K, similarity threshold, strictness) overriding `.env` defaults.
   - Operational Analytics dashboard (chat volume, Groq vs. OpenRouter fallback rate, guardrail block rate, escalations, feedback score).

---

## 2. High-Level System Architecture

`client/` (Next.js 16) and `server/` (Node.js + Express) are **two completely separate, independently deployable applications**. All authentication, database access, RAG retrieval, guardrails, and LLM orchestration live exclusively inside `server/`.

```mermaid
flowchart LR
    User["Customer / Agent / Admin Browser"] -->|"HTTPS (Pages & UI)"| Client["client/ — Next.js 16 (Vercel Free)"]
    User -->|"REST + SSE + Cookies (CORS)"| Server["server/ — Node.js + Express API (Render / Koyeb / Cloud Run)"]

    subgraph DataLayer["Dual-Database Layer (Free Tier -> Paid)"]
        Mongo[("MongoDB Atlas M0\nUsers, Tokens, Chats,\nTickets, KB Meta, Config")]
        Qdrant[("Qdrant Cloud 1GB Free\nKB Chunk Vectors\n& Payloads")]
    end

    subgraph AILayer["AI & RAG Layer (Free Tier -> Paid)"]
        Groq["Groq Cloud (Primary)\n- Prompt Guard 2 (86M)\n- Llama 3.1 8B (Router)\n- Llama 3.3 70B (Chat)"]
        OpenRouter["OpenRouter (Fallback)\n- openrouter/free or :free\n- Fallback Embeddings"]
        HF["HuggingFace Router\n- BAAI/bge-small-en-v1.5\n(384-dim Embeddings)"]
    end

    Server --> Mongo
    Server --> Qdrant
    Server -->|"Primary Inference & Guard"| Groq
    Server -->|"Auto-Fallback (429/5xx/Timeout)"| OpenRouter
    Server -->|"Primary Embeddings"| HF
```

---

## 3. Repository Structure & Independent Deployment Design

```text
lensbot/
├── .env                     # Single common root env file (gitignored, used locally & by Docker)
├── .env.example             # Fully documented env template for dev & production
├── Makefile                 # Unified developer & Docker commands (client-up, server-up, docker-up)
├── docker-compose.yml       # Single-command full-stack container orchestration
├── README.md                # Root project overview, setup, and deployment guide
├── docs/
│   ├── 00-ARCHITECTURE.md   # System blueprint, Makefile/Docker, env, hosting & migration
│   ├── 01-CLIENT.md         # Next.js 16 frontend architecture, routes, UX & Vercel config
│   ├── 02-SERVER.md         # Node.js/Express API, JWT+bcrypt security, MongoDB schemas
│   └── 03-AI.md             # ViralLens RAG, Qdrant + HF embeddings, Groq+OpenRouter & Guardrails
├── client/                  # Standalone Next.js 16 App (deployed with Root Directory = client)
│   ├── Dockerfile
│   ├── next.config.ts
│   ├── package.json
│   └── src/
└── server/                  # Standalone Node.js + Express App (deployed with Root Directory = server)
    ├── Dockerfile
    ├── package.json
    └── src/
```

### 3.1 Critical Design Rule: Zero Cross-Folder Runtime Coupling
Because `client/` is deployed on **Vercel** (with Root Directory set to `client`) and `server/` is deployed on **Render / Koyeb / Cloud Run** (with Root Directory / build context set to `server`):
- `client/` **must never** import files from `../server` or any parent folder outside `client/`.
- `server/` **must never** import files from `../client` or any parent folder outside `server/`.
- Shared concerns (`.env.example`, `Makefile`, `docker-compose.yml`, `docs/`, `README.md`) live at the repository root and orchestrate both apps locally without creating build-time coupling in cloud deployments.

### 3.2 Single Common `.env` Strategy (Local vs. Docker vs. Cloud Hosting)
1. **Local Development (`make client-up` / `make server-up`)**:
   - Only **one** `.env` file exists in the repository root (`/lensbot/.env`).
   - `server/src/config/env.ts` checks for `../.env` first (if it exists), then `.env`, then falls back to `process.env` — and validates everything via **Zod** on startup.
   - `client/next.config.ts` loads `../.env` (if present via Node `fs` / `dotenv` at build/dev config time) to expose `NEXT_PUBLIC_*` variables to Next.js without duplicating `.env` inside `client/`.
   - The `Makefile` also exports root `.env` variables when launching local processes.
2. **Full Docker (`make docker-up`)**:
   - `docker-compose.yml` passes `env_file: .env` to containers and maps container-internal service hostnames (e.g., `mongo`, `qdrant`, `server`) cleanly where needed via Compose environment overrides.
3. **Cloud Production (Vercel + Backend Host)**:
   - On **Vercel**, Root Directory is `client/`. Only `NEXT_PUBLIC_*` variables are configured in the Vercel dashboard; `../.env` does not exist and is gracefully ignored.
   - On the **Backend Host**, Root Directory is `server/`. Server secrets (`MONGODB_URI`, `QDRANT_URL`, `JWT_*`, `GROQ_API_KEY`, etc.) are configured in the host's dashboard and read from `process.env`.

---

## 4. Makefile & Docker Compose Workflow

All developer operations are standardized through the root `Makefile`:

| Command | Behavior |
|---|---|
| `make docker-up` | **Single command** that builds and starts the entire stack inside Docker (`client`, `server`, `mongo`, `qdrant`) using the root `.env`. |
| `make docker-down` | Stops and removes the Docker Compose containers (preserving named volumes). |
| `make docker-logs` | Tails logs across all Docker Compose services. |
| `make client-up` | Installs/checks deps if needed and runs Next.js 16 locally (`http://localhost:3000`) with hot-reload, reading root `.env`. |
| `make server-up` | Starts local Docker DB dependencies (`mongo`, `qdrant` if local URIs are active) and runs the Express API locally (`http://localhost:8000`) with hot-reload, reading root `.env`. |
| `make seed` | Seeds the initial Admin user and curated **ViralLens** Knowledge Base documents into MongoDB + Qdrant. |
| `make test` | Runs backend and frontend unit/integration tests and typechecks (`tsc --noEmit`). |
| `make lint` | Runs ESLint/formatting checks across `client/` and `server/`. |

> **Database Flexibility in Docker:** By default, `docker-compose.yml` includes local `mongo:7` and `qdrant/qdrant` containers so `make docker-up` works out-of-the-box offline with zero external accounts. When `MONGODB_URI` or `QDRANT_URL` in `.env` are pointed to MongoDB Atlas / Qdrant Cloud, the app seamlessly uses those cloud endpoints instead.

---

## 5. End-to-End Request Flows

### 5.1 Authenticated / Guest Chat with RAG + Guardrails (SSE)

```mermaid
sequenceDiagram
    autonumber
    actor U as User (Browser)
    participant C as client/ (Next.js 16)
    participant S as server/ (Express API)
    participant G as Guardrails (Prompt Guard + 8B Router)
    participant HF as HF Router (Embeddings)
    participant Q as Qdrant (Vector DB)
    participant M as MongoDB (Atlas)
    participant LLM as Groq 70B -> OpenRouter Fallback

    U->>C: Sends message
    C->>S: POST /api/chat/send (Bearer JWT or x-guest-session-id)
    S->>S: Validate Zod + Rate Limit + Auth/Guest Check
    S->>M: Load/Create Conversation & Recent History
    S->>G: Layer 1: Prompt Guard 2 + Regex Injection Check
    alt Injection / Unsafe Detected
        G-->>S: BLOCKED (prompt_injection)
        S-->>C: SSE safe refusal event + log AuditEvent
    else Input Safe
        S->>G: Layer 2: Scope & Intent Router (Llama 3.1 8B)
        alt OUT_OF_SCOPE
            G-->>S: OUT_OF_SCOPE
            S-->>C: SSE polite ViralLens boundary response
        else IN_SCOPE or GENERAL_GREETING
            S->>HF: Embed query (BAAI/bge-small-en-v1.5, 384-dim)
            HF-->>S: Query vector
            S->>Q: Search top-K chunks (score >= threshold)
            Q-->>S: Grounded ViralLens chunks + citations
            S->>LLM: Layer 3: Stream grounded response (Groq 70B)
            Note over LLM: Auto-fallback to OpenRouter on 429/5xx/timeout
            LLM-->>S: Token stream
            S->>S: Layer 4: Output PII/Leak Guard
            S-->>C: SSE tokens + citations + metadata
            S->>M: Persist user & assistant messages + analytics
        end
    end
```

---

## 6. Free-Tier Cloud Hosting & Paid Migration Matrix

| Layer | Free Tier (Phase 1) | Free Tier Constraints | Paid Migration Path (Zero Code Changes) |
|---|---|---|---|
| **Frontend (`client/`)** | **Vercel Hobby** | 100 GB bandwidth, serverless/edge limits | **Vercel Pro** ($20/mo) — flip plan in dashboard |
| **Backend (`server/`)** | **Render Free Web Service** *(or Koyeb Free / Cloud Run)* | 512 MB RAM, 750 hrs/mo, 15m idle sleep (Render) or 1h sleep (Koyeb) | **Render Starter** ($7/mo always-on) or **Cloud Run** min-instances=1 |
| **Primary DB** | **MongoDB Atlas M0** | 512 MB storage, shared RAM | **Atlas M10+** — update `MONGODB_URI` in `.env` |
| **Vector DB** | **Qdrant Cloud Free Tier** | 1 GB RAM, ~4 GB disk (forever free) | **Qdrant Cloud Paid** — update `QDRANT_URL` & `QDRANT_API_KEY` |
| **Primary LLM & Guard** | **Groq Cloud Free Tier** | Per-minute/day RPM & TPM caps | **Groq Developer/Paid Tier** — same `GROQ_API_KEY` |
| **Fallback LLM** | **OpenRouter (`:free` / `openrouter/free`)** | ~50 req/day free (1000/day with $10 balance) | Set `OPENROUTER_FALLBACK_MODEL` to paid model |
| **Embeddings** | **Hugging Face Router Free** (`BAAI/bge-small-en-v1.5`) | Shared rate limits / occasional cold load | HF Pro / Dedicated Inference Endpoint / OpenRouter paid |

---

## 7. Unified Root `.env` Specification

A single `.env` file lives at the repository root (`.env.example` committed to Git; `.env` gitignored).

| Variable | Consumer | Required | Example / Default | Purpose |
|---|---|---|---|---|
| `NODE_ENV` | `[server, client]` | Yes | `development` | Environment mode (`development` / `production` / `test`) |
| `PORT` | `[server]` | Yes | `8000` | Express server listen port |
| `CLIENT_URL` | `[server]` | Yes | `http://localhost:3000` | Primary frontend origin for CORS |
| `ALLOWED_ORIGINS` | `[server]` | Yes | `http://localhost:3000` | Comma-separated CORS allowlist (include Vercel preview/prod URLs) |
| `NEXT_PUBLIC_API_URL` | `[client]` | Yes | `http://localhost:8000/api` | Public base URL of the Node.js backend API |
| `NEXT_PUBLIC_APP_NAME` | `[client]` | No | `ViralLens Support` | Branded UI title |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | `[client]` | No | `` | Optional Google Identity Services OAuth Web Client ID |
| `GOOGLE_CLIENT_ID` | `[server]` | No | `` | Matching Google OAuth Web Client ID for ID token verification |
| `MONGODB_URI` | `[server]` | Yes | `mongodb://mongo:27017/lensbot` (Docker) / Atlas URI | MongoDB connection string |
| `QDRANT_URL` | `[server]` | Yes | `http://qdrant:6333` (Docker) / Cloud URL | Qdrant cluster URL |
| `QDRANT_API_KEY` | `[server]` | Prod | `` (empty locally) | Qdrant Cloud API key |
| `QDRANT_COLLECTION` | `[server]` | No | `virallens_kb` | Qdrant vector collection name |
| `JWT_ACCESS_SECRET` | `[server]` | Yes | `<64-char-random-hex>` | Secret for signing 15m Access JWTs |
| `JWT_REFRESH_SECRET` | `[server]` | Yes | `<64-char-random-hex>` | Secret for signing 7d Refresh JWTs |
| `JWT_ACCESS_EXPIRES_IN` | `[server]` | No | `15m` | Access token TTL |
| `JWT_REFRESH_EXPIRES_IN` | `[server]` | No | `7d` | Refresh token TTL |
| `BCRYPT_ROUNDS` | `[server]` | No | `12` | bcrypt salt rounds |
| `COOKIE_DOMAIN` | `[server]` | No | `` | Optional custom domain for shared cookies (`virallens.com`) |
| `GROQ_API_KEY` | `[server]` | Yes | `gsk_...` | Groq API key (primary LLM, router & guard) |
| `GROQ_PRIMARY_MODEL` | `[server]` | No | `qwen/qwen3.8-27b` | Main response model on Groq |
| `GROQ_ROUTER_MODEL` | `[server]` | No | `qwen/qwen3.8-27b` | Fast scope/intent classifier model |
| `GROQ_GUARD_MODEL` | `[server]` | No | `meta-llama/llama-prompt-guard-2-86m` | Prompt-injection guardrail model |
| `OPENROUTER_API_KEY` | `[server]` | Yes | `sk-or-v1-...` | OpenRouter API key (LLM + embedding fallback) |
| `OPENROUTER_FALLBACK_MODEL` | `[server]` | No | `openrouter/free` | Primary OpenRouter fallback model |
| `OPENROUTER_SECONDARY_MODEL` | `[server]` | No | `qwen/qwen3.8-27b:free` | Secondary OpenRouter fallback model |
| `HF_API_TOKEN` | `[server]` | Yes | `hf_...` | Hugging Face Router token for embeddings |
| `HF_EMBEDDING_MODEL` | `[server]` | No | `BAAI/bge-small-en-v1.5` | 384-dim primary embedding model |
| `OPENROUTER_EMBEDDING_MODEL` | `[server]` | No | `nvidia/nemotron-3.5-embed-1b:free` | 2048-dim free fallback embedding model |
| `RAG_TOP_K` | `[server]` | No | `5` | Number of Qdrant chunks retrieved |
| `RAG_SCORE_THRESHOLD` | `[server]` | No | `0.45` | Minimum cosine similarity for grounded context |
| `ADMIN_SEED_EMAIL` | `[server]` | Seed | `<your-admin-email>` | Initial seeded admin email |
| `ADMIN_SEED_PASSWORD` | `[server]` | Seed | `<strong-admin-password>` | Initial seeded admin password |

---

## 8. Related Architecture Documents

- [01-CLIENT.md](./01-CLIENT.md) — Next.js 16 Frontend Architecture, Routes, Auth Flow, Chat UX & Vercel Deployment
- [02-SERVER.md](./02-SERVER.md) — Node.js/Express Backend, High-Security JWT+bcrypt, MongoDB Models & API Specification
- [03-AI.md](./03-AI.md) — ViralLens RAG Pipeline, Qdrant + HF/OpenRouter Embeddings, Groq + OpenRouter Fallback & 4-Layer Guardrails
