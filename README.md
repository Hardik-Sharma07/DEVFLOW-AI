<div align="center">

# ⚡ DevFlow AI

**AI-Powered Project Management Platform for Developers**

Manage projects, tasks, teams and GitHub repositories while AI automates planning,
documentation, sprint creation and project insights.

[Features](#-features) · [Tech Stack](#-tech-stack) · [Quick Start](#-quick-start) ·
[Architecture](#-architecture) · [Docs](./docs)

</div>

---

## ✨ Features

| Area | Highlights |
| --- | --- |
| **Kanban board** | Linear-grade drag & drop (dnd-kit), fractional ordering, optimistic updates, realtime sync |
| **AI assistant** | 14 capabilities: project plans, sprints (applied to the board in one click), READMEs, docs, changelogs, summaries, meeting notes, priority triage, completion estimates, delay prediction, Q&A, test cases, commit messages, release notes |
| **Auth** | Email + password (bcrypt), email verification, password reset, Google & GitHub OAuth, JWT access tokens with rotating hashed refresh tokens, role-based permissions |
| **Projects** | Templates, tags, priorities, statuses, deadlines, favorites, archive, search/filter/sort, granular member roles (owner/admin/member/viewer), email invitations |
| **Tasks** | Markdown descriptions, subtasks, labels, attachments, comments with @mentions, activity history, due dates, estimates |
| **Realtime** | Socket.io: live board updates, notifications, team chat with typing indicators, seen status, emoji reactions, online presence |
| **GitHub** | OAuth connect, repository linking, commits, pull requests, issues, 52-week contribution graph |
| **Analytics** | Tasks completed/pending/overdue, weekly & monthly activity, burn-down, velocity, team productivity, project completion, AI insights |
| **Files** | Cloudinary uploads — images, PDF, ZIP, video with previews (25 MB limit) |
| **Search** | Global ⌘K palette across projects, tasks, comments and people |
| **Admin** | User & project management, role/permission control, platform logs and growth analytics |

## 🛠 Tech Stack

**Frontend** — Next.js 15 (App Router), React 19, TypeScript, TailwindCSS, shadcn/ui,
Framer Motion, TanStack Query, Zustand, React Hook Form + Zod, dnd-kit, Recharts, Socket.io client

**Backend** — NestJS 11, TypeScript, Prisma 6, PostgreSQL, Redis (ioredis), Socket.io,
Passport (JWT + Google + GitHub), Cloudinary, Resend, OpenAI (Gemini swappable via `AI_PROVIDER`)

**Infra** — Docker + docker-compose, GitHub Actions CI, Swagger/OpenAPI at `/api/docs`

## 🚀 Quick Start

### One command (Docker)

```bash
git clone <repo-url> devflow-ai && cd devflow-ai
docker compose up
```

- Web → http://localhost:3000
- API → http://localhost:4000 (Swagger at `/api/docs`)

### Local development

```bash
corepack enable                       # pnpm
pnpm install

# Start Postgres + Redis (Docker or native), then:
cd apps/api
cp .env.example .env                  # defaults work for local Postgres/Redis
pnpm prisma:migrate:dev               # create schema
pnpm prisma:seed                      # demo data + users

cd ../.. && pnpm dev                  # API :4000 + Web :3000
```

Seeded logins (password `Password123`): `admin@devflow.ai` (admin), `ada@devflow.ai`, `linus@devflow.ai`.

Full setup, environment variables and OAuth app configuration: **[docs/INSTALLATION.md](docs/INSTALLATION.md)**.

## 🏗 Architecture

```
devflow-ai/
├── apps/
│   ├── api/                    # NestJS REST + Socket.io
│   │   ├── prisma/             # Schema, migrations, seed
│   │   └── src/
│   │       ├── common/         # Guards, decorators, filters, pagination
│   │       ├── config/         # Typed env config + boot validation
│   │       └── modules/        # auth · users · projects · tasks · comments ·
│   │                           # chat · notifications · files · github · ai ·
│   │                           # analytics · search · admin · realtime ·
│   │                           # activity · mail · redis
│   └── web/                    # Next.js 15 App Router
│       └── src/
│           ├── app/            # Routes (marketing, auth, dashboard)
│           ├── components/     # shadcn/ui + shared primitives
│           ├── features/       # Feature modules (kanban, chat, ai, …)
│           ├── hooks/ lib/ services/ store/ types/
├── docs/                       # Installation, deployment, API docs
├── docker-compose.yml          # One-command stack
└── .github/workflows/ci.yml    # Lint · test · build · e2e
```

### Key design decisions

- **Secure by default** — a global JWT guard protects every route; public endpoints opt out
  explicitly with `@Public()`. Refresh tokens rotate on every use and are stored hashed.
- **Fractional kanban ordering** — each task holds a float `position`; a drop between two cards
  writes one row (midpoint), giving O(1) reorders under concurrent editing.
- **Thin realtime layer** — one Socket.io gateway with `user:{id}` and `project:{id}` rooms.
  Domain services emit through it; no business logic lives in the transport.
- **Provider-agnostic AI** — the app depends on an `AiProvider` interface; OpenAI and Gemini
  implementations ship built-in and swap via `AI_PROVIDER=openai|gemini`.
- **Graceful degradation** — Redis, Cloudinary, Resend and AI keys are optional in development;
  features disable cleanly (emails log to console, caching no-ops) instead of crashing.
- **Read-time analytics with caching** — dashboards compute from the normalized schema and
  cache in Redis for 60s; the REST contract stays stable if aggregates later move to
  materialized views at higher scale.

## 🧪 Testing

```bash
pnpm --filter @devflow/api test        # unit tests (auth, notifications, AI)
pnpm --filter @devflow/api test:e2e    # integration tests (real app, stubbed DB)
pnpm --filter @devflow/web test:e2e    # Playwright browser smoke tests
```

## 📚 Documentation

- [Installation guide](docs/INSTALLATION.md)
- [Deployment guide](docs/DEPLOYMENT.md) — Vercel · Railway · Supabase · Upstash
- [API reference](docs/API.md) — plus live Swagger at `/api/docs`

## 📄 License

MIT
