import { Controller, Get, Header } from '@nestjs/common';
import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from 'prom-client';

export const metricsRegistry = new Registry();

if (process.env.NODE_ENV !== 'test') {
  collectDefaultMetrics({ register: metricsRegistry });
}

export const httpRequestDurationSeconds = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'] as const,
  buckets: [0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10],
  registers: [metricsRegistry],
});

export const httpRequestsTotal = new Counter({
  name: 'http_requests_total',
  help: 'Total count of HTTP requests',
  labelNames: ['method', 'route', 'status_code'] as const,
  registers: [metricsRegistry],
});

export const busflowSeatLocksActive = new Gauge({
  name: 'busflow_seat_locks_active',
  help: 'Currently active Redis seat locks',
  registers: [metricsRegistry],
});

export const busflowPaymentWebhooksTotal = new Counter({
  name: 'busflow_payment_webhooks_total',
  help: 'Total processed payment gateway webhooks',
  labelNames: ['status'] as const,
  registers: [metricsRegistry],
});

export const busflowQrScansTotal = new Counter({
  name: 'busflow_qr_scans_total',
  help: 'Total driver QR boarding scans by outcome',
  labelNames: ['outcome'] as const,
  registers: [metricsRegistry],
});

// Pre-initialize zero-valued counter series so Prometheus /metrics always exposes them
busflowPaymentWebhooksTotal.inc({ status: 'ok' }, 0);
busflowQrScansTotal.inc({ outcome: 'HOP_LE' }, 0);
busflowSeatLocksActive.set(0);

@Controller()
export class MetricsController {
  @Get('metrics')
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  async getMetrics(): Promise<string> {
    return metricsRegistry.metrics();
  }
}
