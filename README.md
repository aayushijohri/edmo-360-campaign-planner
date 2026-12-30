# EDMO 360 — Campaign Planner

An end-to-end enrollment campaign planning workspace built for **Connected University** (fictional institution) as part of the EDMO Software Engineer Intern assessment.

Marketing users turn an event brief into 4–6 tailored campaign recommendations, edit budgets against registration goals, approve the plan, generate channel-specific marketing assets (ads, landing page, registration form), pass strict server-side validation and approval gates, execute a simulated launch, and review an append-only audit trail.

---

## Mandatory Modules Implemented

1. **Event Brief** — Validated form with required fields (institution, event type, explicit **event modality**: `online` / `in_person` / `hybrid`, program, title, date, time, audience, registration goal, paid budget), one-click sample data loader, edit/reopen support, and Supabase persistence.
2. **Campaign Recommendations** — Tailors 4–6 channels (`Meta Ads`, `Google Search`, `LinkedIn Ads`, `Retargeting`, `Email Marketing`, `Organic Marketing`) from the saved brief with editable budgets, live estimated registrations (`budget / CPR`), zero divide-by-zero protection for organic, Recharts visualizations, budget overrun detection, and explicit **Approve Campaign Plan** gate.
3. **Marketing Draft Generation** — Generates distinct channel-specific ad copy, a responsive landing page preview, and a functional registration form configuration with an **unchecked, required email-consent checkbox**. Every asset supports **Edit**, **Regenerate**, and **Approve**.
4. **Validation & Approval Checks (Server-Side)** — Blocks approval when:
   - Google Search headline > 30 characters or description > 90 characters
   - Copy contains prohibited admission promises or career/outcome guarantees
   - Registration form is missing an explicit, unchecked email-consent checkbox
5. **Simulated Campaign Launch** — Enforces server-side launch eligibility directly from persisted assets, opens a confirmation dialog, records a simulated launch snapshot (`SIM-...` IDs — no real ad platforms contacted), and displays Launch History.
6. **User Roles & Audit Logs** — Two roles (`marketing_user` and `admissions_advisor`). Admissions Advisors are blocked in both the UI (`/unauthorized`) and every protected API endpoint (`403 Forbidden`). All creates, edits, approvals, blocked checks, regenerations, and launches are recorded with server-generated timestamps and actor identity.

---

## Technology Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS, Radix UI / shadcn-style primitives, Lucide Icons, Recharts, React Hook Form, Zod, Sonner
- **Backend:** Next.js Route Handlers, modular service layer (`src/lib/*`), centralized error handling (`AppError`), server-side RBAC & workflow gates
- **Database & Auth:** Supabase PostgreSQL with Row Level Security (RLS) + Supabase Auth (`@supabase/ssr`)
- **Text Generation:** Common `TextGenerationProvider` interface with offline deterministic **Template Provider** (default) and optional **Groq LLM Provider** (`openai/gpt-oss-120b` via OpenAI-compatible API) with automatic fallback
- **Testing:** Vitest

---

## Architecture

```mermaid
flowchart TB
  UI["Next.js App Router UI (React + Tailwind + Recharts)"]
  MW["Auth Middleware (Session Refresh & Route Protection)"]
  API["REST Route Handlers (/api/briefs, /api/assets, /api/launches, /api/audit-logs)"]
  AUTH["Server Auth & RBAC (requireMarketingUser -> 401 / 403)"]
  WF["Workflow & Launch Gates (state-machine.ts)"]
  VAL["Validation Service (Google Ads, Prohibited Claims, Email Consent)"]
  GEN["GenerationService (TextGenerationProvider)"]
  TPL["TemplateTextGenerationProvider (Offline / Default)"]
  GROQ["GroqTextGenerationProvider (Optional / openai/gpt-oss-120b)"]
  AUDIT["Audit Service (Append-Only, Server Timestamps)"]
  DB[("Supabase PostgreSQL + RLS")]

  UI --> MW --> API
  API --> AUTH
  API --> WF
  API --> VAL
  API --> GEN
  GEN --> TPL
  GEN --> GROQ
  API --> AUDIT
  AUTH --> DB
  WF --> DB
  AUDIT --> DB
  API --> DB
```

---

## Database Schema

