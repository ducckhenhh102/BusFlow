import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/config/db';

describe('Report workflows', () => {
  let app: INestApplication;
  let db: PrismaService;
  const token = async (tenDangNhap: string) => {
    const result = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ tenDangNhap, matKhau: 'BusFlow@2026!' })
      .expect(201);
    return 'Bearer ' + result.body.accessToken;
  };
  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    await app.init();
    db = app.get(PrismaService);
  });
  afterAll(async () => {
    await app.close();
  });

  it('separates planner and approver and prevents repeated decisions', async () => {
    const planner = await token('dieuhanh');
    const leader = await token('lanhdao');
    const api = request(app.getHttpServer());
    const route = await db.tuyenDuong.findFirstOrThrow();
    const url = '/api/v1/operations/plans';
    const plan = await api
      .post(url)
      .set('Authorization', planner)
      .send({
        reference: route.maTuyen,
        noiDung: 'Tăng chuyến',
        soChuyen: 2,
        tuNgay: '2027-04-01T00:00:00Z',
        denNgay: '2027-04-02T00:00:00Z',
      })
      .expect(201);
    const close = url + '/' + plan.body.id + '/close';
    const decision = { ketQua: 'Đủ xe', daDuyet: true };
    await api.post(close).set('Authorization', planner).send(decision).expect(403);
    await api.post(close).set('Authorization', leader).send(decision).expect(201);
    await api.post(close).set('Authorization', leader).send(decision).expect(409);
  });

  it('restricts expenses to accounting and rejects nonpositive amounts', async () => {
    const url = '/api/v1/operations/expenses';
    const api = request(app.getHttpServer());
    await api
      .get(url)
      .set('Authorization', await token('cskh'))
      .expect(403);
    const accountant = await token('ketoan');
    await api.get(url).set('Authorization', accountant).expect(200);
    const trip = await db.chuyenXe.findFirstOrThrow();
    await api
      .post(url)
      .set('Authorization', accountant)
      .send({
        reference: trip.maChuyen,
        noiDung: 'Nhiên liệu',
        maChungTu: 'T-001',
        soTien: -1,
      })
      .expect(400);
  });
});
