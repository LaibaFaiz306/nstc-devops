# Application tier: Node.js REST API (multi-stage build, runs as non-root)
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

FROM node:24-alpine
LABEL org.opencontainers.image.title="nstc-backend" \
      org.opencontainers.image.description="NSTC exam registration - REST API"
ENV NODE_ENV=production PORT=3000
# Apply OS security fixes released after the base image was built (keeps Trivy green)
RUN apk upgrade --no-cache
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
USER 1000:1000
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "src/server.js"]
