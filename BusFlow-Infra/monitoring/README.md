# BusFlow Observability Stack

Start core stack together with Prometheus, Grafana, Loki, Promtail, Tempo, and Alertmanager:

```bash
docker compose -f BusFlow-Infra/docker-compose.yml -f BusFlow-Infra/docker-compose.monitoring.yml up -d
```

## Endpoints

- Grafana: `http://localhost:3001` (default `admin` / `busflow_grafana`, dashboard `BusFlow API — RED & p95 < 2s SLO`)
- Prometheus: `http://localhost:9090` (scrapes `http://api:4000/metrics`)
- Alertmanager: `http://localhost:9093`
- Loki: `http://localhost:3100`
- Tempo OTLP HTTP receiver: `http://tempo:4318/v1/traces` (`OTEL_EXPORTER_OTLP_ENDPOINT=http://tempo:4318`)

## Validate Prometheus Rules

```bash
docker run --rm -v "${PWD}/BusFlow-Infra/monitoring:/etc/prometheus" --entrypoint promtool prom/prometheus:v2.55.1 check rules /etc/prometheus/rules/slo.rules.yml /etc/prometheus/rules/infra.rules.yml
```
