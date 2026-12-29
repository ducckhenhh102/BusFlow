import http from 'k6/http';
import crypto from 'k6/crypto';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://api:4000';
const WEBHOOK_SECRET = __ENV.PAYMENT_WEBHOOK_SECRET || '';
const RUN_ID = __ENV.LOAD_RUN_ID || `k6-${Date.now()}`;

const bookingWinners = new Counter('booking_winners');
const bookingConflicts = new Counter('booking_conflicts');
const paymentConfirmed = new Counter('payment_confirmed');
const unexpectedErrors = new Counter('unexpected_errors');
const adjacentBooked = new Counter('adjacent_booked');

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
    payment_confirmed: ['count==1'],
    unexpected_errors: ['count==0'],
    http_req_duration: ['p(95)<2000'],
  },
};

function signWebhook(payload) {
  return crypto.hmac('sha256', WEBHOOK_SECRET, JSON.stringify(payload), 'hex');
}

export function setup() {
  if (!WEBHOOK_SECRET) {
    throw new Error('PAYMENT_WEBHOOK_SECRET env var is required for booking-contention.js');
  }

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
    if (!route || !route.tuyenTrams || route.tuyenTrams.length < 3) continue;
    const stops = route.tuyenTrams.slice().sort((a, b) => a.thuTuDung - b.thuTuDung);
    // Prefer 4+ stop route so we can race [1,3) AND verify adjacent [3,4); else race [1,2) + adjacent [2,3)
    const raceEndIdx = stops.length >= 4 ? 2 : 1;
    const fromStopId = stops[0].maTram;
    const toStopId = stops[raceEndIdx].maTram;
    const adjFromStopId = stops[raceEndIdx].maTram;
    const adjToStopId = stops[raceEndIdx + 1].maTram;

    const seatMap = http
      .get(`${BASE_URL}/api/v1/trips/${trip.maChuyen}/seats?fromStopId=${fromStopId}&toStopId=${adjToStopId}`)
      .json();
    const freeSeat = (seatMap.seats || []).find((s) => s.trangThai === 'TRONG');
    if (freeSeat) {
      target = {
        maChuyen: trip.maChuyen,
        maTramLen: fromStopId,
        maTramXuong: toStopId,
        adjTramLen: adjFromStopId,
        adjTramXuong: adjToStopId,
        maGhe: freeSeat.maGhe,
      };
      break;
    }
  }
  if (!target) {
    throw new Error('No available seat found on any MO_BAN trip with >= 3 stops');
  }

  // Register & login 100 distinct passenger identities so each VU is an independent user
  const tokens = [];
  const baseNum = 80000000 + (Date.now() % 10000000);
  for (let i = 0; i < 100; i++) {
    const phone = `09${String(baseNum + i).slice(-8)}`;
    http.post(
      `${BASE_URL}/api/v1/auth/register`,
      JSON.stringify({
        hoTen: `K6 User ${i + 1}`,
        soDienThoai: phone,
        matKhau: 'BusFlow@2026!',
      }),
      { headers: { 'Content-Type': 'application/json' } },
    );
    const loginRes = http.post(
      `${BASE_URL}/api/v1/auth/login`,
      JSON.stringify({ tenDangNhap: phone, matKhau: 'BusFlow@2026!' }),
      { headers: { 'Content-Type': 'application/json' } },
    );
    if (loginRes.status !== 200 && loginRes.status !== 201) {
      throw new Error(`Passenger ${i} login failed: ${loginRes.status}`);
    }
    tokens.push(loginRes.json('accessToken'));
  }

  return {
    ...target,
    runId: RUN_ID,
    tokens,
  };
}

export default function (data) {
  const token = data.tokens[(__VU - 1) % data.tokens.length];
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
        Authorization: `Bearer ${token}`,
      },
      responseCallback: http.expectedStatuses(201, 409),
    },
  );

  if (res.status === 201) {
    bookingWinners.add(1);
    const hold = res.json();
    const webhookPayload = {
      maDatVe: hold.maDatVe,
      maGiaoDich: `${data.runId}-WIN-${__VU}`,
      soTien: hold.tongTien,
      trangThai: 'THANH_CONG',
    };
    const payRes = http.post(
      `${BASE_URL}/api/v1/payments/webhook/SANDBOX`,
      JSON.stringify(webhookPayload),
      {
        headers: {
          'Content-Type': 'application/json',
          'x-busflow-signature': signWebhook(webhookPayload),
        },
      },
    );
    const payOk = check(payRes, {
      'winner payment webhook 200': (r) => r.status === 200,
      'winner issued exactly 1 ticket': (r) =>
        r.status === 200 && Array.isArray(r.json('issuedTickets')) && r.json('issuedTickets').length === 1,
    });
    if (payOk) {
      paymentConfirmed.add(1);
    } else {
      unexpectedErrors.add(1);
    }
  } else if (res.status === 409) {
    bookingConflicts.add(1);
  } else {
    unexpectedErrors.add(1);
  }

  check(res, {
    'expected 201 winner or 409 conflict': (r) => r.status === 201 || r.status === 409,
  });
}

export function teardown(data) {
  // Verify adjacent non-overlapping segment on the EXACT same seat still succeeds (201)
  const adjRes = http.post(
    `${BASE_URL}/api/v1/bookings/hold`,
    JSON.stringify({
      maChuyen: data.maChuyen,
      maTramLen: data.adjTramLen,
      maTramXuong: data.adjTramXuong,
      maGheList: [data.maGhe],
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${data.tokens[0]}`,
      },
    },
  );
  if (adjRes.status === 201) {
    adjacentBooked.add(1);
    // Clean up adjacent hold via releaseHold so only the paid race winner remains on the target seat
    const adjHold = adjRes.json();
    http.del(`${BASE_URL}/api/v1/bookings/${adjHold.maDatVe}/hold`, null, {
      headers: { Authorization: `Bearer ${data.tokens[0]}` },
    });
  } else {
    throw new Error(`Adjacent segment booking failed with status ${adjRes.status}: ${adjRes.body}`);
  }
}
