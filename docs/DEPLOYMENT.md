# Deployment Guide

Recommended topology — each piece has a generous free tier:

| Component | Service |
| --- | --- |
| Frontend | **Vercel** |
| Backend API | **Railway** |
| PostgreSQL | **Supabase** |
| Redis | **Upstash** |

## 1. Database — Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Project Settings → Database → copy the **connection string** (URI). Use the
   *session pooler* variant for Prisma:

```
postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
```

3. Keep it for the API's `DATABASE_URL`.

## 2. Redis — Upstash

1. Create a database at [upstash.com](https://upstash.com).
2. Copy the **Redis URL** (`rediss://default:<password>@<host>:6379`) → `REDIS_URL`.

## 3. Backend — Railway

1. New project → **Deploy from GitHub repo**.
2. Settings:
   - **Root directory**: `/` (the Dockerfile references the monorepo root)
   - **Dockerfile path**: `apps/api/Dockerfile`
3. Environment variables:

```
DATABASE_URL=<supabase url>
REDIS_URL=<upstash url>
JWT_ACCESS_SECRET=<openssl rand -base64 48>
JWT_REFRESH_SECRET=<openssl rand -base64 48>
API_URL=https://<your-api>.up.railway.app
WEB_URL=https://<your-app>.vercel.app
GOOGLE_CLIENT_ID=…       GOOGLE_CLIENT_SECRET=…
GITHUB_CLIENT_ID=…       GITHUB_CLIENT_SECRET=…
CLOUDINARY_CLOUD_NAME=…  CLOUDINARY_API_KEY=…  CLOUDINARY_API_SECRET=…
RESEND_API_KEY=…
MAIL_FROM=DevFlow AI <noreply@yourdomain.com>
AI_PROVIDER=openai
OPENAI_API_KEY=…
```

4. Deploy. The container runs `prisma migrate deploy` on boot, so migrations apply
   automatically. Health check path: `/health`.
5. To seed production (optional): run `npx prisma db seed` from a Railway shell.

> **Websockets**: Railway supports websockets natively — no extra config for Socket.io.
> If you later scale to multiple API replicas, add the Socket.io Redis adapter so rooms
> span instances.

## 4. Frontend — Vercel

1. Import the repository at [vercel.com](https://vercel.com).
2. Settings:
   - **Root directory**: `apps/web`
   - Framework preset: Next.js (auto-detected); Vercel handles pnpm workspaces automatically.
3. Environment variable:

```
NEXT_PUBLIC_API_URL=https://<your-api>.up.railway.app
```

4. Deploy.

## 5. Update OAuth callback URLs

Point the production OAuth apps at the deployed API:

- Google: `https://<your-api>.up.railway.app/api/v1/auth/google/callback`
- GitHub: `https://<your-api>.up.railway.app/api/v1/auth/github/callback`

## 6. Post-deploy checklist

- [ ] `https://<api>/health` returns `{"status":"ok"}`
- [ ] `https://<api>/api/docs` renders Swagger
- [ ] Register with email → verification email arrives (Resend)
- [ ] Google & GitHub sign-in round-trip back to `WEB_URL/auth/callback`
- [ ] File upload works (Cloudinary)
- [ ] AI assistant generates content (OpenAI/Gemini key)
- [ ] Realtime: open the same board in two browsers, drag a card

## Scaling notes (100k users)

- **API**: stateless — scale replicas horizontally behind Railway/any LB. Add
  `@socket.io/redis-adapter` (Upstash) so websocket rooms work across replicas.
- **Database**: Supabase connection pooler (PgBouncer) in transaction mode + Prisma
  `connection_limit`; move heavy analytics to materialized views refreshed on a schedule.
- **Caching**: analytics and GitHub responses are already Redis-cached with short TTLs;
  raise TTLs and add HTTP `Cache-Control` for read-mostly endpoints.
- **Files**: Cloudinary offloads all media bandwidth from the API.
- **Email**: Resend queues transactional sends; deadline crons batch notifications.
