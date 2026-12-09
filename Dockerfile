FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /app

# Install all dependencies (cached while the lockfile is unchanged).
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

# Build the standalone Next.js server.
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

# Minimal runtime for the migration script (drizzle-orm + postgres only).
FROM base AS migrator
WORKDIR /migrator
COPY package.json /tmp/app-package.json
RUN echo '{"private":true}' > package.json && \
    npm install --omit=dev --ignore-scripts --no-audit --no-fund \
      "drizzle-orm@$(node -p "require('/tmp/app-package.json').dependencies['drizzle-orm']")" \
      "postgres@$(node -p "require('/tmp/app-package.json').dependencies.postgres")"

FROM node:22-alpine AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 \
    MIGRATIONS_DIR=/app/migrations
WORKDIR /app
RUN addgroup -S -g 1001 padel && adduser -S -u 1001 -G padel padel

COPY --from=build --chown=padel:padel /app/.next/standalone ./
COPY --from=build --chown=padel:padel /app/.next/static ./.next/static
COPY --from=build --chown=padel:padel /app/public ./public
COPY --chown=padel:padel src/db/migrations ./migrations
COPY --from=migrator --chown=padel:padel /migrator/node_modules ./migrator/node_modules
COPY --chown=padel:padel scripts/migrate.mjs ./migrator/migrate.mjs
COPY --chown=padel:padel docker-entrypoint.sh ./docker-entrypoint.sh

USER padel
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
ENTRYPOINT ["/bin/sh", "/app/docker-entrypoint.sh"]
