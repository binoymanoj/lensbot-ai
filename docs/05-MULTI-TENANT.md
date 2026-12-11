# 05 — Multi-Tenant Design

One deployment serves many organizations. Each has its own knowledge base, assistant settings, tickets, analytics and staff. Docker becomes the first seeded organization.

## Data model

New collections:

| Collection | Fields |
|---|---|
| `Organization` | `slug` (unique), `name`, `assistantName`, `website`, `docsUrl`, `description`, `topics[]`, `promptStarters[]`, `greetingChips[]`, `recoveryChips[]`, `createdBy` |
| `Membership` | `orgId`, `userId`, `role` (`owner`, `admin`, `agent`); unique on `{orgId, userId}` |

Changes to existing collections:

- `Conversation`, `Message`, `Ticket`, `KnowledgeDocument`, `LlmTrace`, `AnalyticsEvent`: add a required, indexed `orgId`.
- `AiConfig`: replace `singletonKey` with a unique `orgId`.
- `User`: drop `role`. Accounts are global; staff roles live in `Membership`, and anyone without one is a customer.
- `RefreshToken`: unchanged.

Each organization's profile lives in its `Organization` record.

## Tenant isolation

- Org-scoped routes move under `/api/o/:orgSlug/...` (chat, tickets, admin). Auth stays at `/api/auth`.
- One middleware resolves the slug to `req.org`. A second checks `Membership` for admin and agent routes. Roles are read from the database, not from the JWT.
- Every query on a scoped collection filters by `orgId`, including lookups by `_id`. A Mongoose plugin rejects queries that omit it.
- Qdrant: one shared `lensbot_kb` collection with a tenant-indexed `orgId` payload field. Every search and delete filters on it.
- The MongoDB `$text` fallback in `rag.service.ts` filters on `orgId` too.
- Tests create two organizations and assert that neither can read the other's documents, search results, conversations, tickets or traces.

## Client routes

| Route | Purpose |
|---|---|
| `/` | Landing page and organization list |
| `/new` | Create an organization (signed in) |
| `/o/[slug]` | Customer chat |
| `/o/[slug]/tickets` | Customer tickets |
| `/o/[slug]/admin/...` | Staff portal |

## Cost and abuse limits

All organizations share your Groq, OpenRouter and Hugging Face keys, so open sign-up lets strangers spend your free quota.

Proposed defaults, set through environment variables:

- Organization creation is limited to an email allowlist (`ORG_CREATOR_EMAILS`), and the address must be verified by Google sign-in or the seed, because password sign-up does not verify email.
- Staff are added by the email of a verified account (they sign in with Google once), so a squatted password account cannot receive access.
- Guests are limited per IP: 12 messages a minute and 30 a day per help desk.
- At most 50 knowledge base documents per organization.
- A daily AI message cap per organization.
- Model names are changeable only by the platform operator; organization admins keep temperature, retrieval and guardrail settings.

## Not covered yet

- Email verification for password accounts.
- Migrating a database from the single-organization version. Start with an empty one.
- Deleting or renaming an organization.
- Documents 01–04 still describe the single-organization routes.
