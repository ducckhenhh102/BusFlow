# BusFlow — Intercity Coach Operations, Ticketing & Enterprise Management Platform

BusFlow is a full-stack intercity passenger transport & logistics platform built with **NestJS**, **Prisma 6 / PostgreSQL 16 (with `btree_gist` seat-segment exclusion)**, **Redis**, **RabbitMQ**, **MinIO**, **React 18 / Next.js 15**, and **Flutter**.

[Hướng dẫn cập nhật theo báo cáo Nhóm 12](Docs/Nhom12.md)

## Repository Structure

```text
BusFlow/
├── BusFlow-Backend/     # NestJS modular monolith API, Prisma 6 schema (38 models), workers & E2E tests
├── BusFlow-Frontend/    # npm workspaces: @busflow/user, @busflow/admin, @busflow/landing, @busflow/ui
├── BusFlow-Mobile/      # Flutter 3.24+ app (Driver QR check-in & Passenger E-Tickets)
├── BusFlow-Infra/       # Docker Compose (dev, prod, monitoring), Nginx gateway, k6 load tests, backup/restore scripts
└── .github/workflows/   # CI/CD workflows publishing GHCR images & production deploy
```

## Quickstart

```bash
# 1. Start core services (PostgreSQL 16, Redis 7, RabbitMQ 3, MinIO, API, User, Admin, Landing, Nginx Gateway)
docker compose -f BusFlow-Infra/docker-compose.yml up -d --build

# 2. Run database migrations & seed reference accounts/routes/trips
docker compose -f BusFlow-Infra/docker-compose.yml exec api npx prisma migrate deploy
docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run seed

# 3. Check service health
curl -fsS http://localhost:4000/health
```

## Service Ports

| Service | Direct URL | Gateway URL |
|---|---|---|
| Nginx Gateway | `http://localhost:80` | `http://localhost/` |
| Landing Page (`@busflow/landing`) | `http://localhost:3000` | `http://localhost/` |
| Passenger Portal (`@busflow/user`) | `http://localhost:8080` | `http://localhost/app/` |
| Admin / Ops Portal (`@busflow/admin`) | `http://localhost:8081` | `http://localhost/admin/` |
| Backend API & `/metrics` | `http://localhost:4000` | `http://localhost/api/` |
| MinIO S3 API / Console | `http://localhost:9000` / `:9001` | — |
| RabbitMQ Management | `http://localhost:15672` | — |
| Grafana / Prometheus (monitoring stack) | `http://localhost:3001` / `:9090` | — |

## Observability, Load Testing & Disaster Recovery

- **Monitoring Stack:** `docker compose -f BusFlow-Infra/docker-compose.yml -f BusFlow-Infra/docker-compose.monitoring.yml up -d` (Grafana dashboard `BusFlow API — RED & p95 < 2s SLO` at `http://localhost:3001`).
- **k6 Load & Contention Tests:**
  - `docker run --rm --network busflow_backend -v "${PWD}/BusFlow-Infra/tests/load:/scripts:ro" grafana/k6 run /scripts/search-p95.js`
  - `docker run --rm --network busflow_backend -v "${PWD}/BusFlow-Infra/tests/load:/scripts:ro" grafana/k6 run /scripts/booking-contention.js`
- **Backup & Restore Drill (`RTO <= 60m`, `RPO <= 15m`):**
  - `powershell -ExecutionPolicy Bypass -File BusFlow-Infra/scripts/backup-postgres.ps1`
  - `powershell -ExecutionPolicy Bypass -File BusFlow-Infra/scripts/restore-postgres.ps1`
- **Flutter Mobile Tests:**
  - `docker run --rm -v "${PWD}/BusFlow-Mobile:/app" -w /app ghcr.io/cirruslabs/flutter:3.24.5 sh -c "flutter pub get && flutter analyze && flutter test"`
