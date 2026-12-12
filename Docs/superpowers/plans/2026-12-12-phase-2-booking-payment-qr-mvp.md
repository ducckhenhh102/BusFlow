# BusFlow Phase 2: Online & Counter Booking, Redis Seat Lock, Payment Webhook, QR E-Ticket & RabbitMQ Workers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the complete end-to-end MVP booking lifecycle: trip search & ranking, real-time segment seat map, atomic 600-second Redis Lua seat locks, online & counter (`TAI_QUAY`/`DAI_LY`) checkout with loyalty point redemption, HMAC-verified idempotent payment webhooks (with late-payment `DOI_SOAT` isolation), signed QR E-Ticket (`VeXe`) + PDF on MinIO, RabbitMQ async notifications & loyalty ledger workers, plus Passenger (`@busflow/user`), Counter (`@busflow/admin`), and SEO Landing (`@busflow/landing`) UIs.

**Architecture:** `booking` coordinates Redis elementary-hop Lua locks (`seat_lock:{maChuyen}:{maGhe}:{hop}`, TTL `600s`) with PostgreSQL GiST exclusion and lazy/cron expiry reconciliation. `payments` uses `PaymentGatewayAdapter` (default `MockSandboxPaymentAdapter` with real HMAC-SHA256 webhook verification) and commits `ThanhToan` + `HoaDon` + `VeXe` inside one ACID transaction before releasing the Redis lock by token and publishing `booking.confirmed` to RabbitMQ `busflow.events`.

**Tech Stack:** NestJS 10, Prisma 6 (Primary + Read), Redis 7 (Lua via `ioredis`), RabbitMQ (`amqplib`), MinIO S3 (`minio` SDK), `pdfkit` + `qrcode`, Socket.IO (live seat updates), React 18 + Vite + Tailwind (`@busflow/user`, `@busflow/admin`), Next.js (`@busflow/landing`).

