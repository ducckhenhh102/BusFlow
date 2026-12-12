import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';
import { RedisService } from '../src/config/redis';

describe('Routes & Stops management', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let redis: RedisService;
  let dieuHanhToken: string;
  let routeWithOpenTrip: string;
  let idleRoute: string;
  let stopIds: string[];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);
    redis = app.get(RedisService);

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ tenDangNhap: 'dieuhanh', matKhau: 'BusFlow@2026!' });
    dieuHanhToken = loginRes.body.accessToken;

    const activeRoute = await prisma.tuyenDuong.findUniqueOrThrow({ where: { maTuyenCode: 'HN-HP' } });
    routeWithOpenTrip = activeRoute.maTuyen;

    const stops = await prisma.tramDung.findMany({ take: 3 });
    stopIds = stops.map((s) => s.maTram);

    const idle = await prisma.tuyenDuong.create({
      data: {
        maTuyenCode: `IDLE-${Date.now()}`,
        benDi: 'Hà Nội',
        benDen: 'Nam Định',
        cuLy: 90,
        giaToiThieu: 80000,
        giaToiDa: 180000,
      },
    });
    idleRoute = idle.maTuyen;
  });

  afterAll(async () => {
    await prisma.tuyenTram.deleteMany({ where: { maTuyen: idleRoute } }).catch(() => undefined);
    await prisma.tuyenDuong.deleteMany({ where: { maTuyen: idleRoute } }).catch(() => undefined);
    await app.close();
  });

  it('rejects non-monotonic thoiGianDuKienPhut on PUT /routes/:id/stops', async () => {
    await request(app.getHttpServer())
      .put(`/api/v1/routes/${idleRoute}/stops`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({
        stops: [
          { maTram: stopIds[0], thuTuDung: 1, thoiGianDuKienPhut: 0, giaTichLuyTuDau: 0 },
          { maTram: stopIds[1], thuTuDung: 2, thoiGianDuKienPhut: 90, giaTichLuyTuDau: 100000 },
          { maTram: stopIds[2], thuTuDung: 3, thoiGianDuKienPhut: 60, giaTichLuyTuDau: 200000 },
        ],
      })
      .expect(400);
  });

  it('rejects deactivating a route that has active MO_BAN trips with HTTP 409', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/routes/${routeWithOpenTrip}`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ trangThai: 'NGUNG_KHAI_THAC' })
      .expect(409);
  });

  it('caches active routes in Redis and invalidates on update', async () => {
    await redis.getClient().del('cache:routes:active');
    await request(app.getHttpServer()).get('/api/v1/routes').expect(200);
    expect(await redis.getClient().get('cache:routes:active')).not.toBeNull();

    await request(app.getHttpServer())
      .patch(`/api/v1/routes/${idleRoute}`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ cuLy: 125 })
      .expect(200);
    expect(await redis.getClient().get('cache:routes:active')).toBeNull();
  });
});
