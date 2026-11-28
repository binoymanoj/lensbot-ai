# 01 — Client Architecture (`client/` — Next.js 16)

> **Runtime:** Next.js 16 (`16.4.x`, App Router, React `19.3.x`, Turbopack), TypeScript, `pnpm`  
> **UI Layer:** Tailwind CSS v4 (`4.3.x`) + shadcn/ui-style primitives + `lucide-react` (`1.82.x`) + `react-markdown` (`10.x`)  
> **Hosting:** Vercel (Root Directory = `client`, Package Manager = `pnpm`)  
> **Role:** Pure presentation & client state layer. **Zero** database, AI, or secret-key logic resides in `client/`.

---

## 1. Design Principles & Separation from `server/`

1. **Strict Client/Server Decoupling**:
   - `client/` communicates with `server/` exclusively over HTTPS REST + SSE (`NEXT_PUBLIC_API_URL`).
   - Next.js API routes (`/app/api/*`) are **not** used as a backend proxy; all auth, JWT cookies, rate limiting, RAG, and LLM streaming are handled directly by the standalone Node.js `server/`.
2. **Root `.env` Compatibility**:
   - Locally (`make client-up`), `next.config.ts` checks if `../.env` exists and loads `NEXT_PUBLIC_*` variables from it so developers maintain a single `.env` at the repo root.
   - In Docker (`make docker-up`) and on **Vercel** (`Root Directory = client`), `../.env` is absent and `process.env` is populated by Docker / Vercel environment settings seamlessly.
3. **Resilient Cross-Origin Auth**:
   - Access Token (15m JWT) is kept in React memory (`AuthContext`) and sent via `Authorization: Bearer <token>`.
   - Refresh Token (7d JWT) is stored in an `HttpOnly` cookie set by `server/` and sent automatically via `credentials: 'include'` on `POST /api/auth/refresh`.
   - When an API call receives `401 Unauthorized`, the API client triggers a single deduplicated silent refresh (mutex promise) and retries the failed request once.
4. **Guest-First Conversion UX**:
   - Visitors on `/` receive a persistent UUID `guestSessionId` in `localStorage` (`lensbot_guest_session`).
   - Guests can chat immediately (within guest rate limits). When they later sign up or log in, the client calls `POST /api/auth/claim-guest` to seamlessly attach their guest conversations to their new user account.

---

## 2. Folder Structure (`client/`)

```text
client/
├── Dockerfile                  # Multi-stage Node 24 production build (standalone output)
├── next.config.ts              # Loads ../.env locally if present; standalone Docker output
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
├── tsconfig.json
├── public/
│   └── virallens-icon.png      # Official ViralLens icon used in Navbar
└── src/
    ├── app/
    │   ├── favicon.ico         # Official ViralLens favicon
    │   ├── apple-icon.png      # Official ViralLens Apple touch icon
    │   ├── layout.tsx          # Root layout, ThemeProvider, AuthProvider, Navbar
    │   ├── globals.css         # Tailwind v4 + 6 dark/light theme CSS variables
    │   ├── page.tsx            # Landing + instant ViralLens Support Chat workspace
    │   ├── login/page.tsx      # Email/password login + guest history claim
    │   ├── signup/page.tsx     # Registration with live password-strength checklist
    │   ├── chat/
    │   │   ├── page.tsx        # Authenticated full chat workspace
    │   │   └── [id]/page.tsx   # Specific conversation deep-link
    │   ├── tickets/page.tsx    # Customer's escalated support tickets & agent replies
    │   └── admin/
    │       ├── layout.tsx      # Role guard (admin | agent) + collapsible Admin sidebar
    │       ├── page.tsx        # Operations & AI Analytics dashboard
    │       ├── kb/page.tsx     # Knowledge Base CRUD, file upload & Qdrant indexing status
    │       ├── tickets/page.tsx# Human Agent Escalation Inbox
    │       ├── traces/page.tsx # Admin-only LLM Tracing, Token Usage & RAG Inspector
    │       └── ai-config/page.tsx # Live LLM, RAG & Guardrail configuration UI
    ├── components/
    │   ├── Navbar.tsx          # Responsive top navigation + mobile drawer + ThemeSelector
    │   ├── ThemeSelector.tsx   # Quick Light/Dark toggle + 6-theme color picker
    │   └── chat/
    │       ├── ChatWorkspace.tsx   # Collapsible/resizable sidebar, wide-mode toggle, SSE chat
    │       ├── MessageBubble.tsx   # Markdown rendering, safe citation links, feedback
    │       └── EscalateDialog.tsx  # One-click human handoff modal
    ├── context/
    │   ├── AuthContext.tsx     # In-memory accessToken, user profile, silent refresh, logout
    │   └── ThemeContext.tsx    # Persisted light/dark & 6 color themes (localStorage)
    ├── hooks/
    │   └── useChatStream.ts    # Fetch-based SSE ReadableStream parser + AbortController
    ├── lib/
    │   ├── api.ts              # Typed fetch wrapper with Bearer, CSRF header & 401 refresh lock
    │   ├── env.ts              # Client NEXT_PUBLIC_* env config
    │   └── utils.ts            # Classname & date formatting helpers
    └── types/
        └── api.ts              # Frontend TypeScript interfaces matching server API DTOs
```

---

## 3. Page & Feature Breakdown

### 3.1 Public & Customer Chat Experience (`/` and `/chat`)
- **Clean Customer-Facing UI**: No internal architecture labels, model/provider badges, or distracting icons are shown to end-users—preserving a focused ViralLens customer support experience.
- **Responsive Mobile & Adjustable Desktop Layout**:
  - Uses `100dvh` height and `safe-area-inset-bottom` padding on mobile, with a slide-out conversation drawer and mobile menu.
  - On desktop, the conversation sidebar is **collapsible** and **drag-resizable** (`220px`–`440px`), and the chat reading column toggles between Standard and Wide mode—all persisted in `localStorage`.
