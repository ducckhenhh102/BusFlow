# BusFlow Phase 3: Atomic QR Boarding (+ Driver PWA), Cancel/Reschedule/Refund, Cargo, Surcharges, Reviews & Bulk Disruption Alerts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver live trip execution and after-sales operations: online-only atomic QR ticket scanning (`NhatKySoatVe`), driver actual departure/arrival recording, passenger & CSKH cancel/reschedule (`YeuCauDoiHuy`) with strictly separated refund tracking (`HoanTien`), consignment cargo (`HangKyGui`) with luggage-bay weight enforcement and QR waybills, surcharges/fines (`PhuThuPhat`), post-trip reviews (`DanhGia`), bulk schedule-change notifications via RabbitMQ, and the Web Mobile PWA QR Scanner + After-Sales/Cargo UIs.

**Architecture:** `boarding` verifies QR HMAC signatures and performs conditional atomic PostgreSQL updates (`WHERE trang_thai = 'HIEU_LUC'`) inside a transaction that appends immutable `NhatKySoatVe` rows. `afterSales` separates `YeuCauDoiHuy` from `HoanTien`, preserves historical tickets (`DA_DOI` + replacement `VeXe`), and supports both zero/negative-diff single-transaction reschedules and positive-diff top-up webhooks. `cargo` enforces `SUM(khoi_luong) <= Xe.tai_trong_khoang_hang` under a row lock on `ChuyenXe`.

**Tech Stack:** NestJS 10, Prisma 6, Redis 7, RabbitMQ, React 18 + Vite + Tailwind (`@busflow/admin`, `@busflow/user`), `html5-qrcode`, `qrcode`, Jest + Supertest, Vitest.

