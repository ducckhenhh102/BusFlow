import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';

describe('Fleet & Seat Matrix', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let doiXeToken: string;
  let createdVehicleId: string | null = null;
  let vehicleWithActiveTrip: string;
  const testPlate = `29B-999.${Date.now().toString().slice(-3)}`;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ tenDangNhap: 'doixe', matKhau: 'BusFlow@2026!' });
    doiXeToken = loginRes.body.accessToken;

    const activeTrip = await prisma.chuyenXe.findFirstOrThrow({
      where: { trangThai: { in: ['MO_BAN', 'SAN_SANG', 'DANG_CHAY'] } },
    });
    vehicleWithActiveTrip = activeTrip.maXe;
  });

  afterAll(async () => {
    if (createdVehicleId) {
      await prisma.ghe.deleteMany({ where: { maXe: createdVehicleId } }).catch(() => undefined);
      await prisma.xe.deleteMany({ where: { maXe: createdVehicleId } }).catch(() => undefined);
    }
    await app.close();
  });

  it('creates GIUONG_NAM_36 vehicle and generates exactly 36 unique 2-floor seats', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/vehicles')
      .set('Authorization', `Bearer ${doiXeToken}`)
      .send({
        bienSo: testPlate,
        loaiXe: 'GIUONG_NAM_36',
        hanDangKiem: '2028-12-31',
        taiTrongKhoangHang: 1200,
      })
      .expect(201);

    createdVehicleId = res.body.maXe;
    const seats = await request(app.getHttpServer())
      .get(`/api/v1/vehicles/${createdVehicleId}/seats`)
      .set('Authorization', `Bearer ${doiXeToken}`)
      .expect(200);

    expect(seats.body).toHaveLength(36);
    expect(seats.body.filter((s: { tang: number }) => s.tang === 2)).toHaveLength(18);
  });

  it('rejects duplicate BienSo with HTTP 409', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/vehicles')
      .set('Authorization', `Bearer ${doiXeToken}`)
      .send({
        bienSo: testPlate,
        loaiXe: 'GHE_NGOI_29',
        hanDangKiem: '2028-12-31',
        taiTrongKhoangHang: 800,
      })
      .expect(409);
  });

  it('rejects setting NGUNG_VAN_HANH when vehicle is assigned to upcoming active trip', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/vehicles/${vehicleWithActiveTrip}`)
      .set('Authorization', `Bearer ${doiXeToken}`)
      .send({ trangThai: 'NGUNG_VAN_HANH' })
      .expect(409);
  });
});