- **Light & Dark Theme System (`ThemeContext.tsx` + `ThemeSelector.tsx`)**:
  - 6 persisted color themes across dark (*Midnight Indigo*, *Ocean Graphite*, *Obsidian Mono*) and light (*Crisp Daylight*, *Sage Paper*, *Warm Sand*).
- **Prompt Starters**: Curated quick questions tailored to ViralLens (AI & custom software, Clinics AI booking & ABA $5k pilot, GEO pricing, offices & careers).
- **Real-Time Streaming UI (`useChatStream.ts`)**:
  - Uses native `fetch()` with `ReadableStream` (allowing `POST` payloads, `Authorization` headers, and `x-guest-session-id` headers).
  - Handles SSE events (`meta`, `sources`, `delta`, `guardrail`, `escalate_suggested`, `auto_escalated`, `followups`, `done`, `error`), animated typing indicator, **Stop** (`AbortController`), and a subtle *"Connecting to ViralLens Support..."* indicator on slow cold starts.
- **Smart Follow-Up Chips**: Displays 2–3 contextual, scope-safe follow-up pills below the latest assistant message (including topic-recovery chips after out-of-scope notices); clicking a chip sends it immediately.
- **Priority Auto-Escalation Banner**: When frustrated tone triggers an automatic high-priority ticket (`auto_escalated`), displays a calm *"Priority Support Ticket Created"* banner (with an optional email capture input for guests).
- **Past Conversations Sidebar**: Lists user's/guest's saved conversations sorted by `lastMessageAt`, with delete and instant switching.

### 3.2 Authentication Pages (`/login`, `/signup`)
- Client-side Zod validation mirroring server rules (valid email, strong password checklist on signup).
- After successful login/signup:
  - Stores `accessToken` in React memory.
  - Checks if `localStorage` has a `guestSessionId`; if so, calls `POST /api/auth/claim-guest` so prior guest messages immediately appear in the authenticated sidebar.

### 3.3 Customer Ticket Tracking (`/tickets`)
- Lists escalated conversations/tickets with status badges (`Open`, `In Progress`, `Resolved`), timestamps, and replies from ViralLens human agents.

### 3.4 Admin & Agent Portal (`/admin/*`)
Protected by `<RoleGate allowed={['admin', 'agent']}>`:
1. **`/admin` (Analytics)**:
   - Total conversations & messages, active escalated tickets, Groq vs. OpenRouter fallback percentage, guardrail block breakdown (prompt injection vs. out-of-scope), positive vs. negative feedback ratio.
2. **`/admin/kb` (Knowledge Base Management)**:
   - Table of all `KnowledgeDocument` entries with status (`indexed`, `pending`, `failed`), chunk count, embedding model, and category (`AI & Tech`, `AI Research`, `Marketing & Growth`, `Creative Studio`, `Company & FAQ`).
   - Create/edit via Markdown editor or upload `.md` / `.txt` / `.pdf` files.
   - Manual **"Re-index All"** action for Qdrant synchronization.
3. **`/admin/tickets` (Agent Inbox)**:
   - Queue of escalated customer chats with full AI conversation transcript + agent reply box + status transitions (`open` -> `in_progress` -> `resolved`).
4. **`/admin/traces` (Admin-only LLM Tracing & RAG Inspector)**:
   - Displays 30d token usage (`prompt` / `completion`), average & `p95` end-to-end latency, RAG retrieval latency, step-by-step waterfall spans, prompt-to-response replay (with collapsible system prompt), and retrieved Qdrant KB chunks + similarity scores.
5. **`/admin/ai-config` (Admin-only Live Config)**:
   - Configure primary Groq model, OpenRouter fallback model, temperature, `RAG_TOP_K`, `RAG_SCORE_THRESHOLD`, guardrail strictness (`strict` / `balanced`), and custom system prompt addendum — persisted in MongoDB without redeploying.

---

## 4. SSE Stream Parsing Contract (`useChatStream.ts`)

```typescript
export type ChatStreamEvent =
  | { event: 'meta'; data: { conversationId: string; provider: string; model: string; fallbackUsed: boolean } }
  | { event: 'sources'; data: { citations: Citation[] } }
  | { event: 'delta'; data: { text: string } }
  | { event: 'guardrail'; data: { blocked: boolean; layer: string; category: string; message: string } }
  | { event: 'escalate_suggested'; data: { reason: string } }
  | { event: 'auto_escalated'; data: { ticketId: string; priority: 'high'; subject: string } }
  | { event: 'followups'; data: { followUps: string[] } }
  | { event: 'done'; data: { messageId: string; latencyMs: number } }
  | { event: 'error'; data: { code: string; message: string } };
```

---

## 5. Build, Docker & Vercel Deployment

### 5.1 `next.config.ts`
- `output: 'standalone'` enabled so the production Docker image stays minimal (~120–150 MB).
- Reads `../.env` during local `next dev` / `next build` only if `fs.existsSync('../.env')` is true; completely no-ops on Vercel.

### 5.2 Vercel Configuration (`Root Directory = client`)
- **Framework Preset:** Next.js
- **Package Manager:** `pnpm` (`pnpm-lock.yaml` inside `client/`)
- **Install Command:** `pnpm install --frozen-lockfile`
- **Build Command:** `pnpm build`
- **Environment Variables in Vercel:**
  - `NEXT_PUBLIC_API_URL=https://<your-backend-host>/api`
  - `NEXT_PUBLIC_APP_NAME=ViralLens Support`
