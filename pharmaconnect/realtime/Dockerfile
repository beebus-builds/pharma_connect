FROM node:20-alpine AS base
WORKDIR /app

# Build context is the pharmaconnect/ root (see render.yaml dockerContext) so this
# image can share the Prisma schema without copying files from outside the context.
COPY realtime/package.json realtime/package-lock.json* ./
COPY prisma ./prisma
# --ignore-scripts: the package's postinstall (prisma generate --schema=../prisma/schema.prisma)
# assumes the repo layout and fails inside the flat /app image; the client is generated
# explicitly below instead, pinned to the schema's Prisma major version.
RUN npm ci --omit=dev --ignore-scripts || npm install --ignore-scripts
COPY realtime/ .
RUN npx prisma@5 generate
RUN npm run build
EXPOSE 3001
CMD ["node", "dist/server.js"]
