FROM node:20-alpine

RUN apk add --no-cache openssl libc6-compat

WORKDIR /app

COPY package.json ./
RUN npm install

COPY tsconfig.json nest-cli.json ./
COPY prisma ./prisma
RUN npx prisma generate

COPY src ./src
COPY test ./test

EXPOSE 4000

CMD ["sh", "-c", "npx prisma generate && npm run start:dev"]
