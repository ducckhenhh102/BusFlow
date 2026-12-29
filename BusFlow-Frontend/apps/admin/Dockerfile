FROM node:20-alpine AS builder
WORKDIR /app
ENV NODE_OPTIONS="--dns-result-order=ipv4first"
COPY package.json ./
COPY packages/ui/package.json ./packages/ui/package.json
COPY apps/admin/package.json ./apps/admin/package.json
RUN npm install --no-audit --no-fund --maxsockets=4 --fetch-retries=3 --fetch-timeout=60000 --workspace=@busflow/ui --workspace=@busflow/admin
COPY packages/ui ./packages/ui
COPY apps/admin ./apps/admin
RUN npm run build -w @busflow/admin

FROM nginx:alpine
COPY apps/admin/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/admin/dist /usr/share/nginx/html
EXPOSE 80
