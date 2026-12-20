# Trippin as one image with two parts: the API (the default command) and the web
# server (node scripts/serve-frontend.cjs). GitHub builds it
# (.github/workflows/image.yml), never the server. Nothing secret goes in:
# settings are given when it starts, and the Android app lives in /data, outside it.
FROM node:24-bookworm-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/backend/package.json ./apps/backend/
COPY apps/frontend/package.json ./apps/frontend/

FROM base AS build
RUN npm ci --no-audit --no-fund
COPY apps/backend ./apps/backend
COPY apps/frontend ./apps/frontend
# Baked into the pages, so it is decided here and not when the container starts.
ARG VITE_API_BASE_URL
RUN test -n "$VITE_API_BASE_URL" && npm run build

FROM base AS packages
# npm puts a package here instead when another part wants a different version of it.
RUN npm ci --no-audit --no-fund --omit=dev --workspace apps/backend && mkdir -p apps/backend/node_modules

FROM node:24-bookworm-slim
ENV NODE_ENV=production RELEASES_DIR=/data/releases
WORKDIR /app
COPY --from=packages /app/node_modules ./node_modules
COPY --from=packages /app/apps/backend/node_modules ./apps/backend/node_modules
COPY --from=build /app/apps/backend/dist ./apps/backend/dist
COPY --from=build /app/apps/frontend/dist ./apps/frontend/dist
COPY apps/backend/package.json ./apps/backend/
COPY scripts/serve-frontend.cjs ./scripts/
CMD ["node", "--enable-source-maps", "apps/backend/dist/index.js"]
