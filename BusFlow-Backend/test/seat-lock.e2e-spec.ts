import { Test, TestingModule } from '@nestjs/testing';
import { LoaiGhe } from '@prisma/client';
import { RedisService } from '../src/config/redis';
import { SeatLockService } from '../src/modules/booking/seat-lock.service';
import { calculateSeatFare } from '../src/lib/pricing';

describe('Task 1: Segment Pricing & SeatLockService (Redis Lua elementary hops)', () => {
  let moduleRef: TestingModule;
  let seatLock: SeatLockService;
  let redis: RedisService;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      providers: [RedisService, SeatLockService],
    }).compile();
    redis = moduleRef.get(RedisService);
    seatLock = moduleRef.get(SeatLockService);
  });

  afterAll(async () => {
    const client = redis.getClient();
    const keys = await client.keys('seat_lock:qa-task1-*');
    if (keys.length > 0) await client.del(...keys);
    await moduleRef.close();
  });

  it('calculates segment fare proportionally and applies VIP_CABIN 1.25x multiplier', () => {
    const stops = [
      { thuTuDung: 1, giaTichLuyTuDau: 0 },
      { thuTuDung: 2, giaTichLuyTuDau: 100000 },
      { thuTuDung: 3, giaTichLuyTuDau: 200000 },
    ];
    expect(calculateSeatFare(200000, stops, 1, 2, LoaiGhe.THUONG)).toBe(100000);
    expect(calculateSeatFare(200000, stops, 1, 3, LoaiGhe.VIP)).toBe(250000);
  });

  it('allows only 1 winner when two sessions race to lock overlapping [1,3) and [2,4)', async () => {
    const [ok1, ok2] = await Promise.all([
      seatLock.acquire({ maChuyen: 'qa-task1-t1', maGhe: 'g1', thuTuLen: 1, thuTuXuong: 3, token: 'tokA' }),
      seatLock.acquire({ maChuyen: 'qa-task1-t1', maGhe: 'g1', thuTuLen: 2, thuTuXuong: 4, token: 'tokB' }),
    ]);
    expect([ok1, ok2].filter(Boolean)).toHaveLength(1);
  });

  it('allows concurrent locks on adjacent non-overlapping segments [1,3) and [3,5)', async () => {
    expect(
      await seatLock.acquire({ maChuyen: 'qa-task1-t2', maGhe: 'g1', thuTuLen: 1, thuTuXuong: 3, token: 'tokA' }),
    ).toBe(true);
    expect(
      await seatLock.acquire({ maChuyen: 'qa-task1-t2', maGhe: 'g1', thuTuLen: 3, thuTuXuong: 5, token: 'tokB' }),
    ).toBe(true);
  });

  it('refuses to release a lock when token does not match owner', async () => {
    await seatLock.acquire({ maChuyen: 'qa-task1-t3', maGhe: 'g1', thuTuLen: 1, thuTuXuong: 3, token: 'ownerTok' });
    expect(
      await seatLock.release({ maChuyen: 'qa-task1-t3', maGhe: 'g1', thuTuLen: 1, thuTuXuong: 3, token: 'wrongTok' }),
    ).toBe(0);
    expect(
      await seatLock.release({ maChuyen: 'qa-task1-t3', maGhe: 'g1', thuTuLen: 1, thuTuXuong: 3, token: 'ownerTok' }),
    ).toBe(2);
  });

  it('KT03 leaves every other seat free when a single requested hop is busy', async () => {
    const trip = {maChuyen: 'kt03-'+Date.now(), thuTuLen: 1, thuTuXuong: 3};
    const busy = {...trip, maGhe:'b', token:'original', thuTuLen:2};
    expect(await seatLock.acquire(busy)).toBe(true);
    expect(await seatLock.acquireMany({...trip, seats:['a','b'], token:'new', ttlSeconds:600})).toBe(false);
    const free = {...trip, maGhe:'a', token:'other'};
    expect(await seatLock.acquire(free)).toBe(true);
    await seatLock.release(free);
    await seatLock.release(busy);
  });
});
