import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://api:4000';

export const options = {
  vus: 100,
  duration: __ENV.K6_DURATION || '60s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<2000'],
  },
};

export function setup() {
  const loginRes = http.post(
    `${BASE_URL}/api/v1/auth/login`,
    JSON.stringify({ tenDangNhap: 'dieuhanh', matKhau: 'BusFlow@2026!' }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  if (loginRes.status !== 200 && loginRes.status !== 201) {
    throw new Error(`Setup login failed: ${loginRes.status} ${loginRes.body}`);
  }
  const token = loginRes.json('accessToken');
  const headers = { Authorization: `Bearer ${token}` };

  const routes = http.get(`${BASE_URL}/api/v1/routes`, { headers }).json();
  const schedules = http.get(`${BASE_URL}/api/v1/schedules`, { headers }).json();

  const openTrip = schedules.find((t) => t.trangThai === 'MO_BAN');
  if (!openTrip) {
    throw new Error('No MO_BAN trip found in database for search-p95 load test');
  }
  const route = routes.find((r) => r.maTuyen === openTrip.maTuyen) || routes[0];
  const stops = (route.tuyenTrams || []).slice().sort((a, b) => a.thuTuDung - b.thuTuDung);
  if (stops.length < 2) {
    throw new Error('Route must have at least 2 stops');
  }

  const fromStopId = stops[0].maTram;
  const toStopId = stops[stops.length - 1].maTram;
  const tripDate = new Date(new Date(openTrip.gioKhoiHanh).getTime() + 7 * 3600 * 1000)
    .toISOString()
    .slice(0, 10);

  return {
    maChuyen: openTrip.maChuyen,
    fromStopId,
    toStopId,
    date: tripDate,
  };
}

export default function (data) {
  const searchRes = http.get(
    `${BASE_URL}/api/v1/trips/search?fromStopId=${data.fromStopId}&toStopId=${data.toStopId}&date=${data.date}`,
  );
  check(searchRes, {
    'search status 200': (r) => r.status === 200,
  });

  const seatRes = http.get(
    `${BASE_URL}/api/v1/trips/${data.maChuyen}/seats?fromStopId=${data.fromStopId}&toStopId=${data.toStopId}`,
  );
  check(seatRes, {
    'seatmap status 200': (r) => r.status === 200,
  });

  sleep(0.2);
}