**Spec:** [2026-12-12-busflow-architecture-design.md](file:///d:/web/BusFlow/docs/superpowers/specs/2026-12-12-busflow-architecture-design.md)

## Global Constraints

- Driver/conductor (`TAI_XE`, `PHU_XE`) MAY ONLY scan QR tickets for a `MaChuyen` where they have an active row in `PhanCongChuyenXe`; scanning for an unassigned trip MUST return HTTP `403`.
- QR boarding is strictly online-only; concurrent double-scans of the same `MaQR` MUST produce at most one `HOP_LE` and all others `DA_SU_DUNG`, logging every attempt into append-only `NhatKySoatVe` (zero UPDATE/DELETE endpoints).
- Rescheduling MUST NOT overwrite an existing `VeXe`; mark old `VeXe`/`ChiTietDatVe` = `DA_DOI`, keep history, and issue a new `VeXe` with a new `MaQR`. If top-up payment is required, hold new seat while keeping old ticket `HIEU_LUC` until top-up webhook confirms.
- `YeuCauDoiHuy.trang_thai` and `HoanTien.trang_thai` MUST remain strictly separated; never mark `HoanTien = THANH_CONG` until `PaymentGatewayAdapter.requestRefund` confirms success.
- Partial cancellation of 1 ticket in a multi-seat `DatVe` refunds only that ticket's cash-paid share and transitions `DatVe.trang_thai` to `DA_HUY` ONLY when zero active tickets remain.
- `SUM(HangKyGui.khoi_luong WHERE trang_thai <> 'DA_HUY') + newWeight <= Xe.tai_trong_khoang_hang`; exceeding capacity MUST return HTTP `409` with next-trip suggestions on the same route.
- `DanhGia` is allowed ONLY once (`UNIQUE ma_ve`) after `ChuyenXe.trang_thai === 'HOAN_THANH'` for the ticket's owning passenger.

## Review Focus

1. **Concurrent QR double-scan race (5 simultaneous scanners on 1 ticket):** Exactly 1 request MUST return `HOP_LE` and 4 MUST return `DA_SU_DUNG` with prior scan timestamp; `NhatKySoatVe` MUST contain all 5 immutable rows — pinned in **Task 1**.
2. **Unassigned driver scanning a valid ticket & wrong-trip / cancelled / forged QR:** Unassigned driver returns `403`; valid QR on wrong trip logs `SAI_CHUYEN`; cancelled ticket logs `DA_HUY`; forged HMAC logs `KHONG_HOP_LE` (`maVe = null`) — pinned in **Task 1**.
3. **Reschedule atomicity & separated refund failure state:** When gateway `requestRefund` returns `LOI`, `YeuCauDoiHuy` transitions to `HOAN_TAT` (seat released) while `HoanTien.trang_thai` stays `LOI` (never `THANH_CONG`); when a reschedule target seat is taken, the original ticket MUST remain `HIEU_LUC` untouched — pinned in **Task 2**.
4. **Partial cancellation + loyalty clawback floor at 0:** Cancelling 1 of 2 tickets in a `DatVe` leaves `DatVe.trang_thai = 'DA_THANH_TOAN'`; clawing back earned points when customer already spent them writes a negative `DIEU_CHINH_HUY` ledger entry and floors `KhachHang.tong_diem` at `0` (never negative) — pinned in **Task 2**.
5. **Concurrent cargo intake exceeding `TaiTrongKhoangHang`:** Two concurrent requests whose combined weight exceeds remaining luggage bay capacity MUST allow only 1 under `SELECT ... FOR UPDATE` on `ChuyenXe` and reject the other with HTTP `409` plus suggested next trips — pinned in **Task 3**.

---

## File Structure

### Backend (`BusFlow-Backend/`)
- `src/modules/boarding/{boarding.module.ts,boarding.controller.ts,boarding.service.ts,boarding.dto.ts}` — Driver assigned-trip list, passenger manifest by pickup/dropoff stop, atomic QR scan (`NhatKySoatVe`), actual departure (`DANG_CHAY`) & arrival (`HOAN_THANH`).
- `src/modules/afterSales/{after-sales.module.ts,after-sales.controller.ts,after-sales.service.ts,after-sales.dto.ts,policy-evaluator.ts}` — `YeuCauDoiHuy` (self-service in-policy + CSKH out-of-policy approval), `HoanTien` tracking & accounting retry, `DanhGia` post-trip review.
- `src/modules/cargo/{cargo.module.ts,cargo.controller.ts,cargo.service.ts,cargo.dto.ts}` — `HangKyGui` intake (capacity check + QR waybill + tariff calculation) & status transitions, `PhuThuPhat` creation & shift summary.
- `src/modules/schedules/schedules.service.ts` (Modify) — Add `updateScheduleDisruption()` (change departure time / `congDon` + publish deduplicated `trip.schedule_changed` to RabbitMQ) and `cancelTrip()` (bulk 100% fee-waived `HoanTien` `HUY_CHUYEN_NHA_XE`).
- `src/queues/notifications.worker.ts` & `loyalty.worker.ts` (Modify) — Consume `trip.schedule_changed`, `refund.updated`, and `ticket.cancelled` (loyalty clawback with 0-floor).

### Frontend (`BusFlow-Frontend/`)
- `apps/admin/src/pages/DriverPwaScannerPage.tsx` — Mobile-responsive PWA view for `TAI_XE`/`PHU_XE`: assigned trips, boarding manifest by stop, live camera QR scanner (`html5-qrcode`) with green/red audio-visual feedback, Start/Complete Trip buttons.
- `apps/admin/src/pages/{CargoPage.tsx,SurchargesPage.tsx,AfterSalesQueuePage.tsx}` — Cargo intake + QR waybill print, Surcharges/Fines, CSKH exception queue.
- `apps/user/src/pages/{CancelReschedulePage.tsx,ReviewTripPage.tsx}` — Passenger self-service cancel/reschedule wizard + 1–5 star trip review form.

---

### Task 1: Atomic QR Ticket Boarding & Trip Execution (`boarding`)

**Files:**
- Create: `BusFlow-Backend/src/modules/boarding/{boarding.module.ts,boarding.controller.ts,boarding.service.ts,boarding.dto.ts}`
- Modify: `BusFlow-Backend/src/app.module.ts`
- Test: `BusFlow-Backend/test/boarding-qr.e2e-spec.ts`

**Interfaces:**
- Consumes: `PrismaService`, `verifyTicketQr` (`src/lib/qr.ts`), `RabbitMqService` (publishes `trip.completed`), `JwtAuthGuard`, `PositionsGuard` (`TAI_XE`, `PHU_XE`).
- Produces:
  - `GET /api/v1/boarding/my-trips` (assigned trips for current `maNhanVien`)
  - `GET /api/v1/boarding/trips/:maChuyen/manifest` (passengers grouped by `maTramLen`/`maTramXuong` + boarded counts)
  - `POST /api/v1/boarding/trips/:maChuyen/scan` (`{ maQR } -> { ketQua, message, ve?: { soGhe, hoTen, tramLen, tramXuong, daQuetLuc? } }`)
  - `POST /api/v1/boarding/trips/:maChuyen/depart` (sets `gioDiThucTe = NOW()`, `trangThai = 'DANG_CHAY'`)
  - `POST /api/v1/boarding/trips/:maChuyen/complete` (sets `gioDenThucTe = NOW()`, `trangThai = 'HOAN_THANH'`, publishes `trip.completed`)

- [ ] **Step 1: Write failing QR Boarding concurrency & authorization tests (covers Review Focus #1 & #2)**

```ts
// BusFlow-Backend/test/boarding-qr.e2e-spec.ts
describe('Atomic QR Boarding & NhatKySoatVe', () => {
  it('blocks unassigned driver from scanning with HTTP 403', async () => {
    await request(server).post(`/api/v1/boarding/trips/${maChuyen}/scan`)
      .set('Authorization', `Bearer ${unassignedDriverToken}`)
      .send({ maQR: validQr })
      .expect(403);
  });

  it('allows exactly 1 HOP_LE and 4 DA_SU_DUNG under 5 concurrent scans and records all 5 NhatKySoatVe rows', async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () =>
      request(server).post(`/api/v1/boarding/trips/${maChuyen}/scan`)
        .set('Authorization', `Bearer ${assignedDriverToken}`)
        .send({ maQR: validQr })
    ));
    const codes = results.map((r) => r.body.ketQua);
    expect(codes.filter((c) => c === 'HOP_LE')).toHaveLength(1);
    expect(codes.filter((c) => c === 'DA_SU_DUNG')).toHaveLength(4);
    expect(await prisma.nhatKySoatVe.count({ where: { maChuyen, maQrNhap: validQr } })).toBe(5);
  });

  it('logs SAI_CHUYEN, DA_HUY, and KHONG_HOP_LE accurately without throwing 500', async () => {
    const wrong = await scanQr(assignedDriverToken, maChuyen, otherTripQr);
    expect(wrong.body.ketQua).toBe('SAI_CHUYEN');
    const cancelled = await scanQr(assignedDriverToken, maChuyen, cancelledQr);
    expect(cancelled.body.ketQua).toBe('DA_HUY');
    const forged = await scanQr(assignedDriverToken, maChuyen, 'BF.fake.1234.deadbeef');
    expect(forged.body.ketQua).toBe('KHONG_HOP_LE');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- boarding-qr.e2e-spec.ts`
Expected: FAIL (`404 Not Found`).

- [ ] **Step 3: Implement `BoardingModule`, `BoardingController`, and `BoardingService`**

Verify `PhanCongChuyenXe` membership first (`403` if absent). Verify QR HMAC format; if invalid, insert `NhatKySoatVe(KHONG_HOP_LE, maVe=null)` and return. Otherwise, inside `prisma.$transaction`: execute atomic `UPDATE ve_xe SET trang_thai = 'DA_LEN_XE' WHERE ma_ve = $1 AND trang_thai = 'HIEU_LUC' RETURNING ma_ve, ma_chi_tiet`; if 1 row updated, also update `chi_tiet_dat_ve.trang_thai = 'DA_LEN_XE'` and insert `NhatKySoatVe(HOP_LE)`; if 0 rows updated, inspect current `ve_xe.trang_thai` (`DA_LEN_XE` → `DA_SU_DUNG` with first scan time, `DA_HUY`/`DA_DOI` → `DA_HUY`) and insert `NhatKySoatVe`. Expose NO update/delete endpoints on `NhatKySoatVe`.

- [ ] **Step 4: Run test to verify pass**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- boarding-qr.e2e-spec.ts`
Expected: PASS (3/3).

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Backend/src/modules/boarding BusFlow-Backend/test/boarding-qr.e2e-spec.ts BusFlow-Backend/src/app.module.ts
git commit -m "feat(boarding): add online-only atomic QR ticket scanning and trip departure/arrival"
```

---

### Task 2: Cancel, Reschedule (`YeuCauDoiHuy`), Separated Refunds (`HoanTien`), Loyalty Clawback & Reviews (`DanhGia`)

**Files:**
- Create: `BusFlow-Backend/src/modules/afterSales/{after-sales.module.ts,after-sales.controller.ts,after-sales.service.ts,after-sales.dto.ts,policy-evaluator.ts}`
- Modify: `BusFlow-Backend/src/modules/payments/payments.service.ts` (handle reschedule top-up webhook completion)
- Modify: `BusFlow-Backend/src/queues/loyalty.worker.ts` (handle `ticket.cancelled` clawback floored at 0)
- Modify: `BusFlow-Backend/src/app.module.ts`
- Test: `BusFlow-Backend/test/after-sales.e2e-spec.ts`

**Interfaces:**
- Consumes: `PrismaService`, `SeatLockService`, `PaymentGatewayAdapter`, `RabbitMqService`, `AuditService`, `ChinhSachHeThong` (`HUY_DOI_VE`).
- Produces:
  - `POST /api/v1/after-sales/cancel` (`{ maVe, lyDo? } -> { yeuCau, hoanTien }`)
  - `POST /api/v1/after-sales/reschedule` (`{ maVe, maChuyenMoi, maGheMoi, maTramLenMoi, maTramXuongMoi } -> { yeuCau, veMoi?, topUpCheckoutUrl?, hoanTien? }`)
  - `POST /api/v1/after-sales/requests/:maYeuCau/decision` (`CSKH`, `ADMIN` — approve/reject out-of-policy requests)
  - `POST /api/v1/after-sales/refunds/:maHoanTien/retry` (`KE_TOAN`, `ADMIN`)
  - `POST /api/v1/reviews` (`HANH_KHACH` — `{ maVe, soSao, noiDung? }`), `GET /api/v1/reviews/trip/:maChuyen`
  - `evaluateCancelPolicy(hoursBeforeDeparture: number, policyConfig: CancelPolicyConfig): { eligible: boolean; feePercent: number }`

- [ ] **Step 1: Write failing After-Sales, Separated Refund, Partial Cancel & Review tests (covers Review Focus #3 & #4)**

```ts
// BusFlow-Backend/test/after-sales.e2e-spec.ts
describe('Cancel, Reschedule, Separated Refunds & Reviews', () => {
  it('keeps HoanTien in LOI when partner refund fails while releasing cancelled seat and setting YeuCau HOAN_TAT', async () => {
    mockGateway.setNextRefundResult('LOI');
    const res = await request(server).post('/api/v1/after-sales/cancel')
      .set('Authorization', `Bearer ${passengerToken}`).send({ maVe: ticket24hPlus }).expect(201);
    expect(res.body.yeuCau.trangThai).toBe('HOAN_TAT');
    expect(res.body.hoanTien.trangThai).toBe('LOI');
    expect(Number(res.body.yeuCau.phiXuLy)).toBe(Math.round(ticketFare * 0.1));
  });

  it('keeps original ticket HIEU_LUC when reschedule target seat is unavailable, and issues replacement VeXe without overwriting old ticket on success', async () => {
    await request(server).post('/api/v1/after-sales/reschedule')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maVe: activeTicket, maChuyenMoi: targetTrip, maGheMoi: occupiedSeat, maTramLenMoi: s1, maTramXuongMoi: s3 })
      .expect(409);
    expect((await prisma.veXe.findUniqueOrThrow({ where: { maVe: activeTicket } })).trangThai).toBe('HIEU_LUC');

    const ok = await request(server).post('/api/v1/after-sales/reschedule')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ maVe: activeTicket, maChuyenMoi: targetTrip, maGheMoi: freeSeat, maTramLenMoi: s1, maTramXuongMoi: s3 })
      .expect(201);
    expect(ok.body.veMoi.maVe).not.toBe(activeTicket);
    expect((await prisma.veXe.findUniqueOrThrow({ where: { maVe: activeTicket } })).trangThai).toBe('DA_DOI');
  });

  it('handles partial cancel on 2-seat booking and floors loyalty clawback at 0 without negative tongDiem', async () => {
    await request(server).post('/api/v1/after-sales/cancel')
      .set('Authorization', `Bearer ${multiSeatPassengerToken}`).send({ maVe: seat1Of2Ticket }).expect(201);
    expect((await prisma.datVe.findUniqueOrThrow({ where: { maDatVe: multiSeatDatVe } })).trangThai).toBe('DA_THANH_TOAN');
    await waitForCount(() => prisma.lichSuDiemThuong.count({ where: { loaiBienDong: 'DIEU_CHINH_HUY', maKhachHang: multiSeatKh } }), 1);
    const kh = await prisma.khachHang.findUniqueOrThrow({ where: { maKhachHang: multiSeatKh } });
    expect(kh.tongDiem).toBeGreaterThanOrEqual(0);
  });

  it('allows review only once after trip HOAN_THANH and rejects duplicate review with 409', async () => {
    await request(server).post('/api/v1/reviews').set('Authorization', `Bearer ${passengerToken}`)
      .send({ maVe: uncompletedTripTicket, soSao: 5 }).expect(400);
    await request(server).post('/api/v1/reviews').set('Authorization', `Bearer ${passengerToken}`)
      .send({ maVe: completedTripTicket, soSao: 5, noiDung: 'Xe sach dep' }).expect(201);
    await request(server).post('/api/v1/reviews').set('Authorization', `Bearer ${passengerToken}`)
      .send({ maVe: completedTripTicket, soSao: 4 }).expect(409);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- after-sales.e2e-spec.ts`
Expected: FAIL (`404 Not Found`).

- [ ] **Step 3: Implement `AfterSalesModule`, `PolicyEvaluator`, top-up reschedule webhook branch, and `ticket.cancelled` loyalty clawback**

Reject cancel/reschedule for `DA_LEN_XE` tickets (`409`). For cancel: compute refundable cash portion (`allocatedCashPaid - phiXuLy`), release seat inside transaction (`VeXe = DA_HUY`, `ChiTietDatVe = DA_HUY`; update `DatVe = DA_HUY` only if remaining active tickets `=== 0`), create `HoanTien(CHO_HOAN)`, call `PaymentGatewayAdapter.requestRefund` and persist returned `THANH_CONG | CHO_HOAN | LOI` status, publish `ticket.cancelled` & `refund.updated`. For reschedule: lock new seat first; if `netDiff <= 0`, swap atomically in 1 transaction; if `netDiff > 0`, hold new seat + pending `ChiTietDatVe` + top-up `ThanhToan` while old ticket stays `HIEU_LUC` until webhook commits swap.

- [ ] **Step 4: Run test to verify pass**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- after-sales.e2e-spec.ts`
Expected: PASS (4/4).

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Backend/src/modules/afterSales BusFlow-Backend/src/modules/payments BusFlow-Backend/src/queues/loyalty.worker.ts BusFlow-Backend/test/after-sales.e2e-spec.ts BusFlow-Backend/src/app.module.ts
git commit -m "feat(after-sales): add cancel/reschedule, separated refund tracking, loyalty clawback, and trip reviews"
```

---

### Task 3: Consignment Cargo (`HangKyGui`), Surcharges/Fines (`PhuThuPhat`) & Bulk Schedule-Change Alerts

**Files:**
- Create: `BusFlow-Backend/src/modules/cargo/{cargo.module.ts,cargo.controller.ts,cargo.service.ts,cargo.dto.ts}`
- Modify: `BusFlow-Backend/src/modules/schedules/{schedules.controller.ts,schedules.service.ts}` (add `PATCH /api/v1/schedules/:id/disruption` and `POST /api/v1/schedules/:id/cancel`)
- Modify: `BusFlow-Backend/src/queues/notifications.worker.ts` (consume `trip.schedule_changed`)
- Modify: `BusFlow-Backend/src/app.module.ts`
- Test: `BusFlow-Backend/test/cargo-disruption.e2e-spec.ts`

**Interfaces:**
- Consumes: `PrismaService`, `RabbitMqService`, `AuditService`, `JwtAuthGuard`, `PositionsGuard`.
- Produces:
  - `POST /api/v1/cargo` (`KHO_HANG`, `BAN_VE`, `ADMIN` — calculates tariff by weight × route `cuLy`, checks `TaiTrongKhoangHang`, issues unique `maVanDonQR`)
  - `PATCH /api/v1/cargo/:maHang/status`, `GET /api/v1/cargo?maChuyen`
  - `POST /api/v1/surcharges` (`BAN_VE`, `TAI_XE`, `PHU_XE`, `ADMIN` — creates `PhuThuPhat`), `GET /api/v1/surcharges?maChuyen`
  - `PATCH /api/v1/schedules/:maChuyen/disruption` (`DIEU_HANH`, `ADMIN` — updates `gioKhoiHanh` / `congDon`, fans out deduplicated `ThongBao` via RabbitMQ to all active passengers)
  - `POST /api/v1/schedules/:maChuyen/cancel` (`DIEU_HANH`, `ADMIN` — cancels trip, creates 100% fee-waived `HoanTien` `HUY_CHUYEN_NHA_XE`, notifies all passengers)

- [ ] **Step 1: Write failing Cargo capacity contention & Bulk Disruption tests (covers Review Focus #5)**

```ts
// BusFlow-Backend/test/cargo-disruption.e2e-spec.ts
describe('Cargo Capacity Lock, Surcharges & Bulk Disruption Alerts', () => {
  it('allows only 1 of 2 concurrent 600kg cargo shipments on a 1000kg vehicle and suggests next trips on 409', async () => {
    const [r1, r2] = await Promise.all([
      request(server).post('/api/v1/cargo').set('Authorization', `Bearer ${khoHangToken}`).send(cargo600kg),
      request(server).post('/api/v1/cargo').set('Authorization', `Bearer ${khoHangToken}`).send(cargo600kg),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);
    const rejected = r1.status === 409 ? r1 : r2;
    expect(rejected.body.suggestedTrips).toBeDefined();
  });

  it('fans out deduplicated ThongBao notifications to all active passengers on gate/time disruption', async () => {
    await request(server).patch(`/api/v1/schedules/${tripWith2Passengers}/disruption`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ congDon: 'Cong B2', lyDo: 'Dieu chinh ben' })
      .expect(200);
    await waitForCount(() => prisma.thongBao.count({ where: { maChuyen: tripWith2Passengers } }), 2);
  });

  it('creates 100% fee-waived HoanTien (HUY_CHUYEN_NHA_XE) for paid tickets when ops cancels a trip', async () => {
    await request(server).post(`/api/v1/schedules/${cancellableTrip}/cancel`)
      .set('Authorization', `Bearer ${dieuHanhToken}`).send({ lyDo: 'Bao lu' }).expect(200);
    const refunds = await prisma.hoanTien.findMany({ where: { loaiHoan: 'HUY_CHUYEN_NHA_XE' } });
    expect(refunds.length).toBeGreaterThanOrEqual(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- cargo-disruption.e2e-spec.ts`
Expected: FAIL (`404 Not Found`).

- [ ] **Step 3: Implement `CargoModule`, `SurchargesController`, `disruption`/`cancel` schedule endpoints, and `trip.schedule_changed` consumer**

In `CargoService.create`: run `SELECT ma_chuyen, ma_xe FROM chuyen_xe WHERE ma_chuyen = $1 FOR UPDATE` inside `$transaction`, sum active `HangKyGui.khoi_luong`, compare against `Xe.tai_trong_khoang_hang`; if exceeded, query up to 3 upcoming `MO_BAN`/`SAN_SANG` trips on the same route with remaining capacity and throw `ConflictException({ code: 'CARGO_CAPACITY_EXCEEDED', suggestedTrips })`. Compute `phiCuoc = Math.max(20000, Math.round(khoiLuong * cuLy * 25 / 1000) * 1000)`.

- [ ] **Step 4: Run test to verify pass**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- cargo-disruption.e2e-spec.ts`
Expected: PASS (3/3).

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Backend/src/modules/cargo BusFlow-Backend/src/modules/schedules BusFlow-Backend/src/queues/notifications.worker.ts BusFlow-Backend/test/cargo-disruption.e2e-spec.ts BusFlow-Backend/src/app.module.ts
git commit -m "feat(cargo,schedules): add capacity-locked cargo waybills, surcharges, and bulk disruption/cancel flows"
```

---

### Task 4: Driver PWA QR Scanner (`apps/admin`), Cargo/After-Sales Admin UI & Passenger Cancel/Reschedule/Review UI (`apps/user`)

**Files:**
- Create: `BusFlow-Frontend/apps/admin/src/pages/{DriverPwaScannerPage.tsx,CargoPage.tsx,SurchargesPage.tsx,AfterSalesQueuePage.tsx}`
- Create: `BusFlow-Frontend/apps/user/src/pages/{CancelReschedulePage.tsx,ReviewTripPage.tsx}`
- Modify: `BusFlow-Frontend/apps/admin/src/App.tsx`, `BusFlow-Frontend/apps/user/src/App.tsx`
- Test: `BusFlow-Frontend/apps/admin/src/__tests__/driver-scanner.test.tsx`

**Interfaces:**
- Consumes: `/api/v1/boarding/*`, `/api/v1/after-sales/*`, `/api/v1/cargo/*`, `/api/v1/surcharges/*`, `/api/v1/reviews/*`.
- Produces: Mobile-first Driver PWA QR Scanner route (`/driver/scan`) using `html5-qrcode` + manual fallback input, displaying green `Vé hợp lệ` (seat + stop) or red `Vé đã được sử dụng / Sai chuyến / Không hợp lệ` banner; Cargo, Surcharge, CSKH Queue, and Passenger Cancel/Reschedule/Review screens.

- [ ] **Step 1: Write failing Vitest test for Driver PWA QR Scanner status banners & offline error handling**

```tsx
// BusFlow-Frontend/apps/admin/src/__tests__/driver-scanner.test.tsx
describe('DriverPwaScannerPage', () => {
  it('shows green valid banner with seat number on HOP_LE and red duplicate banner on DA_SU_DUNG', async () => {
    renderScannerWithMockApi({ ketQua: 'HOP_LE', ve: { soGhe: 'A1', hoTen: 'Nguyen A' } });
    await triggerQrScan('BF.v1.aa.bb');
    expect(await screen.findByText(/vé hợp lệ/i)).toBeInTheDocument();
    expect(screen.getByText(/A1/)).toBeInTheDocument();

    mockNextScan({ ketQua: 'DA_SU_DUNG', ve: { daQuetLuc: '2026-12-12T08:05:00Z' } });
    await triggerQrScan('BF.v1.aa.bb');
    expect(await screen.findByText(/đã được sử dụng/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run Vitest to verify failure**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml run --rm frontend-admin sh -c "npm test -- --run"`
Expected: FAIL (component missing).

- [ ] **Step 3: Implement `DriverPwaScannerPage`, `CargoPage`, `SurchargesPage`, `AfterSalesQueuePage`, `CancelReschedulePage`, and `ReviewTripPage`**

Include `navigator.onLine` / network-error catch in `DriverPwaScannerPage` displaying explicit `"Mất kết nối mạng — không thể soát vé offline"` message per spec.

- [ ] **Step 4: Run Vitest & Docker build verification**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml up -d --build frontend-admin frontend-user` ; `docker compose -f BusFlow-Infra/docker-compose.yml run --rm frontend-admin sh -c "npm test -- --run"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Frontend
git commit -m "feat(frontend): add Driver PWA QR scanner, Cargo/Surcharges/CSKH UI, and Passenger after-sales UI"
```
