FROM node:22-alpine AS build
WORKDIR /app
ENV DATABASE_URL=postgresql://meditrack:build-only@localhost:5432/meditrack?schema=public
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY frontend/package.json frontend/package.json
COPY backend/package.json backend/package.json
COPY shared/package.json shared/package.json
RUN pnpm install --frozen-lockfile --filter @meditrack/backend...

COPY backend backend
COPY shared shared
RUN pnpm --filter @meditrack/shared build \
    && pnpm --filter @meditrack/backend db:generate \
    && pnpm --filter @meditrack/backend build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache postgresql-client \
    && corepack enable \
    && mkdir -p /data/backups

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY frontend/package.json frontend/package.json
COPY backend/package.json backend/package.json
COPY shared/package.json shared/package.json
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/backend/node_modules backend/node_modules
COPY --from=build /app/shared/node_modules shared/node_modules
COPY --from=build /app/backend/dist backend/dist
COPY --from=build /app/backend/prisma backend/prisma
COPY --from=build /app/backend/prisma.config.ts backend/prisma.config.ts
COPY --from=build /app/shared/dist shared/dist

VOLUME ["/data/backups"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "pnpm --filter @meditrack/backend db:deploy && pnpm --filter @meditrack/backend start"]
