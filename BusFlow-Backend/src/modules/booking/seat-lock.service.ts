import { Injectable } from '@nestjs/common';
import { RedisService } from '../../config/redis';

const ACQUIRE_LUA = `
for i = 1, #KEYS do
  if redis.call('EXISTS', KEYS[i]) == 1 then return 0 end
end
for i = 1, #KEYS do
  redis.call('SET', KEYS[i], ARGV[1], 'NX', 'EX', tonumber(ARGV[2]))
end
return 1
`;

const RELEASE_LUA = `
local deleted = 0
for i = 1, #KEYS do
  if redis.call('GET', KEYS[i]) == ARGV[1] then
    deleted = deleted + redis.call('DEL', KEYS[i])
  end
end
return deleted
`;

@Injectable()
export class SeatLockService {
  constructor(private readonly redis: RedisService) {}

  buildHopKeys(maChuyen: string, maGhe: string, thuTuLen: number, thuTuXuong: number): string[] {
    if (!Number.isInteger(thuTuLen) || !Number.isInteger(thuTuXuong) || thuTuLen >= thuTuXuong) {
      throw new Error('thuTuLen must be strictly less than thuTuXuong');
    }
    const keys: string[] = [];
    for (let hop = thuTuLen; hop < thuTuXuong; hop++) {
      keys.push(`seat_lock:${maChuyen}:${maGhe}:${hop}`);
    }
    return keys;
  }

  async acquireMany(params: {
    maChuyen: string;
    seats: string[];
    thuTuLen: number;
    thuTuXuong: number;
    token: string;
    ttlSeconds: number;
  }): Promise<boolean> {
    const { maChuyen, seats, thuTuLen, thuTuXuong, token, ttlSeconds } = params;
    if (!seats.length || new Set(seats).size !== seats.length) return false;
    const keys = seats.flatMap(seat => this.buildHopKeys(maChuyen, seat, thuTuLen, thuTuXuong));
    return Number(await this.redis.getClient().eval(ACQUIRE_LUA, keys.length, ...keys, token, String(ttlSeconds))) === 1;
  }

  async acquire(params: {
    maChuyen: string;
    maGhe: string;
    thuTuLen: number;
    thuTuXuong: number;
    token: string;
    ttlSeconds?: number;
  }): Promise<boolean> {
    return this.acquireMany({ ...params, seats: [params.maGhe], ttlSeconds: params.ttlSeconds ?? 600 });
  }

  async release(params: {
    maChuyen: string;
    maGhe: string;
    thuTuLen: number;
    thuTuXuong: number;
    token: string;
  }): Promise<number> {
    const keys = this.buildHopKeys(params.maChuyen, params.maGhe, params.thuTuLen, params.thuTuXuong);
    const res = await this.redis.getClient().eval(RELEASE_LUA, keys.length, ...keys, params.token);
    return Number(res);
  }

  async getLockedHops(maChuyen: string): Promise<Map<string, Set<number>>> {
    const client = this.redis.getClient();
    const pattern = `seat_lock:${maChuyen}:*`;
    const result = new Map<string, Set<number>>();
    let cursor = '0';
    do {
      const [nextCursor, keys] = await client.scan(cursor, 'MATCH', pattern, 'COUNT', 200);
      cursor = nextCursor;
      for (const key of keys) {
        const parts = key.split(':');
        if (parts.length !== 4) continue;
        const maGhe = parts[2];
        const hop = Number(parts[3]);
        if (!Number.isInteger(hop)) continue;
        let set = result.get(maGhe);
        if (!set) {
          set = new Set<number>();
          result.set(maGhe, set);
        }
        set.add(hop);
      }
    } while (cursor !== '0');
    return result;
  }
}
