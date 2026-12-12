FROM node:20-alpine AS builder
WORKDIR /app
ENV NODE_OPTIONS="--dns-result-order=ipv4first"
COPY package.json ./
COPY packages/ui/package.json ./packages/ui/package.json
COPY apps/user/package.json ./apps/user/package.json
RUN npm install --no-audit --no-fund --workspace=@busflow/ui --workspace=@busflow/user
COPY packages/ui ./packages/ui
COPY apps/user ./apps/user
RUN npm run build -w @busflow/user

FROM nginx:alpine
COPY apps/user/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/user/dist /usr/share/nginx/html
EXPOSE 80
