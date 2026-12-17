# node:20-slim (Debian), not alpine: Prisma 5's engine detection fails on alpine and
# bakes an openssl-1.1 musl engine that cannot load against alpine's openssl 3.
FROM node:20-slim AS base
WORKDIR /app

# node:slim ships the libssl3 runtime library but not the openssl CLI, so Prisma's
# version detection fails and defaults to an openssl-1.1 engine that cannot load.
# Install the CLI so `prisma generate` picks debian-openssl-3.0.x.
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*

# Build context is the pharmaconnect/ root (see render.yaml dockerContext) so this
# image can share the Prisma schema without copying files from outside the context.
COPY realtime/package.json realtime/package-lock.json* ./
COPY prisma ./prisma

# Full install (incl. dev deps: typescript for `npm run build`, prisma CLI for
# generate) straight from the lockfile. --ignore-scripts skips the package's
# postinstall, whose --schema=../prisma/schema.prisma path assumes the repo layout
# and breaks inside the flat /app image; the client is generated explicitly below.
RUN npm ci --ignore-scripts || npm install --ignore-scripts

COPY realtime/ .

# Generate the Prisma client from the copied schema (local prisma@5 from the lockfile).
RUN npx prisma generate
RUN npm run build
RUN npm prune --omit=dev

FROM node:20-slim
WORKDIR /app
ENV NODE_ENV=production
# The Prisma client re-detects the platform at runtime; without the openssl CLI it
# defaults to an openssl-1.1 engine target that does not exist in this image.
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
COPY --from=base /app/node_modules ./node_modules
COPY --from=base /app/prisma ./prisma
COPY --from=base /app/dist ./dist
COPY --from=base /app/package.json ./package.json
EXPOSE 3001
CMD ["node", "dist/server.js"]