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

## Production Deployment & TLS Termination

Production Nginx (`BusFlow-Infra/nginx/gateway.prod.conf`) terminates TLS on port `443` (`TLSv1.2`/`TLSv1.3`) using certificates mounted at `/etc/nginx/certs/{fullchain.pem,privkey.pem}` via `TLS_CERTS_DIR` (never commit private keys to Git). Port `80` serves `/health` and redirects all other traffic with `301` to HTTPS.

Validate merged production Compose config:

```bash
docker compose -f BusFlow-Infra/docker-compose.yml -f BusFlow-Infra/docker-compose.prod.yml config > /dev/null
```

Validate monitoring Compose config:

```bash
docker compose -f BusFlow-Infra/docker-compose.yml -f BusFlow-Infra/docker-compose.monitoring.yml config > /dev/null
```
