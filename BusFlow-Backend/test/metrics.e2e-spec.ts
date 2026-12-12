import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('GET /metrics', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('exposes Prometheus http_request_duration_seconds with 2s SLO bucket and custom BusFlow counters', async () => {
    await request(app.getHttpServer()).get('/health').expect(200);
    const res = await request(app.getHttpServer()).get('/metrics').expect(200);
    expect(res.text).toContain('http_request_duration_seconds_bucket');
    expect(res.text).toContain('le="2"');
    expect(res.text).toContain('busflow_payment_webhooks_total');
    expect(res.text).toContain('busflow_seat_locks_active');
    expect(res.text).toContain('busflow_qr_scans_total');
  });
});
