# ── Stage 1: build the static site ──────────────────────────────
FROM docker.io/library/node:22.23.5-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# The commit the site is built from, shown in the footer. There is no .git
# folder in the build context, so it comes in as an argument:
#   docker build --build-arg BUILD_COMMIT=$(git rev-parse HEAD) .
ARG BUILD_COMMIT=""
ENV BUILD_COMMIT=$BUILD_COMMIT
RUN npm run build

# ── Stage 2: serve it ───────────────────────────────────────────
FROM docker.io/library/nginx:1.30.7-alpine@sha256:caf4e1e032a20f9c3c5e28fc7f25ffd768ad8677b4975c54193075997b3a97e3

# Security fixes for the base image's packages that came out after it was
# built (the image scan fails on a high or critical finding with a fix).
RUN apk upgrade --no-cache \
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
