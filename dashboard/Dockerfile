FROM node:20-slim AS base

# Install dependencies only when needed
FROM base AS deps
# Install system dependencies for native modules
RUN apt-get update && apt-get install -y --no-install-recommends \
  python3 \
  make \
  g++ \
  curl \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install dependencies based on the preferred package manager
COPY package*.json ./
# Install ALL dependencies (including devDependencies) for build
RUN npm ci

# Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Build-time environment variables for Next.js
ENV NEXT_TELEMETRY_DISABLED=1
# Note: No NEXT_PUBLIC_* vars needed - we read process.env at request time in Server Components

RUN npm run build

# Production image, copy all the files and run next
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000

RUN groupadd --system --gid 1001 nodejs
RUN useradd --system --uid 1001 nextjs

# Copy necessary files for standalone build
COPY --from=builder /app/public ./public

# Set the correct permission for prerender cache
RUN mkdir .next
RUN chown nextjs:nodejs .next

# Automatically leverage output traces to reduce image size
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

ENV HOSTNAME="0.0.0.0"

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/ui', (r) => process.exit(r.statusCode === 200 ? 0 : 1))"

# Start server - runtime config is served by API route
CMD ["node", "server.js"]
