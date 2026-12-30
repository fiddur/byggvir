FROM node:24-alpine AS builder

RUN corepack enable
WORKDIR /app

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/
COPY apps/backend/package.json apps/backend/

RUN pnpm install --frozen-lockfile --ignore-scripts

COPY packages/shared/ packages/shared/
COPY apps/web/ apps/web/

RUN pnpm --filter byggvir-web build

FROM node:24-alpine

RUN corepack enable
WORKDIR /app

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/backend/package.json apps/backend/

RUN pnpm install --frozen-lockfile --prod --ignore-scripts \
 && rm -rf /root/.cache

COPY packages/shared/src packages/shared/src
COPY apps/backend/src apps/backend/src
COPY apps/backend/drizzle apps/backend/drizzle
COPY apps/backend/tsconfig.json apps/backend/
COPY --from=builder /app/apps/web/dist ./apps/web/dist
COPY apk apk
COPY LICENSE ./

RUN mkdir -p /data && chown node:node /data
VOLUME /data

USER node

ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data \
    WEB_DIST=/app/apps/web/dist

ARG BUILD_SHA=unknown
ARG BYGGVIR_VERSION=
ARG APK_ID=
ENV BUILD_SHA=${BUILD_SHA} \
    BYGGVIR_VERSION=${BYGGVIR_VERSION} \
    APK_ID=${APK_ID}

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/api/health" || exit 1

WORKDIR /app/apps/backend
CMD ["node", "src/server.ts"]
