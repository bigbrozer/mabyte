# Build the single-file app (dist/index.html), then serve it with Caddy.
# NODE_VERSION comes from .tool-versions, CADDY_VERSION from metadata.env (see docker-bake.hcl).
ARG NODE_VERSION="26"
ARG CADDY_VERSION="2"

# Debian-based on purpose: the lockfile pins glibc builds of the Tailwind and lightningcss binaries.
FROM node:${NODE_VERSION}-slim AS build

WORKDIR /src

COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
  npm ci --no-audit --no-fund

COPY vite.config.js ./
COPY src ./src
RUN npm run build

FROM caddy:${CADDY_VERSION}-alpine

LABEL org.opencontainers.image.title="mabyte" \
  org.opencontainers.image.description="Map your bytes from tree's JSON files"

# Caddy writes nothing at runtime (no admin API, no TLS, no autosave), but give it a writable home anyway.
ENV XDG_CONFIG_HOME="/tmp/caddy/config" \
  XDG_DATA_HOME="/tmp/caddy/data"

COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/dist/index.html /srv/index.html

USER 65534:65534

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD ["wget", "-q", "--spider", "http://127.0.0.1:8080/"]
