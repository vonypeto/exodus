# syntax=docker/dockerfile:1.7
#
# One Dockerfile for every image, built from the repository root:
#   docker build --target service   --build-arg APP=auth    -t exodus/auth .
#   docker build --target service   --build-arg APP=account -t exodus/account .
#   docker build --target service   --build-arg APP=report  -t exodus/report .
#   docker build --target migration                        -t exodus/migration .
#   docker build --target web                               -t exodus/web .
# Dependencies come from pnpm-lock.yaml (reproducible); the bundles are built inside the image.

ARG NODE_IMAGE=node:24-alpine

FROM ${NODE_IMAGE} AS base
# CI=true: pnpm never waits for a terminal prompt (e.g. before replacing node_modules).
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable
WORKDIR /repo

# Download every package in the lockfile; this layer only changes when the lockfile does.
# package.json comes too: its `packageManager` field pins the pnpm version corepack runs.
FROM base AS fetch
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm fetch

# Install offline from the fetched store, then build the three service bundles (auth, account, report).
FROM fetch AS build
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --offline --frozen-lockfile --ignore-scripts
RUN pnpm nx run-many -t build -p @exodus/auth @exodus/account @exodus/report --skip-nx-cache

# Runtime dependencies only (same lockfile, dev dependencies removed).
FROM build AS prod-deps
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --offline --frozen-lockfile --ignore-scripts --prod

# A service image: `--mode app | asyncevent | projection --projections <id>`.
FROM ${NODE_IMAGE} AS service
ARG APP
ENV NODE_ENV=production
WORKDIR /app
COPY --from=prod-deps /repo/node_modules ./node_modules
COPY --from=build /repo/dist/${APP}/ ./
# The readiness file (`./health`) is written here at startup, so the app user owns /app.
RUN chown node:node /app
USER node
ENTRYPOINT ["node", "--enable-source-maps", "main.js"]
CMD ["--mode", "app"]

# The web app: static files built by Vite, served by nginx (non-root, port 8080), which also
# forwards /api/auth, /api/account and /api/report to the services and writes /config.json from env.
FROM build AS web-build
RUN pnpm nx build @exodus/web --skip-nx-cache

FROM nginxinc/nginx-unprivileged:stable-alpine AS web
ENV AUTH_URL=http://auth ACCOUNT_URL=http://account \
    REPORT_URL=http://report FEATURE_FLAGS=""
COPY apps/web/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=web-build /repo/dist/web/ /usr/share/nginx/html/
# Kubernetes runs it as uid 1000 (see the Helm library chart): let that user render the config.
USER root
RUN chown -R 1000:1000 /etc/nginx/conf.d /usr/share/nginx/html
USER 1000
EXPOSE 8080

# Runs the timestamped migrations (TypeScript via @swc-node/register) and exits.
FROM build AS migration
ENV NODE_ENV=production
USER node
ENTRYPOINT ["node", "-r", "@swc-node/register", "apps/migration/src/main.ts"]
CMD ["up", "--driver", "mongo"]
