import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';

describe('Auth & RBAC enforcement', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let banVeToken: string;
  let keToanToken: string;
  let dieuHanhToken: string;
  let adminToken: string;
  const testPhone = `0999${Date.now().toString().slice(-6)}`;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const loginAs = async (tenDangNhap: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ tenDangNhap, matKhau: 'BusFlow@2026!' });
      return res.body.accessToken as string;
    };

    banVeToken = await loginAs('banve');
    keToanToken = await loginAs('ketoan');
    dieuHanhToken = await loginAs('dieuhanh');
    adminToken = await loginAs('admin');
  });

  afterAll(async () => {
    await prisma.khachHang.deleteMany({ where: { soDienThoai: testPhone } }).catch(() => undefined);
    await prisma.nguoiDung.deleteMany({ where: { tenDangNhap: testPhone } }).catch(() => undefined);
    await app.close();
  });

  it('hashes password with bcrypt and registers HANH_KHACH + KhachHang profile', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        hoTen: 'Nguyen Van Test',
        soDienThoai: testPhone,
        email: `${testPhone}@test.vn`,
        matKhau: 'StrongPass1!',
      })
      .expect(201);

    expect(res.body.accessToken).toBeDefined();
    expect(res.body.user.vaiTro).toBe('HANH_KHACH');
    expect(res.body.user.matKhauHash).toBeUndefined();

    const dbUser = await prisma.nguoiDung.findUniqueOrThrow({ where: { tenDangNhap: testPhone } });
    expect(dbUser.matKhauHash).toMatch(/^\$2[aby]\$/);
  });

  it('returns 401 on protected endpoint without token', async () => {
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
  });

  it('returns 403 when BAN_VE or KE_TOAN attempts a DIEU_HANH-only route', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/auth/test-ops-only')
      .set('Authorization', `Bearer ${banVeToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/auth/test-ops-only')
      .set('Authorization', `Bearer ${keToanToken}`)
      .expect(403);
  });

  it('allows DIEU_HANH and ADMIN on DIEU_HANH-guarded endpoint', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/auth/test-ops-only')
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/v1/auth/test-ops-only')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
  });
});
