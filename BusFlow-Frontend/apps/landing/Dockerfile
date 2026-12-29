FROM node:20-alpine AS builder
WORKDIR /app/apps/landing
ENV NODE_OPTIONS="--dns-result-order=ipv4first"
COPY apps/landing/package.json ./package.json
RUN npm install --no-audit --no-fund --maxsockets=4 --fetch-retries=3 --fetch-timeout=60000
COPY apps/landing ./
RUN npm run build

FROM node:20-alpine
WORKDIR /app/apps/landing
ENV NODE_ENV=production
COPY --from=builder /app/apps/landing/package.json ./package.json
COPY --from=builder /app/apps/landing/node_modules ./node_modules
COPY --from=builder /app/apps/landing/public ./public
COPY --from=builder /app/apps/landing/.next ./.next
EXPOSE 3000
CMD ["npm", "run", "start"]
