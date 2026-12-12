import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://api:4000';
const bookingWinners = new Counter('booking_winners');
const bookingConflicts = new Counter('booking_conflicts');

export const options = {
  scenarios: {
    race_single_seat: {
      executor: 'per-vu-iterations',
      vus: 100,
      iterations: 1,
      maxDuration: '60s',
    },
  },
  thresholds: {
    booking_winners: ['count==1'],
    booking_conflicts: ['count==99'],
  },
};

export function setup() {
  const opsLogin = http.post(
    `${BASE_URL}/api/v1/auth/login`,
    JSON.stringify({ tenDangNhap: 'dieuhanh', matKhau: 'BusFlow@2026!' }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  if (opsLogin.status !== 200 && opsLogin.status !== 201) {
    throw new Error(`Ops login failed: ${opsLogin.status}`);
  }
  const opsHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${opsLogin.json('accessToken')}`,
  };

  const routes = http.get(`${BASE_URL}/api/v1/routes`, { headers: opsHeaders }).json();
  const schedules = http.get(`${BASE_URL}/api/v1/schedules`, { headers: opsHeaders }).json();
  const openTrips = schedules.filter((t) => t.trangThai === 'MO_BAN');

  let target = null;
  for (const trip of openTrips) {
    const route = routes.find((r) => r.maTuyen === trip.maTuyen);
    if (!route || !route.tuyenTrams || route.tuyenTrams.length < 2) continue;
    const stops = route.tuyenTrams.slice().sort((a, b) => a.thuTuDung - b.thuTuDung);
    const fromStopId = stops[0].maTram;
    const toStopId = stops[Math.min(2, stops.length - 1)].maTram;
    const seatMap = http
      .get(`${BASE_URL}/api/v1/trips/${trip.maChuyen}/seats?fromStopId=${fromStopId}&toStopId=${toStopId}`)
      .json();
    const freeSeat = (seatMap.seats || []).find((s) => s.trangThai === 'TRONG');
    if (freeSeat) {
      target = {
        maChuyen: trip.maChuyen,
        maTramLen: fromStopId,
        maTramXuong: toStopId,
        maGhe: freeSeat.maGhe,
      };
      break;
    }
  }
  if (!target) {
    throw new Error('No available seat found on any MO_BAN trip');
  }

  const phone = `09${String(Date.now()).slice(-8)}`;
  http.post(
    `${BASE_URL}/api/v1/auth/register`,
    JSON.stringify({
      hoTen: 'K6 Contention Passenger',
      soDienThoai: phone,
      matKhau: 'BusFlow@2026!',
    }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  const passengerLogin = http.post(
    `${BASE_URL}/api/v1/auth/login`,
    JSON.stringify({ tenDangNhap: phone, matKhau: 'BusFlow@2026!' }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  if (passengerLogin.status !== 200 && passengerLogin.status !== 201) {
    throw new Error(`Passenger login failed: ${passengerLogin.status} ${passengerLogin.body}`);
  }

  return {
    ...target,
    passengerToken: passengerLogin.json('accessToken'),
  };
}

export default function (data) {
  const res = http.post(
    `${BASE_URL}/api/v1/bookings/hold`,
    JSON.stringify({
      maChuyen: data.maChuyen,
      maTramLen: data.maTramLen,
      maTramXuong: data.maTramXuong,
      maGheList: [data.maGhe],
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${data.passengerToken}`,
      },
      responseCallback: http.expectedStatuses(201, 409),
    },
  );

  if (res.status === 201) {
    bookingWinners.add(1);
  } else if (res.status === 409) {
    bookingConflicts.add(1);
  }

  check(res, {
    'expected 201 winner or 409 conflict': (r) => r.status === 201 || r.status === 409,
  });
}
