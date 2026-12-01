# ============================================
# Stage 1: Dependencies
# ============================================
FROM node:22-alpine AS deps
WORKDIR /app

RUN apk add --no-cache openssl libc6-compat

COPY package.json package-lock.json ./
RUN npm ci --include=dev

# ============================================
# Stage 2: Builder
# ============================================
FROM node:22-alpine AS builder
WORKDIR /app

RUN apk add --no-cache openssl libc6-compat

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Placeholder non-sensitif agar evaluasi statis Next.js & Prisma generate berjalan saat build
ARG DATABASE_URL="postgresql://placeholder:placeholder@localhost:5432/placeholder?schema=public"
ARG BETTER_AUTH_SECRET="build-time-placeholder-secret-not-used-at-runtime"
ARG BETTER_AUTH_URL="http://localhost:3000"
ARG CRON_SECRET="build-time-placeholder-cron"
ARG PAYOUT_ENCRYPTION_KEY="0000000000000000000000000000000000000000000000000000000000000000"
ARG ESCROW_ENABLED="false"
ARG PLATFORM_FEE_PERCENT="0"
ARG ALLOW_COUNTER_OFFER="false"

ENV DATABASE_URL=$DATABASE_URL \
    BETTER_AUTH_SECRET=$BETTER_AUTH_SECRET \
    BETTER_AUTH_URL=$BETTER_AUTH_URL \
    CRON_SECRET=$CRON_SECRET \
    PAYOUT_ENCRYPTION_KEY=$PAYOUT_ENCRYPTION_KEY \
    ESCROW_ENABLED=$ESCROW_ENABLED \
    PLATFORM_FEE_PERCENT=$PLATFORM_FEE_PERCENT \
    ALLOW_COUNTER_OFFER=$ALLOW_COUNTER_OFFER

RUN npx prisma generate
RUN npm run build

# ============================================
# Stage 3: Production Runner
# ============================================
FROM node:22-alpine AS runner
WORKDIR /app

RUN apk add --no-cache openssl wget

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Non-root user untuk keamanan container
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# Direktori storage persisten dengan izin tulis user nextjs
RUN mkdir -p /app/storage/quarantine /app/storage/media && \
    chown -R nextjs:nodejs /app/storage

# Salin output standalone Next.js, static assets, public, prisma, dan node_modules untuk migrasi
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules

USER nextjs

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/health || exit 1

CMD ["sh", "-c", "npx prisma migrate deploy && node server.js"]
