# Installation Guide

## Prerequisites

- **Node.js ≥ 20** (22 recommended)
- **pnpm 10** — `corepack enable`
- **PostgreSQL 16** and **Redis 7** — natively or via Docker
- Optional accounts for full functionality: Cloudinary, Resend, OpenAI (or Gemini), Google/GitHub OAuth apps

## Option A — Docker (one command)

```bash
docker compose up
```

This builds and starts Postgres, Redis, the API (migrations apply automatically on boot)
and the web app. Open http://localhost:3000.

To seed demo data into the Docker database:

```bash
docker compose exec api npx prisma db seed
```

## Option B — Local development

### 1. Install dependencies

```bash
corepack enable
pnpm install
```

### 2. Start databases

```bash
# with Docker:
docker run -d --name devflow-pg -e POSTGRES_USER=devflow -e POSTGRES_PASSWORD=devflow \
  -e POSTGRES_DB=devflow -p 5432:5432 postgres:16-alpine
docker run -d --name devflow-redis -p 6379:6379 redis:7-alpine
```

### 3. Configure the API

```bash
cd apps/api
cp .env.example .env
```

The defaults work with the databases above. Reference for every variable:

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | ✅ | Postgres connection string |
| `REDIS_URL` | – | Enables caching; omit to run without Redis |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | ✅ in prod | Token signing secrets |
| `JWT_ACCESS_TTL` / `JWT_REFRESH_TTL_DAYS` | – | Token lifetimes (default 15m / 30 days) |
| `API_URL` / `WEB_URL` | ✅ | Public URLs (OAuth callbacks, CORS, email links) |
| `GOOGLE_CLIENT_ID/SECRET` | – | Google OAuth sign-in |
| `GITHUB_CLIENT_ID/SECRET` | – | GitHub OAuth sign-in + repo integration |
| `CLOUDINARY_*` | – | File & avatar uploads |
| `RESEND_API_KEY`, `MAIL_FROM` | – | Transactional email (logs to console if unset) |
| `AI_PROVIDER` | – | `openai` (default) or `gemini` |
| `OPENAI_API_KEY` / `GEMINI_API_KEY` | – | AI assistant |

### 4. Create the schema and seed

```bash
pnpm prisma:migrate:dev
pnpm prisma:seed
```

Seeded users (password `Password123`): `admin@devflow.ai` (platform admin),
`ada@devflow.ai`, `linus@devflow.ai`.

### 5. Configure the web app

```bash
cd ../web
cp .env.example .env      # NEXT_PUBLIC_API_URL=http://localhost:4000
```

### 6. Run

```bash
cd ../..
pnpm dev                  # API on :4000, web on :3000
```

## OAuth application setup

### GitHub

1. GitHub → Settings → Developer settings → **New OAuth App**
2. Homepage URL: `http://localhost:3000`
3. Callback URL: `http://localhost:4000/api/v1/auth/github/callback`
4. Copy client id/secret into `apps/api/.env`

GitHub sign-in requests `repo` scope, which also powers the repository integration
(commits, PRs, issues, contribution graph).

### Google

1. [Google Cloud Console](https://console.cloud.google.com) → APIs & Services → Credentials → **OAuth client ID** (Web application)
2. Authorized redirect URI: `http://localhost:4000/api/v1/auth/google/callback`
3. Copy client id/secret into `apps/api/.env`

## Running tests

```bash
pnpm --filter @devflow/api test         # unit
pnpm --filter @devflow/api test:e2e     # integration (no DB needed)
pnpm --filter @devflow/web exec playwright install chromium   # once
pnpm --filter @devflow/web test:e2e     # browser smoke tests
```

## Troubleshooting

- **`Cannot reach the server`** toast in the web app → the API is not running on
  `NEXT_PUBLIC_API_URL`.
- **Prisma `P1001`** → Postgres is not reachable; check `DATABASE_URL`.
- **Uploads fail with "File storage is not configured"** → set the three `CLOUDINARY_*` vars.
- **Emails not arriving** → without `RESEND_API_KEY` emails are logged to the API console
  (look for `[mail:dev]` lines containing the verification/reset links).
