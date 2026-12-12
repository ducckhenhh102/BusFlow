import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';

describe('Phase 4 Task 1: HR Staff, Policies & Audit Logs', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let nhanSuToken: string;
  let lanhDaoToken: string;
  let banVeToken: string;
  let driverWithHistory: string;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const login = async (tenDangNhap: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ tenDangNhap, matKhau: 'BusFlow@2026!' });
      return res.body.accessToken as string;
    };
    adminToken = await login('admin');
    nhanSuToken = await login('nhansu');
    lanhDaoToken = await login('lanhdao');
    banVeToken = await login('banve');

    const d = await prisma.nguoiDung.findUniqueOrThrow({
      where: { tenDangNhap: 'taixe2' },
      include: { nhanVien: true },
    });
    driverWithHistory = d.nhanVien!.maNhanVien;
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires hangBangLai and ngayHetHanBang when creating a TAI_XE employee', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/hr/staff')
      .set('Authorization', `Bearer ${nhanSuToken}`)
      .send({ hoTen: 'Tai Xe Moi', chucVu: 'TAI_XE', phongBan: 'Dieu hanh', soDienThoai: '0901112233' })
      .expect(400);
  });

  it('soft-offboards employee with history to NGHI_VIEC instead of deleting row', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/hr/staff/${driverWithHistory}`)
      .set('Authorization', `Bearer ${nhanSuToken}`)
      .send({ trangThaiNhanSu: 'NGHI_VIEC' })
      .expect(200);
    expect(res.body.trangThaiNhanSu).toBe('NGHI_VIEC');

    await prisma.nhanVien.update({
      where: { maNhanVien: driverWithHistory },
      data: { trangThaiNhanSu: 'DANG_LAM_VIEC' },
    });
  });

  it('versions ChinhSachHeThong and records NhatKyKiemToan entry readable by ADMIN/LANH_DAO only', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/policies')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        loaiChinhSach: 'GIU_GHE',
        maHieu: `CS-GG-2026-${Date.now().toString().slice(-4)}`,
        cauHinhJson: { ttlSeconds: 600 },
        hieuLucTu: new Date().toISOString(),
      })
      .expect(201);

    await request(app.getHttpServer())
      .get('/api/v1/audit-logs')
      .set('Authorization', `Bearer ${banVeToken}`)
      .expect(403);

    const logs = await request(app.getHttpServer())
      .get('/api/v1/audit-logs?doiTuong=ChinhSachHeThong')
      .set('Authorization', `Bearer ${lanhDaoToken}`)
      .expect(200);
    expect(logs.body.items.length).toBeGreaterThanOrEqual(1);
  });
});
