FROM node:20-alpine

ENV NODE_OPTIONS="--dns-result-order=ipv4first"

RUN apk add --no-cache openssl libc6-compat postgresql16-client

WORKDIR /app

COPY package.json ./
RUN npm install --no-audit --no-fund

COPY tsconfig.json nest-cli.json ./
COPY prisma ./prisma
RUN npx prisma generate

COPY src ./src
COPY test ./test

EXPOSE 4000

CMD ["sh", "-c", "npx prisma generate && npm run start:dev"]
