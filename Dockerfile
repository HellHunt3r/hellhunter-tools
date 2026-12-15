# ── Node, and nothing else ──────────────────────────────────────
# The build below starts from it, and compose.dev.yml runs npm in it during
# development, so both use the same pinned image.
FROM docker.io/library/node:22.24.0-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS node
WORKDIR /app

# ── Stage 1: build the static site ──────────────────────────────
FROM node AS builder
# .npmrc goes in with the package files: it switches install scripts off.
COPY package*.json .npmrc ./
RUN npm ci
COPY . .
# The commit the site is built from, shown in the footer. There is no .git
# folder in the build context, so it comes in as an argument:
#   docker build --build-arg BUILD_COMMIT=$(git rev-parse HEAD) .
ARG BUILD_COMMIT=""
ENV BUILD_COMMIT=$BUILD_COMMIT
RUN npm run build

# ── Stage 2: serve it ───────────────────────────────────────────
FROM docker.io/library/nginx:1.30.9-alpine@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce

# Security fixes for the base image's packages that came out after it was
# built (the image scan fails on a high or critical finding with a fix).
# Docker would keep this step's result for as long as the lines above it stay
# the same, and an image built weeks later would have the packages of the
# first day. So the day's date comes in as an argument: a new date runs the
# step again, and the stage above stays cached. The date stays in the image,
# where a running container can be asked for it:
#   docker build --build-arg OS_UPDATES_DATE=$(date -u +%F) .
#   docker compose exec tools cat /etc/os-updates-date
# Without the argument the file is empty, which scripts/verify.sh refuses.
ARG OS_UPDATES_DATE=""
RUN printf '%s\n' "$OS_UPDATES_DATE" > /etc/os-updates-date \
 && apk upgrade --no-cache \
 && adduser -D -H -u 1001 appuser \
 && rm /etc/nginx/conf.d/default.conf

COPY nginx/nginx.conf /etc/nginx/nginx.conf
COPY nginx/site.conf /etc/nginx/conf.d/site.conf
COPY nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=builder /app/dist /usr/share/nginx/html

# Not root, and nothing in the image is writable for this user: nginx keeps
# its pid file and temporary files in /tmp (nginx/nginx.conf), so the
# container runs with a read-only root filesystem and a tmpfs on /tmp.
USER appuser
EXPOSE 8080

# nginx directly, not the base image's entrypoint: its start scripts edit
# the configuration, and there is nothing to configure at start.
ENTRYPOINT ["nginx", "-g", "daemon off;"]
