# ============================================================================
# Stage 1: Build TypeScript Express Server & Vite React Frontend
# Supports both linux/amd64 (x86_64) and linux/arm64 (Oracle Cloud Ampere A1)
# ============================================================================
FROM node:22-bookworm-slim AS builder

WORKDIR /app

# Install all dependencies (including build toolchain) from lockfile
COPY package.json package-lock.json ./
RUN npm ci

# Copy application source and configuration
COPY index.html tsconfig.json tsconfig.server.json vite.config.ts ./
COPY public ./public
COPY src ./src

# Compile server (dist-server/) and bundle React client (dist/)
RUN npm run build

# Strip devDependencies so only production runtime packages remain
RUN npm prune --omit=dev

# ============================================================================
# Stage 2: Lean Production Runtime (Node.js 22 with built-in node:sqlite)
# ============================================================================
FROM node:22-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    DONORBUILDER_DATA_DIR=/app/data \
    DONORBUILDER_DB_PATH=/app/data/donorbuilder.sqlite

# Copy production dependencies and compiled artifacts from builder
COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --from=builder --chown=node:node /app/dist-server ./dist-server
COPY --from=builder --chown=node:node /app/public ./public
COPY --chown=node:node data/createdb ./data/createdb

# Prepare persistent data directory
RUN mkdir -p /app/data/images && chown -R node:node /app/data

EXPOSE 3000

# Container healthcheck against the lightweight public status endpoint
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/admin/status').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Ensure mounted /app/data volume is writable by UID 1000 (node), then drop root privileges
CMD ["sh", "-c", "mkdir -p \"$DONORBUILDER_DATA_DIR/images\" && chown -R node:node \"$DONORBUILDER_DATA_DIR\" && exec setpriv --reuid=node --regid=node --init-groups node dist-server/server/index.js"]
