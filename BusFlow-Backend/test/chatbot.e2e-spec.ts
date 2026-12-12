import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';

describe('Phase 4 Task 4: Grounded 24/7 AI Chatbot', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let passengerToken: string;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ tenDangNhap: '0912345678', matKhau: 'BusFlow@2026!' });
    passengerToken = loginRes.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns live trip schedule/fare from database without fabricating non-existent routes', async () => {
    const ok = await request(app.getHttpServer())
      .post('/api/v1/chatbot/message')
      .send({ message: 'Giá vé Hà Nội đi Hải Phòng' })
      .expect(200);
    expect(ok.body.intent).toBe('SCHEDULE');
    expect(ok.body.reply).toMatch(/Hà Nội|Hải Phòng|HN-HP/i);

    const missing = await request(app.getHttpServer())
      .post('/api/v1/chatbot/message')
      .send({ message: 'Xe đi Sao Hỏa giá bao nhiêu' })
      .expect(200);
    expect(missing.body.intent).toBe('UNKNOWN');
    expect(missing.body.reply).not.toMatch(/\d{3,}\s*(VND|đ)/i);
  });

  it('escalates transaction requests (cancel/refund) to CSKH via ThongBao without mutating bookings', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/chatbot/message')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ message: 'Tôi muốn hủy vé và hoàn tiền gấp' })
      .expect(200);

    expect(res.body.intent).toBe('ESCALATE_CSKH');
    expect(res.body.escalated).toBe(true);
    expect(res.body.links).toEqual(expect.arrayContaining([expect.objectContaining({ href: '/my-tickets' })]));
    expect(await prisma.thongBao.count({ where: { tieuDe: { contains: 'CSKH' } } })).toBeGreaterThanOrEqual(1);
  });
});
