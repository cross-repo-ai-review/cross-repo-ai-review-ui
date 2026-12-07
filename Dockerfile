# syntax=docker/dockerfile:1

# The admin UI as a static build behind nginx. The same nginx sends /api and /auth to the hub, so the
# browser sees one address for the page and the API: the session cookie and the hub's CSRF check
# (Origin must equal the hub's PUBLIC_URL) need that.
#   docker build -t cross-repo-ai-review-ui .
#   docker run --rm -p 8080:8080 -e HUB_UPSTREAM=http://host.docker.internal:3000 cross-repo-ai-review-ui
# It also runs with a read-only root, as the backend's Compose file runs its containers: nginx writes
# its pid and temporary files to /tmp, and its start-up script writes the config it makes from the
# template into /etc/nginx/conf.d, so both are given an in-memory folder owned by the nginx user:
#   docker run --rm --read-only --tmpfs /tmp --tmpfs /etc/nginx/conf.d:uid=101,gid=101,mode=0755 ...
# The hub's PUBLIC_URL must be the address people type for THIS server, not the hub's own.

FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    SKIP_INSTALL_SIMPLE_GIT_HOOKS=1
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Install scripts stay off: the git hook installer needs git, and nothing here needs a script.
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY tsconfig.json vite.config.ts vitest.groups.ts index.html ./
COPY public ./public
COPY src ./src
# The type check is its own gate (`pnpm typecheck`), so the image only bundles.
RUN pnpm exec vite build

FROM nginxinc/nginx-unprivileged:1.30.6-alpine-slim@sha256:5d8bb9437d74a600ec5dbf90c035451c724dc33eac8d3a71078f6f8612c345f6 AS runtime
# `apk upgrade` first: the base image is pinned by digest, but Alpine publishes fixes for nginx, musl,
# OpenSSL and busybox before the nginx image is rebuilt, and the image scan fails on a HIGH or
# CRITICAL finding that has a fix. Once the base image carries them, the upgrade changes nothing.
# It needs root; the image goes back to the unprivileged user (uid 101) straight after.
USER root
# nginx is pinned in the base image's package list (nginx=<version>), so it is named to move it too.
RUN apk upgrade --no-cache && apk add --no-cache --upgrade nginx
USER 101
# Where the hub is, as the proxy reaches it. In the backend's Compose file this is `http://hub:3000`.
ENV HUB_UPSTREAM=http://hub:3000
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
# Runs as the unprivileged `nginx` user (uid 101) and listens on 8080, so nothing needs root.
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=5s --retries=5 --start-period=5s \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