SQL migration files:
- [`supabase/migrations/0001_initial_schema.sql`](supabase/migrations/0001_initial_schema.sql) (core schema, constraints, indexes, hardened RLS, append-only audit logs)
- [`supabase/migrations/0002_atomic_operations.sql`](supabase/migrations/0002_atomic_operations.sql) (additive `SECURITY INVOKER` transactional RPCs for campaign replacement, asset replacement, and atomic launch)
- [`supabase/migrations/0003_update_generated_by_groq.sql`](supabase/migrations/0003_update_generated_by_groq.sql) (updates `assets.generated_by` check constraint to allow `template`, `groq`, and `manual`)
- [`supabase/migrations/0004_add_event_modality.sql`](supabase/migrations/0004_add_event_modality.sql) (adds explicit `event_modality` column: `online`, `in_person`, or `hybrid`)

```mermaid
erDiagram
  USERS ||--o{ EVENT_BRIEFS : creates
  USERS ||--o{ AUDIT_LOGS : performs
  EVENT_BRIEFS ||--o{ CAMPAIGNS : has
  EVENT_BRIEFS ||--o{ ASSETS : has
  EVENT_BRIEFS ||--o| CAMPAIGN_LAUNCHES : launches
  EVENT_BRIEFS ||--o{ AUDIT_LOGS : tracks
  CAMPAIGNS ||--o| ASSETS : generates

  USERS {
    uuid id PK
    text email UK
    text name
    text role "marketing_user | admissions_advisor"
  }
  EVENT_BRIEFS {
    uuid id PK
    uuid user_id FK
    text institution_name
    text event_type
    text event_modality "online | in_person | hybrid"
    text program
    text title
    date event_date
    text event_time
    text audience
    int registration_goal
    numeric paid_budget
    text status
  }
  CAMPAIGNS {
    uuid id PK
    uuid event_brief_id FK
    text channel
    numeric budget
    numeric cost_per_registration
    int estimated_registrations
    boolean is_selected
    boolean is_paid
    text status
  }
  ASSETS {
    uuid id PK
    uuid event_brief_id FK
    uuid campaign_id FK
    text asset_type
    text channel
    jsonb structured_content
    jsonb validation_result
    text status
    text generated_by
    uuid approved_by FK
  }
  CAMPAIGN_LAUNCHES {
    uuid id PK
    uuid event_brief_id FK
    text status
    jsonb selected_campaigns_snapshot
    jsonb assets_snapshot
    numeric total_budget
    int estimated_registrations
    uuid launched_by FK
  }
  AUDIT_LOGS {
    uuid id PK
    uuid user_id FK
    uuid event_brief_id FK
    text entity_type
    uuid entity_id
    text action
    jsonb previous_value
    jsonb new_value
    timestamptz created_at
  }
```

---

## Quick Setup (5 Commands or Fewer)

### Prerequisites
- Node.js 20+
- A Supabase project (run `supabase/migrations/0001_initial_schema.sql` in the SQL Editor or via Supabase CLI)

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local

# 3. Seed demo users (after filling SUPABASE_* and DEMO_*_PASSWORD in .env.local)
npm run seed

# 4. Run automated tests
npm test

# 5. Start the development server
npm run dev
```

Demo accounts (fictional `.example.edu` addresses, passwords provided strictly via environment variables):
- `marketing@connected.example.edu` (`marketing_user` — full Campaign Planner access)
- `advisor@connected.example.edu` (`admissions_advisor` — receives 403 on planner pages & APIs)

---

## Environment Variables

See [`.env.example`](.env.example):

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anon/public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Seed only | Server-only key used by `scripts/seed-demo-users.ts` |
| `TEXT_GENERATION_PROVIDER` | No | `template` (default, offline) or `groq` |
| `GROQ_API_KEY` | Optional | Server-only key for optional Groq LLM generation |
| `GROQ_MODEL` | Optional | Defaults to `openai/gpt-oss-120b` |
| `GROQ_BASE_URL` | Optional | Defaults to `https://api.groq.com/openai/v1` |
| `NEXT_PUBLIC_APP_URL` | Yes | Base URL (e.g., `http://localhost:3000` or Vercel domain) |

---

## Key Technical Decisions

