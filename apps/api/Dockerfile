# syntax=docker/dockerfile:1
# The API image, which also serves the site and the web app. Build it from the repository root:
#   docker build -f apps/api/Dockerfile --build-arg VITE_OPENPANEL_API_URL=... \
#     --build-arg COMMIT_SHA="$(git rev-parse HEAD)" .
#
# Nothing compiles to dist: Node 24 strips the types of the workspace's .ts sources at run time.
# Node strips no types under node_modules, so the image keeps the workspace layout, where each
# workspace package is a symlink to its source, and never uses `pnpm deploy`.

FROM node:24.22.1-alpine AS base
# tini runs as the container's first process and forwards a stop signal to Node, which ends at once.
RUN apk add --no-cache tini
# A shared corepack home, so the non-root user runs the pnpm that root prepared, offline.
ENV COREPACK_HOME=/opt/corepack
RUN corepack enable && corepack prepare pnpm@10.13.1 --activate && chmod -R a+rX /opt/corepack
WORKDIR /repo

FROM base AS frontends
COPY pnpm-lock.yaml ./
# pnpm fetch reads each patch file the lockfile names.
COPY patches patches
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile --filter "@creator-analytics/web..." \
  --filter "@creator-analytics/site..."
ARG VITE_GLITCHTIP_DSN
ARG VITE_OPENPANEL_API_URL
# Without an API URL, the OpenPanel SDK sends to openpanel.dev's cloud (ADR 0007).
RUN test -n "$VITE_OPENPANEL_API_URL" \
  || { echo 'VITE_OPENPANEL_API_URL is not set: the site and the web app are never built without it' >&2; exit 1; }
RUN pnpm --filter @creator-analytics/web --filter @creator-analytics/site build

FROM base AS runtime
ENV NODE_ENV=production
COPY pnpm-lock.yaml ./
# pnpm fetch reads each patch file the lockfile names.
COPY patches patches
RUN pnpm fetch --prod
COPY . .
RUN pnpm install --offline --frozen-lockfile --prod --filter "@creator-analytics/api..."
# The commit the image is built from, which staging's account menu shows. The image holds no .git.
ARG COMMIT_SHA
RUN test -n "$COMMIT_SHA" \
  || { echo 'COMMIT_SHA is not set: pass the commit the image is built from' >&2; exit 1; }
ENV COMMIT_SHA=$COMMIT_SHA
COPY --from=frontends /repo/apps/web/dist apps/web/dist
COPY --from=frontends /repo/apps/site/dist apps/site/dist
USER node
EXPOSE 3000
# Runtime env: docs/deploy.md, "Dokploy", lists each variable, which ones go together, and what the
# API refuses to start on.
# The release step runs the migrations from this image with MIGRATION_DATABASE_URL:
#   pnpm --filter @creator-analytics/database migrate
ENTRYPOINT ["/sbin/tini", "-g", "--"]
# The package's own `start` command, run without pnpm, as the worker's image does (stillstats#882).
WORKDIR /repo/apps/api
CMD ["node", "src/server.ts"]
