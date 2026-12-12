# BusFlow Infrastructure (`BusFlow-Infra`)

Docker Compose orchestration, Nginx gateway, observability stack, k6 load testing, and PostgreSQL backup/restore automation.

## Quick Commands

```bash
# Start full local dev stack
make -C BusFlow-Infra dev

# Apply Prisma migrations & seed sample data
make -C BusFlow-Infra migrate
make -C BusFlow-Infra seed

# Verify health endpoints
make -C BusFlow-Infra health

# Start observability stack (Prometheus, Grafana :3001, Loki, Promtail, Tempo, Alertmanager)
make -C BusFlow-Infra monitoring

# Run k6 load & 100-VU contention verification
make -C BusFlow-Infra load-test

# Backup PostgreSQL -> MinIO and run isolated restore drill
make -C BusFlow-Infra backup
make -C BusFlow-Infra restore-drill
```

## Production Deployment

Validate merged production Compose config:

```bash
docker compose -f BusFlow-Infra/docker-compose.yml -f BusFlow-Infra/docker-compose.prod.yml config > /dev/null
```

Validate monitoring Compose config:

```bash
docker compose -f BusFlow-Infra/docker-compose.yml -f BusFlow-Infra/docker-compose.monitoring.yml config > /dev/null
```