- **Explainable Recommendation Engine:** Scores all 6 channels deterministically (`0–100`) across 5 weighted factors — **Audience Fit (35)**, **Format Fit (20)**, **Buyer Intent (20)**, **Lead Time (15)**, and **Budget Efficiency (10)**. Removes any hardcoded `$4,000` split, handles `$0` budget events by selecting only organic marketing, allocates paid spend proportionally with zero rounding waste, adjusts planning CPR assumptions by context, and reports `±15%` forecast bands with goal-gap diagnostics.
- **Authoritative Server Logic:** Budgets, validation rules, approval invalidation (on brief edit or asset edit), approval statuses, and launch eligibility are always recomputed and enforced on the server from persisted PostgreSQL rows—never trusted from client payloads.
- **Provider Abstraction:** `TextGenerationProvider` cleanly decouples business logic from text generation. `TemplateTextGenerationProvider` is a complete, deterministic offline implementation (default), while `GroqTextGenerationProvider` adds optional AI generation (`openai/gpt-oss-120b` at `https://api.groq.com/openai/v1`) with `AbortController` timeouts, Zod schema validation, self-repair retries, and automatic fallback.
- **Defense-in-Depth RBAC:** Roles are stored in `public.users`, verified server-side on every Route Handler (`401`/`403`), enforced in App Router layout redirects, and backed by hardened Supabase Row Level Security policies (`set search_path = ''`, revoked execute from `public`/`anon`).
- **Append-Only Audit Trail:** Every event brief, campaign edit, approval invalidation, plan approval, asset edit/regeneration/approval/block, and launch writes an immutable row to `audit_logs` with server timestamps. `UPDATE`, `DELETE`, and `TRUNCATE` are explicitly revoked from `anon` and `authenticated`.

---

## Testing

```bash
npm test
```

The Vitest suite covers **51 automated tests** across 5 test files (`tests/recommendation-engine.test.ts`, `tests/validation.test.ts`, `tests/workflow-and-auth.test.ts`, `tests/generation-and-audit.test.ts`, `tests/reliability-and-groq.test.ts`):
- Deterministic 5-factor recommendation scoring (Online MBA, Undergraduate Open House, low budget, zero budget, urgent vs. extended lead times)
- Exact score-weighted paid budget allocation (zero hardcoded `$4,000` trigger, never exceeds budget, organic excluded from paid spend)
- Forecast range bands (`±15%`) and goal-gap diagnostics
- Google Search character limit enforcement (headline ≤ 30, description ≤ 90)
- Prohibited admission and career/outcome promise detection (plus false-positive check)
- Registration form email-consent presence & non-preselected validation
- Non-Google channels exempt from Google Ads limits
- Strict per-asset-type `structured_content` Zod validation on asset edits
- Safe non-destructive campaign/asset replacement (never deletes existing rows before replacement succeeds)
- Atomic launch RPC usage, compensating rollback on downstream DB failure, and duplicate-launch `409 Conflict`
- Role-based access control (`401` unauthenticated, `403` admissions advisor, allowed marketing user)
- Launch eligibility gating (pending assets, missing required assets, valid all-approved launch)
- Zod rejection of negative budgets/goals
- Offline template generation compliance across all 6 channels, landing page, and registration form
- Groq JSON fence stripping, missing key check, timeout enforcement, API failure handling, self-repair retry on overlong Google headline, and accurate `fallbackUsed` reporting
- Server-timestamped audit log record generation

---

## Deployment (Vercel + Supabase)

1. Apply [`supabase/migrations/0001_initial_schema.sql`](supabase/migrations/0001_initial_schema.sql) in your Supabase project.
2. Push this repository to GitHub and import it into Vercel.
3. Configure environment variables in Vercel Project Settings (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `TEXT_GENERATION_PROVIDER`, optional `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_BASE_URL`, `NEXT_PUBLIC_APP_URL`).
4. Add your Vercel production URL to Supabase Auth Redirect URLs.
5. Run `npm run seed` once locally (pointing at the hosted Supabase project) to provision the two demo users.

---

## Future Improvements

- Real ad-platform OAuth integrations (Meta Marketing API, Google Ads API, LinkedIn Campaign Manager)
- Automated multi-variant A/B testing for generated ad copy
- Live conversion webhook ingestion for actual CPA/CPR tracking
- Richer drag-and-drop registration form builder and hosted public landing page routes
- Rate limiting via Redis / Upstash and distributed observability

---

## AI Coding Tools Disclosure

This project was developed with assistance from **Antigravity** (AI coding assistant) for scaffolding, modular code authoring, test authoring, and documentation drafting. Every architectural decision, security boundary, validation rule, and test case has been structured to be clean, readable, and fully explainable during technical review.
