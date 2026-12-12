FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json ./
COPY packages/ui/package.json ./packages/ui/package.json
COPY apps/user/package.json ./apps/user/package.json
COPY apps/admin/package.json ./apps/admin/package.json
COPY apps/landing/package.json ./apps/landing/package.json
RUN npm install
COPY apps/landing ./apps/landing
RUN npm run build -w @busflow/landing

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/landing ./apps/landing
WORKDIR /app/apps/landing
EXPOSE 3000
CMD ["npm", "run", "start"]
