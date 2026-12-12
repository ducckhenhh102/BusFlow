FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json ./
COPY packages/ui/package.json ./packages/ui/package.json
COPY apps/user/package.json ./apps/user/package.json
COPY apps/admin/package.json ./apps/admin/package.json
COPY apps/landing/package.json ./apps/landing/package.json
RUN npm install
COPY packages/ui ./packages/ui
COPY apps/user ./apps/user
RUN npm run build -w @busflow/user

FROM nginx:alpine
COPY --from=builder /app/apps/user/dist /usr/share/nginx/html
EXPOSE 80
