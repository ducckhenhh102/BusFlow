import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';

describe('Admin Backup API', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let dieuHanhToken: string;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);

    const login = async (tenDangNhap: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ tenDangNhap, matKhau: 'BusFlow@2026!' });
      return res.body.accessToken as string;
    };
    adminToken = await login('admin');
    dieuHanhToken = await login('dieuhanh');
  });

  afterAll(async () => {
    await app.close();
  });

  it('blocks non-ADMIN from triggering backup (403) and allows ADMIN to create backup artifact in MinIO', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/admin/backups/run')
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .expect(403);

    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/backups/run')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);

    expect(res.body).toMatchObject({
      status: 'SUCCESS',
      bucket: 'busflow-backups',
      objectKey: expect.stringMatching(/\.dump$/),
    });
    expect(res.body.sizeBytes).toBeGreaterThan(0);

    const auditCount = await prisma.nhatKyKiemToan.count({
      where: { hanhDong: 'BACKUP_RUN', maDoiTuong: res.body.objectKey },
    });
    expect(auditCount).toBe(1);

    const listRes = await request(app.getHttpServer())
      .get('/api/v1/admin/backups')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      listRes.body.some((item: { objectKey: string }) => item.objectKey === res.body.objectKey),
    ).toBe(true);
  });
});