**Spec:** [2026-12-12-busflow-architecture-design.md](file:///d:/web/BusFlow/docs/superpowers/specs/2026-12-12-busflow-architecture-design.md)

## Global Constraints

- Redis seat hold MUST be atomic with TTL `600` seconds and release MUST verify `MaTokenGiuCho` (never delete another session's lock).
- Segment pricing MUST be frozen into `ChiTietDatVe.gia_ve` at booking creation; later `ChuyenXe.gia_ve_co_ban` updates MUST NOT alter existing bookings.
- Payment confirmation MUST ONLY occur after verifying webhook HMAC signature, order ID, and exact amount — never trust browser return URLs.
- `ThanhToan.ma_giao_dich` is `UNIQUE`: replaying the same webhook 2–10 times MUST produce exactly 1 `ThanhToan`, 1 `HoaDon`, and 1 `VeXe` per seat.
- Any successful payment webhook arriving AFTER `DatVe.thoi_han_thanh_toan` MUST unconditionally mark `DatVe.trang_thai = 'DOI_SOAT'` and `ThanhToan.trang_thai = 'DOI_SOAT'` and MUST NOT issue any `VeXe`.
- `VeXe.ma_chi_tiet` and `VeXe.ma_qr` are `UNIQUE`; `MaQR` uses `BF.<maVe>.<8-hex-nonce>.<16-hex-hmac>` signed with `QR_HMAC_SECRET`.
- RabbitMQ consumers (`q.notifications`, `q.loyalty`) MUST enforce idempotency via `UNIQUE(ma_su_kien)` on `ThongBao` and `LichSuDiemThuong`.
- Loyalty rules: earn `1` point per `100,000` VND paid; redeem `1` point = `1,000` VND (`DatVe.diem_su_dung`, `so_tien_giam_diem`).

## Review Focus

1. **Redis Lua segment lock contention & wrong-token release:** Two concurrent holds for overlapping `[1,3)` and `[2,4)` MUST allow exactly 1 winner; `[1,3)` and `[3,5)` MUST both succeed; calling release with a mismatched token MUST leave the active lock untouched — pinned in **Task 1**.
2. **Stale DB hold after Redis TTL expiry (second 601 race):** If a booking's `thoi_han_thanh_toan` passed and Redis key expired before the 30s cron ran, a new passenger booking the same seat MUST lazily expire the stale `CHO_THANH_TOAN` row inside the transaction and succeed without `23P01` error — pinned in **Task 2**.
3. **Webhook replay storm (10x duplicate callbacks) & forged HMAC signature:** Forged signature returns `401`; amount mismatch returns `400`; 10 concurrent identical webhooks with the same `MaGiaoDich` MUST create exactly 1 `ThanhToan`, 1 `HoaDon`, 1 `VeXe`, and 1 `LichSuDiemThuong` entry — pinned in **Task 3**.
4. **Late payment webhook (`DOI_SOAT`) isolation:** A valid signed webhook arriving 1 second after `thoi_han_thanh_toan` MUST NOT issue `VeXe`, MUST set `DatVe.trang_thai = 'DOI_SOAT'` and `ThanhToan.trang_thai = 'DOI_SOAT'`, and MUST keep the seat free for other buyers — pinned in **Task 3**.
5. **Counter (`TAI_QUAY`) cash sale vs. active online Redis hold:** A counter clerk attempting synchronous cash booking for a seat currently locked in Redis by an online passenger MUST be rejected with HTTP `409 SEAT_LOCKED` (zero online-vs-counter double booking), while a walk-in customer (`ma_nguoi_dung = NULL`) on a free seat MUST still persist `ThongBao` via `nguoi_nhan_lien_he` — pinned in **Task 2** & **Task 5**.

---

## File Structure

### Backend (`BusFlow-Backend/`)
- `src/lib/pricing.ts` — Deterministic segment fare & seat-type multiplier calculation.
- `src/lib/qr.ts` — `signTicketQr(maVe, maChuyen)` & `verifyTicketQr(rawQr, maChuyen)`.
- `src/modules/booking/{seat-lock.service.ts,booking.service.ts,booking.controller.ts,booking.dto.ts,booking.module.ts}` — Trip search + ranking, segment seat map, Redis Lua hop-locking, online hold & counter synchronous booking.
- `src/queues/hold-expiry.cron.ts` — `@Cron('*/30 * * * * *')` sweep transitioning expired `CHO_THANH_TOAN` bookings to `HET_HAN`.
- `src/realtime/seat-events.gateway.ts` — Socket.IO room `trip:{maChuyen}` broadcasting seat state changes (`HELD`, `SOLD`, `RELEASED`).
- `src/modules/payments/{payment-gateway.adapter.ts,mock-sandbox.adapter.ts,payments.service.ts,payments.controller.ts,payments.dto.ts,payments.module.ts}` — Adapter abstraction, HMAC webhook verification, idempotency, `HoaDon` creation, `DOI_SOAT` isolation.
- `src/modules/tickets/{tickets.service.ts,tickets.controller.ts,ticket-pdf.service.ts,tickets.module.ts}` — `VeXe` issuance, QR PNG + PDF upload to MinIO `busflow` bucket, presigned download URL.
- `src/queues/{connection.ts,notifications.worker.ts,loyalty.worker.ts}` & `src/modules/notifications/{notifications.service.ts,notifications.controller.ts,notifications.module.ts}` — RabbitMQ `busflow.events` topic exchange + DLX + idempotent consumers.

### Frontend (`BusFlow-Frontend/`)
- `apps/user/src/pages/{SearchPage.tsx,TripSeatMapPage.tsx,CheckoutPage.tsx,SandboxPayPage.tsx,MyTicketsPage.tsx}` — Full Passenger booking funnel with 10-minute countdown timer, live seat updates, and QR E-Ticket view.
- `apps/admin/src/pages/CounterBookingPage.tsx` — Counter (`TAI_QUAY`/`DAI_LY`) rapid booking, walk-in customer lookup, cash confirmation, and printable QR ticket.
- `apps/landing/app/{page.tsx,layout.tsx}` — Next.js SEO landing page fetching featured routes from `api:4000` and linking into `@busflow/user` search.

---

### Task 1: Segment Pricing Engine & Redis Atomic Hop-Lock Service

**Files:**
- Create: `BusFlow-Backend/src/lib/pricing.ts`
- Create: `BusFlow-Backend/src/modules/booking/seat-lock.service.ts`
- Test: `BusFlow-Backend/test/seat-lock.e2e-spec.ts`

**Interfaces:**
- Consumes: `RedisService` (`ioredis`).
- Produces:
  - `calculateSeatFare(baseFare: number, stops: { thuTuDung: number; giaTichLuyTuDau: number }[], thuTuLen: number, thuTuXuong: number, loaiGhe: LoaiGhe): number`
  - `SeatLockService.acquire(params: { maChuyen: string; maGhe: string; thuTuLen: number; thuTuXuong: number; token: string; ttlSeconds?: number }): Promise<boolean>`
  - `SeatLockService.release(params: { maChuyen: string; maGhe: string; thuTuLen: number; thuTuXuong: number; token: string }): Promise<number>`
  - `SeatLockService.getLockedHops(maChuyen: string): Promise<Map<string, Set<number>>>`

- [ ] **Step 1: Write failing unit/integration tests for pricing & Redis Lua lock (covers Review Focus #1)**

```ts
// BusFlow-Backend/test/seat-lock.e2e-spec.ts
describe('SeatLockService (Redis Lua elementary hops)', () => {
  it('allows only 1 winner when two sessions race to lock overlapping [1,3) and [2,4)', async () => {
    const [ok1, ok2] = await Promise.all([
      seatLock.acquire({ maChuyen: 't1', maGhe: 'g1', thuTuLen: 1, thuTuXuong: 3, token: 'tokA' }),
      seatLock.acquire({ maChuyen: 't1', maGhe: 'g1', thuTuLen: 2, thuTuXuong: 4, token: 'tokB' }),
    ]);
    expect([ok1, ok2].filter(Boolean)).toHaveLength(1);
  });

  it('allows concurrent locks on adjacent non-overlapping segments [1,3) and [3,5)', async () => {
    expect(await seatLock.acquire({ maChuyen: 't2', maGhe: 'g1', thuTuLen: 1, thuTuXuong: 3, token: 'tokA' })).toBe(true);
    expect(await seatLock.acquire({ maChuyen: 't2', maGhe: 'g1', thuTuLen: 3, thuTuXuong: 5, token: 'tokB' })).toBe(true);
  });

  it('refuses to release a lock when token does not match owner', async () => {
    await seatLock.acquire({ maChuyen: 't3', maGhe: 'g1', thuTuLen: 1, thuTuXuong: 3, token: 'ownerTok' });
    expect(await seatLock.release({ maChuyen: 't3', maGhe: 'g1', thuTuLen: 1, thuTuXuong: 3, token: 'wrongTok' })).toBe(0);
    expect(await seatLock.release({ maChuyen: 't3', maGhe: 'g1', thuTuLen: 1, thuTuXuong: 3, token: 'ownerTok' })).toBe(2);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- seat-lock.e2e-spec.ts`
Expected: FAIL (cannot find module).

- [ ] **Step 3: Implement `calculateSeatFare` and `SeatLockService` with exact Redis Lua scripts**

Acquire Lua script:
```lua
for i = 1, #KEYS do
  if redis.call('EXISTS', KEYS[i]) == 1 then return 0 end
end
for i = 1, #KEYS do
  redis.call('SET', KEYS[i], ARGV[1], 'NX', 'EX', tonumber(ARGV[2]))
end
return 1
```
Release Lua script:
```lua
local deleted = 0
for i = 1, #KEYS do
  if redis.call('GET', KEYS[i]) == ARGV[1] then
    deleted = deleted + redis.call('DEL', KEYS[i])
  end
end
return deleted
```
Default `ttlSeconds = 600`. Key pattern: `seat_lock:${maChuyen}:${maGhe}:${hop}`.

- [ ] **Step 4: Run test to verify pass**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- seat-lock.e2e-spec.ts`
Expected: PASS (3/3).

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Backend/src/lib/pricing.ts BusFlow-Backend/src/modules/booking/seat-lock.service.ts BusFlow-Backend/test/seat-lock.e2e-spec.ts
git commit -m "feat(booking): add segment pricing calculator and atomic Redis Lua seat lock"
```

---

### Task 2: Trip Search Ranking, Segment Seat Map, Online Hold & Counter Booking + Hold-Expiry Cron

**Files:**
- Create: `BusFlow-Backend/src/modules/booking/{booking.module.ts,booking.controller.ts,booking.service.ts,booking.dto.ts}`
- Create: `BusFlow-Backend/src/queues/hold-expiry.cron.ts`
- Create: `BusFlow-Backend/src/realtime/seat-events.gateway.ts`
- Modify: `BusFlow-Backend/src/app.module.ts`
- Test: `BusFlow-Backend/test/booking.e2e-spec.ts`

**Interfaces:**
- Consumes: `PrismaService`, `PrismaReadService`, `SeatLockService`, `calculateSeatFare`, `JwtAuthGuard`, `RolesGuard`, `PositionsGuard`.
- Produces:
  - `GET /api/v1/trips/search?fromStopId&toStopId&date&loaiXe?&minPrice?&maxPrice?&sort=recommended|price|time` (public, uses `PrismaReadService`, ranks trips by score = availableSeats ratio + price competitiveness + departure proximity)
  - `GET /api/v1/trips/:maChuyen/seats?fromStopId&toStopId` (queries Primary + Redis `getLockedHops`, returns each seat as `TRONG | DANG_GIU | DA_BAN`)
  - `POST /api/v1/bookings/hold` (`HANH_KHACH` — `{ maChuyen, maTramLen, maTramXuong, maGheList: string[], diemSuDung?: number } -> { maDatVe, maTokenGiuCho, thoiHanThanhToan, tongTien, chiTiet }`)
  - `POST /api/v1/bookings/counter` (`BAN_VE`, `ADMIN` — synchronous booking + cash/transfer payment for `TAI_QUAY` or `DAI_LY`, supports walk-in `khachHang: { hoTen, soDienThoai, email? }`)
  - `DELETE /api/v1/bookings/:maDatVe/hold` (releases Redis lock by token & cancels pending booking)

- [ ] **Step 1: Write failing Booking e2e tests (covers Review Focus #2 & #5)**

```ts
// BusFlow-Backend/test/booking.e2e-spec.ts
describe('Booking search, hold, lazy expiry & counter conflict', () => {
  it('freezes ChiTietDatVe.gia_ve at hold creation even if ChuyenXe.gia_ve_co_ban changes later', async () => {
    const hold = await request(server).post('/api/v1/bookings/hold').set('Authorization', `Bearer ${passengerToken}`).send({
      maChuyen, maTramLen: s1, maTramXuong: s3, maGheList: [seatA1],
    }).expect(201);
    await prisma.chuyenXe.update({ where: { maChuyen }, data: { giaVeCoBan: 999000 } });
    const saved = await prisma.chiTietDatVe.findFirstOrThrow({ where: { maDatVe: hold.body.maDatVe } });
    expect(Number(saved.giaVe)).toBe(Number(hold.body.chiTiet[0].giaVe));
  });

  it('lazily expires a stale CHO_THANH_TOAN booking whose thoi_han_thanh_toan passed before cron runs', async () => {
    await prisma.datVe.update({ where: { maDatVe: holdId }, data: { thoiHanThanhToan: new Date(Date.now() - 5000) } });
    await seatLock.release({ maChuyen, maGhe: seatA1, thuTuLen: 1, thuTuXuong: 3, token: holdToken });
    await request(server).post('/api/v1/bookings/hold').set('Authorization', `Bearer ${passenger2Token}`).send({
      maChuyen, maTramLen: s1, maTramXuong: s3, maGheList: [seatA1],
    }).expect(201);
  });

  it('rejects counter cash sale with 409 SEAT_LOCKED when online passenger holds seat in Redis', async () => {
    await request(server).post('/api/v1/bookings/hold').set('Authorization', `Bearer ${passengerToken}`).send({
      maChuyen, maTramLen: s1, maTramXuong: s3, maGheList: [seatA2],
    }).expect(201);
    await request(server).post('/api/v1/bookings/counter').set('Authorization', `Bearer ${banVeToken}`).send({
      maChuyen, maTramLen: s1, maTramXuong: s3, maGheList: [seatA2], kenhBan: 'TAI_QUAY', phuongThuc: 'TIEN_MAT',
      khachHang: { hoTen: 'Khach Quay', soDienThoai: '0988777666' },
    }).expect(409);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- booking.e2e-spec.ts`
Expected: FAIL (`404 Not Found`).

- [ ] **Step 3: Implement `BookingService`, `BookingController`, `HoldExpiryCron`, and `SeatEventsGateway`**

Inside `createHold`: validate `maGhe` belongs to `ChuyenXe.maXe` and `thuTuLen < thuTuXuong`; acquire Redis Lua locks for all requested seats (rollback already-acquired seats if any fails); open PostgreSQL transaction that first lazily expires stale `CHO_THANH_TOAN` rows (`thoi_han_thanh_toan < NOW()`), computes frozen `giaVe` + optional `diemSuDung` discount (`<= KhachHang.tongDiem` and `<= 50%` of gross fare), inserts `DatVe` + `ChiTietDatVe`; release Redis locks if DB transaction throws; emit Socket.IO `seat:updated`.

- [ ] **Step 4: Run test to verify pass**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- booking.e2e-spec.ts`
Expected: PASS (3/3).

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Backend/src/modules/booking BusFlow-Backend/src/queues/hold-expiry.cron.ts BusFlow-Backend/src/realtime BusFlow-Backend/test/booking.e2e-spec.ts BusFlow-Backend/src/app.module.ts
git commit -m "feat(booking): add trip search, segment seat map, Redis/ACID hold, counter booking, and expiry cron"
```

---

### Task 3: Payment Gateway Adapter, HMAC Webhook Idempotency, `HoaDon` & Late-Payment `DOI_SOAT`

**Files:**
- Create: `BusFlow-Backend/src/modules/payments/{payment-gateway.adapter.ts,mock-sandbox.adapter.ts,payments.service.ts,payments.controller.ts,payments.dto.ts,payments.module.ts}`
- Create: `BusFlow-Backend/src/lib/qr.ts`
- Create: `BusFlow-Backend/src/modules/tickets/{tickets.module.ts,tickets.service.ts,tickets.controller.ts,ticket-pdf.service.ts}`
- Modify: `BusFlow-Backend/src/app.module.ts`
- Test: `BusFlow-Backend/test/payments-webhook.e2e-spec.ts`

**Interfaces:**
- Consumes: `PrismaService`, `SeatLockService`, `MinioService`, `RabbitMqService` (stubbed/real publish `booking.confirmed`).
- Produces:
  - `PaymentGatewayAdapter` interface: `createCheckout(input): Promise<{ paymentUrl, maGiaoDich }>`, `verifyWebhookSignature(payload, signature): boolean`, `requestRefund(input): Promise<{ maGiaoDichHoan, status: 'THANH_CONG' | 'CHO_HOAN' | 'LOI' }>`
  - `POST /api/v1/payments/checkout` (`{ maDatVe, phuongThuc } -> { paymentUrl, maGiaoDich }`)
  - `POST /api/v1/payments/webhook/:provider` (public, HMAC-SHA256 verified via `X-BusFlow-Signature`)
  - `GET /api/v1/tickets/my`, `GET /api/v1/tickets/:maVe`, `GET /api/v1/tickets/:maVe/pdf`
  - `signTicketQr(maVe: string, maChuyen: string): string` & `verifyTicketQr(rawQr: string, maChuyen: string): { valid: boolean; maVe?: string }`

- [ ] **Step 1: Write failing Payment Webhook & Ticket Issuance tests (covers Review Focus #3 & #4)**

```ts
// BusFlow-Backend/test/payments-webhook.e2e-spec.ts
describe('Payments Webhook Idempotency, HMAC & Late DOI_SOAT', () => {
  it('rejects forged HMAC signature with 401 and amount mismatch with 400', async () => {
    await request(server).post('/api/v1/payments/webhook/SANDBOX')
      .set('x-busflow-signature', 'bad-sig').send(validPayload).expect(401);
    await request(server).post('/api/v1/payments/webhook/SANDBOX')
      .set('x-busflow-signature', sign(wrongAmountPayload)).send(wrongAmountPayload).expect(400);
  });

  it('handles 10 concurrent identical webhooks idempotently: creates exactly 1 ThanhToan, 1 HoaDon, 1 VeXe', async () => {
    const sig = sign(validPayload);
    await Promise.all(Array.from({ length: 10 }, () =>
      request(server).post('/api/v1/payments/webhook/SANDBOX').set('x-busflow-signature', sig).send(validPayload)
    ));
    expect(await prisma.thanhToan.count({ where: { maGiaoDich: validPayload.maGiaoDich } })).toBe(1);
    expect(await prisma.hoaDon.count({ where: { maDatVe: validPayload.maDatVe } })).toBe(1);
    expect(await prisma.veXe.count({ where: { chiTiet: { maDatVe: validPayload.maDatVe } } })).toBe(1);
  });

  it('isolates late payment arriving after thoi_han_thanh_toan into DOI_SOAT without issuing VeXe', async () => {
    await prisma.datVe.update({ where: { maDatVe: lateBookingId }, data: { thoiHanThanhToan: new Date(Date.now() - 2000) } });
    const res = await request(server).post('/api/v1/payments/webhook/SANDBOX')
      .set('x-busflow-signature', sign(latePayload)).send(latePayload).expect(200);
    expect(res.body.status).toBe('DOI_SOAT');
    expect(await prisma.veXe.count({ where: { chiTiet: { maDatVe: lateBookingId } } })).toBe(0);
    const dv = await prisma.datVe.findUniqueOrThrow({ where: { maDatVe: lateBookingId } });
    expect(dv.trangThai).toBe('DOI_SOAT');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- payments-webhook.e2e-spec.ts`
Expected: FAIL (`404 Not Found`).

- [ ] **Step 3: Implement `MockSandboxPaymentAdapter`, `PaymentsService`, `TicketsService`, `TicketPdfService` (MinIO upload), and `qr.ts`**

Inside webhook handler: (1) verify HMAC via `crypto.timingSafeEqual`; (2) check existing `ThanhToan` by `maGiaoDich` — if already `THANH_CONG`/`DOI_SOAT`, return `{ idempotent: true }`; (3) inside PostgreSQL serializable/row-locked (`SELECT ... FOR UPDATE`) transaction on `DatVe`: check exact `soTien === Number(datVe.tongTien)`; if `NOW() > datVe.thoiHanThanhToan` OR `datVe.trangThai !== 'CHO_THANH_TOAN'`, insert `ThanhToan(DOI_SOAT)` and update `DatVe(DOI_SOAT)` with zero `VeXe`; otherwise insert `ThanhToan(THANH_CONG)`, `HoaDon(DA_LAP)`, update `DatVe` & `ChiTietDatVe` → `DA_THANH_TOAN`, deduct redeemed points (`DOI_UU_DAI`) if `diemSuDung > 0`, and issue 1 `VeXe` with signed `MaQR` per `ChiTietDatVe`; (4) AFTER `COMMIT`, release Redis lock using `datVe.maTokenGiuCho`, upload E-ticket PDF to MinIO, and publish `booking.confirmed` event to RabbitMQ.

- [ ] **Step 4: Run test to verify pass**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- payments-webhook.e2e-spec.ts`
Expected: PASS (3/3).

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Backend/src/modules/payments BusFlow-Backend/src/modules/tickets BusFlow-Backend/src/lib/qr.ts BusFlow-Backend/test/payments-webhook.e2e-spec.ts BusFlow-Backend/src/app.module.ts
git commit -m "feat(payments,tickets): add HMAC webhook idempotency, DOI_SOAT isolation, signed QR, and MinIO E-Ticket PDF"
```

---

### Task 4: RabbitMQ Event Topology, Async Notifications & Loyalty Ledger Workers

**Files:**
- Create: `BusFlow-Backend/src/queues/{connection.ts,notifications.worker.ts,loyalty.worker.ts}`
- Create: `BusFlow-Backend/src/modules/notifications/{notifications.module.ts,notifications.service.ts,notifications.controller.ts,notification.adapter.ts}`
- Modify: `BusFlow-Backend/src/app.module.ts`
- Test: `BusFlow-Backend/test/rabbitmq-workers.e2e-spec.ts`

**Interfaces:**
- Consumes: `RabbitMqService` (`src/config/rabbitmq.ts`), `PrismaService`, `booking.confirmed` event (`{ eventId, maDatVe, maKhachHang, maNguoiDung?, lienHe, maChuyen, tongTienThucTra }`).
- Produces:
  - Durable topic exchange `busflow.events` + DLX `busflow.dlx`, queues `q.notifications` and `q.loyalty`.
  - `GET /api/v1/notifications/my`, `GET /api/v1/loyalty/my` (`HANH_KHACH`).
  - Idempotent writes to `ThongBao` (`UNIQUE ma_su_kien`, nullable `ma_nguoi_dung` + `nguoi_nhan_lien_he` for walk-ins) and `LichSuDiemThuong` (`UNIQUE ma_su_kien`) + atomic increment of `KhachHang.tong_diem` and membership tier upgrade (`DONG < 100`, `BAC >= 100`, `VANG >= 500`, `KIM_CUONG >= 1500`).

- [ ] **Step 1: Write failing RabbitMQ worker idempotency & walk-in notification test (covers Review Focus #5)**

```ts
// BusFlow-Backend/test/rabbitmq-workers.e2e-spec.ts
describe('RabbitMQ Notification & Loyalty Workers', () => {
  it('processes duplicate booking.confirmed eventId only once for both ThongBao and LichSuDiemThuong', async () => {
    const evt = { eventId: 'evt-booking-dup-1', maDatVe, maKhachHang, maNguoiDung, lienHe: '0912345678', maChuyen, tongTienThucTra: 350000 };
    await rabbit.publish('booking.confirmed', evt);
    await rabbit.publish('booking.confirmed', evt);
    await waitForCount(() => prisma.lichSuDiemThuong.count({ where: { maSuKien: 'loyalty:evt-booking-dup-1' } }), 1);
    expect(await prisma.lichSuDiemThuong.count({ where: { maSuKien: 'loyalty:evt-booking-dup-1' } })).toBe(1);
    expect(await prisma.thongBao.count({ where: { maSuKien: 'notify:evt-booking-dup-1' } })).toBe(1);
  });

  it('persists ThongBao with nguoi_nhan_lien_he for walk-in TAI_QUAY customer (maNguoiDung = null)', async () => {
    await rabbit.publish('booking.confirmed', {
      eventId: 'evt-walkin-1', maDatVe: walkinDatVe, maKhachHang: walkinKh, maNguoiDung: null, lienHe: '0988111222', maChuyen, tongTienThucTra: 200000,
    });
    await waitForCount(() => prisma.thongBao.count({ where: { maSuKien: 'notify:evt-walkin-1' } }), 1);
    const tb = await prisma.thongBao.findUniqueOrThrow({ where: { maSuKien: 'notify:evt-walkin-1' } });
    expect(tb.maNguoiDung).toBeNull();
    expect(tb.nguoiNhanLienHe).toBe('0988111222');
    expect(tb.trangThai).toBe('DA_GUI');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- rabbitmq-workers.e2e-spec.ts`
Expected: FAIL (workers not implemented).

- [ ] **Step 3: Implement queue topology setup (`src/queues/connection.ts` using `RabbitMqService`), `NotificationsWorker`, `LoyaltyWorker`, and `NotificationsModule`**

Bind `q.notifications` and `q.loyalty` with `x-dead-letter-exchange: busflow.dlx`, manual `ack`/`nack`, and catch Prisma `P2002` on `maSuKien` as clean idempotent `ack`.

- [ ] **Step 4: Run test to verify pass**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- rabbitmq-workers.e2e-spec.ts`
Expected: PASS (2/2).

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Backend/src/queues BusFlow-Backend/src/modules/notifications BusFlow-Backend/test/rabbitmq-workers.e2e-spec.ts BusFlow-Backend/src/app.module.ts
git commit -m "feat(queues): add RabbitMQ notification and loyalty ledger workers with idempotency"
```

---

### Task 5: Passenger Booking Portal (`apps/user`), Counter Booking (`apps/admin`) & SEO Landing (`apps/landing`)

**Files:**
- Create: `BusFlow-Frontend/apps/user/src/{App.tsx,pages/SearchPage.tsx,pages/TripSeatMapPage.tsx,pages/CheckoutPage.tsx,pages/SandboxPayPage.tsx,pages/MyTicketsPage.tsx}`
- Create: `BusFlow-Frontend/apps/admin/src/pages/CounterBookingPage.tsx`
- Modify: `BusFlow-Frontend/apps/admin/src/App.tsx`
- Create: `BusFlow-Frontend/apps/landing/app/{layout.tsx,page.tsx}`
- Test: `BusFlow-Frontend/apps/user/src/__tests__/booking-flow.test.tsx`

**Interfaces:**
- Consumes: `@busflow/ui`, `/api/v1/trips/search`, `/api/v1/trips/:id/seats`, `/api/v1/bookings/hold`, `/api/v1/bookings/counter`, `/api/v1/payments/checkout`, `/api/v1/payments/webhook/SANDBOX`, `/api/v1/tickets/my`, Socket.IO `/seats`.
- Produces: Complete Passenger SPA (`:8080`), Counter Sales screen (`:8081/counter`), and Next.js Landing (`:3000`).

- [ ] **Step 1: Write failing Frontend Vitest flow test for seat selection, 10-minute hold timer, and QR ticket display**

```tsx
// BusFlow-Frontend/apps/user/src/__tests__/booking-flow.test.tsx
describe('Passenger Booking Portal', () => {
  it('renders available/held/sold seats and starts 10:00 countdown after hold', async () => {
    renderSeatMapWithMockApi();
    expect(await screen.findByRole('button', { name: /A1/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /A2/i })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /A1/i }));
    fireEvent.click(screen.getByRole('button', { name: /giữ chỗ/i }));
    expect(await screen.findByText(/09:5\d|10:00/)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run Vitest to verify failure**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml run --rm frontend-user sh -c "npm test -- --run"`
Expected: FAIL (pages not created).

- [ ] **Step 3: Implement Passenger SPA (`SearchPage`, `TripSeatMapPage` with Socket.IO live status, `CheckoutPage` with loyalty point toggle & 600s countdown, `SandboxPayPage` simulating HMAC webhook trigger, `MyTicketsPage` rendering QR + PDF download), Admin `CounterBookingPage`, and Next.js `landing`**

- [ ] **Step 4: Run Vitest and full Docker stack health verification**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml up -d --build` ; `make -C BusFlow-Infra health`
Expected: Vitest PASS; `:4000/health`, `:8080`, `:8081`, `:3000` all return HTTP 200.

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Frontend
git commit -m "feat(frontend): add Passenger booking portal, Counter sales UI, and Landing page"
```
