# ── Build stage ──────────────────────────────────────────────
FROM node:22-alpine AS builder
RUN corepack enable
WORKDIR /app

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter @devflow/api...

COPY apps/api apps/api
RUN pnpm --filter @devflow/api exec prisma generate \
 && pnpm --filter @devflow/api build

# ── Runtime stage ────────────────────────────────────────────
FROM node:22-alpine AS runner
RUN corepack enable && apk add --no-cache curl
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/api/prisma ./apps/api/prisma
COPY --from=builder /app/apps/api/package.json ./apps/api/

WORKDIR /app/apps/api
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
  CMD curl -sf http://localhost:4000/health || exit 1

# Apply migrations then boot — safe to run repeatedly (deploy is idempotent).
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
