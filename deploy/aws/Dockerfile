# Sanchari website on the AWS Lightsail server (next to the self-hosted Supabase).
# Build context: a clean `git archive` of the repo (no .env files, no db-backup).
# The settings file is passed as a build secret so NEXT_PUBLIC_* values are built in
# and pages that read trips at build time can reach the database.

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN --mount=type=secret,id=siteenv,target=/app/.env.production \
    NODE_OPTIONS=--max-old-space-size=2560 npm run build
# Only what running the site needs (smaller image, quicker upload).
RUN npm prune --omit=dev --no-audit --no-fund && rm -rf .next/cache

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
# Whole built app (simple and safe: files read at run time stay where the code expects them).
COPY --from=build /app ./
RUN rm -f .env.production
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "-p", "3000", "-H", "0.0.0.0"]
