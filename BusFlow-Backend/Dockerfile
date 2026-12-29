FROM node:20-alpine AS base

ENV NODE_OPTIONS="--dns-result-order=ipv4first"

RUN apk add --no-cache openssl libc6-compat postgresql16-client

WORKDIR /app

FROM base AS development

COPY package.json ./
RUN npm install --no-audit --no-fund

COPY tsconfig.json nest-cli.json ./
COPY prisma ./prisma
RUN npx prisma generate

COPY src ./src
COPY test ./test

EXPOSE 4000

CMD ["sh", "-c", "npx prisma generate && npm run start:dev"]

FROM development AS builder

RUN npm run build && test -f /app/dist/main.js

FROM base AS production

ENV NODE_ENV=production

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/dist ./dist

EXPOSE 4000

# QA-034: Migrations are executed via gated preflight->migrate step BEFORE rolling out API replicas
CMD ["node", "dist/main.js"]
