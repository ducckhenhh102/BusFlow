# BusFlow Phase 4: Enterprise HR, Accounting Reconciliation, Policies/Audit, Dynamic Pricing (`DeXuatGia`) & 24/7 AI Chatbot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver Subsystem 3 (Enterprise Management) and Intelligence modules: HR staff & driver-license expiry tracking (`NhanVien`), `DOI_SOAT` accounting reconciliation & net-revenue / occupancy / on-time KPI reporting (`PrismaReadService`), versioned system policies (`ChinhSachHeThong`) & Audit Log explorer (`NhatKyKiemToan`), rule-based Dynamic Pricing suggestions (`DeXuatGia`) with mandatory leadership approval, grounded 24/7 AI Chatbot with CSKH escalation, and the Executive/Admin Dashboards (`@busflow/admin` + Chatbot widget in `@busflow/user`).

**Architecture:** `analytics` queries `PrismaReadService` (`DATABASE_READ_URL`) to compute Net Ticket Revenue (`ThanhToan(THANH_CONG) - HoanTien(THANH_CONG, loai_hoan != DOI_SOAT_DEN_MUON)`), auxiliary revenue (`HangKyGui`, `PhuThuPhat`), occupancy, and on-time KPIs (`CHUA_DU_LIEU` when actual times are null). `DynamicPricingService` runs a deterministic supply/demand model strictly clamped to `[TuyenDuong.gia_toi_thieu, gia_toi_da]` and requires explicit `LANH_DAO`/`ADMIN` approval before updating future `ChuyenXe.gia_ve_co_ban`. `chatbot` uses `AiAssistantAdapter` grounded exclusively in live schedule/price/policy services.

**Tech Stack:** NestJS 10, Prisma 6 (`PrismaReadService`), React 18 + TypeScript + Tailwind + Recharts (`@busflow/admin`, `@busflow/user`), Jest + Supertest, Vitest.

**Spec:** [2026-12-12-busflow-architecture-design.md](file:///d:/web/BusFlow/docs/superpowers/specs/2026-12-12-busflow-architecture-design.md)

## Global Constraints

- `DoanhThuVeThuan` MUST exclude `THAT_BAI`, `CHO_XU_LY`, and `DOI_SOAT` payments; `DOI_SOAT` late payments and `DOI_SOAT_DEN_MUON` refunds are reported in a dedicated reconciliation block, never mixed into ticket revenue.
- `HangKyGui` and `PhuThuPhat` totals MUST be reported as distinct auxiliary revenue streams alongside `DoanhThuVeThuan` and summed into `TongDoanhThuThuan`.
- Trips missing `gio_di_thuc_te` or `gio_den_thuc_te` MUST be labeled `CHUA_DU_LIEU` for on-time KPI — never fabricate or infer punctuality.
- `DeXuatGia` MUST NEVER auto-apply a price without explicit `LANH_DAO`/`ADMIN` approval (`ma_nguoi_duyet`, `thoi_gian_duyet`), MUST clamp within `[TuyenDuong.gia_toi_thieu, TuyenDuong.gia_toi_da]`, MUST NOT retroactively alter existing `DatVe`/`ChiTietDatVe` fares, and MUST warn `DU_LIEU_KHONG_DU_TIN_CAY` (without persisting an approval row) when `< 5` completed historical trips exist on the route.
- Never hard-delete `NhanVien` with historical assignments, scans, or surcharges; transition `trang_thai_nhan_su = 'NGHI_VIEC'`.
- All sensitive changes (price approvals, `DOI_SOAT` reconciliation, policy edits, RBAC role edits) MUST write append-only `NhatKyKiemToan` records.

## Review Focus

1. **Net revenue exclusion of `THAT_BAI`/`CHO_XU_LY`/`DOI_SOAT` & `DOI_SOAT` resolution workflow:** A booking with `ThanhToan(DOI_SOAT)` or `ThanhToan(THAT_BAI)` MUST contribute `0` to `DoanhThuVeThuan`; resolving `DOI_SOAT` via `KE_TOAN` refund MUST create `HoanTien(ma_yeu_cau = null, loai_hoan = 'DOI_SOAT_DEN_MUON')` and write `NhatKyKiemToan` — pinned in **Task 2**.
2. **KPI `CHUA_DU_LIEU` guard on incomplete actual timestamps:** A `HOAN_THANH` trip whose `gio_den_thuc_te` is `NULL` MUST return `chiSoDungGio: 'CHUA_DU_LIEU'` and be excluded from on-time percentage denominator — pinned in **Task 2**.
3. **Dynamic Pricing low-data guard (`< 5` completed trips) & min–max clamp:** Requesting a price suggestion on a route with only 4 completed trips MUST return `{ status: 'DU_LIEU_KHONG_DU_TIN_CAY', suggestedPrice: currentPrice, persisted: false }` and insert `0` rows into `DeXuatGia`; on a route with `>= 5` trips and 98% occupancy, suggested price MUST clamp at `TuyenDuong.gia_toi_da` — pinned in **Task 3**.
4. **Dynamic Pricing approval RBAC & non-retroactivity:** A `DIEU_HANH` or `BAN_VE` user calling `POST /api/v1/pricing/proposals/:id/approve` MUST receive `403`; approving as `LANH_DAO` updates `ChuyenXe.gia_ve_co_ban` while preserving 100% of existing `ChiTietDatVe.gia_ve` values — pinned in **Task 3**.
5. **AI Chatbot hallucination guard & CSKH escalation:** Asking the chatbot to cancel a ticket or refund money MUST NOT mutate any booking, MUST emit a `ThongBao` escalation to `CSKH`, and MUST return a deep link to `/my-tickets`; asking for a non-existent route MUST reply honestly with no invented prices — pinned in **Task 4**.

---

## File Structure

### Backend (`BusFlow-Backend/`)
- `src/modules/users/{users.module.ts,users.controller.ts,users.service.ts,users.dto.ts}` — `NhanVien` HR CRUD, driver license expiry alerts (`<= 30 days`), soft-offboarding (`NGHI_VIEC`), RBAC account status/role administration (`ADMIN`).
- `src/modules/policies/{policies.module.ts,policies.controller.ts,policies.service.ts,policies.dto.ts}` — Versioned `ChinhSachHeThong` management + read-only `NhatKyKiemToan` audit log query (`ADMIN`, `LANH_DAO`).
- `src/modules/payments/reconciliation.service.ts` — `DOI_SOAT` queue & resolution (100% refund `DOI_SOAT_DEN_MUON` or seat reassignment) for `KE_TOAN`/`ADMIN`.
- `src/modules/analytics/{analytics.module.ts,analytics.controller.ts,analytics.service.ts,dynamic-pricing.engine.ts,dynamic-pricing.service.ts,analytics.dto.ts}` — Net revenue, occupancy, on-time KPI (`CHUA_DU_LIEU`), CSV export (logged to `NhatKyKiemToan`), and `DeXuatGia` lifecycle.
- `src/modules/chatbot/{chatbot.module.ts,chatbot.controller.ts,chatbot.service.ts,ai-assistant.adapter.ts}` — Grounded schedule/fare/policy query handler + optional LLM adapter + CSKH `ThongBao` escalation.

### Frontend (`BusFlow-Frontend/`)
- `apps/admin/src/pages/{HrStaffPage.tsx,ReconciliationPage.tsx,PoliciesAuditPage.tsx,ExecutiveDashboardPage.tsx,DynamicPricingPage.tsx}` — HR + expiring licenses badge, `DOI_SOAT` & failed-refunds workbench, Policy & Audit Log viewer, Recharts Revenue/Occupancy/KPI dashboard, Dynamic Pricing approval cards.
- `apps/user/src/components/ChatbotWidget.tsx` — Floating 24/7 AI assistant drawer on `@busflow/user`.

---

### Task 1: HR & Driver License Tracking (`users`), Policies (`ChinhSachHeThong`) & Audit Log Explorer

**Files:**
- Create: `BusFlow-Backend/src/modules/users/{users.module.ts,users.controller.ts,users.service.ts,users.dto.ts}`
- Create: `BusFlow-Backend/src/modules/policies/{policies.module.ts,policies.controller.ts,policies.service.ts,policies.dto.ts}`
- Modify: `BusFlow-Backend/src/app.module.ts`
- Test: `BusFlow-Backend/test/hr-policies.e2e-spec.ts`

**Interfaces:**
- Consumes: `PrismaService`, `AuditService`, `JwtAuthGuard`, `PositionsGuard`.
- Produces:
  - `GET /api/v1/hr/staff`, `POST /api/v1/hr/staff`, `PATCH /api/v1/hr/staff/:id` (`NHAN_SU`, `ADMIN`)
  - `GET /api/v1/hr/drivers/expiring-licenses?days=30` (`NHAN_SU`, `DIEU_HANH`, `ADMIN`)
  - `PATCH /api/v1/admin/users/:id/role` (`ADMIN` — updates `vaiTro`/`trangThai` + records `NhatKyKiemToan`)
  - `GET /api/v1/policies`, `POST /api/v1/policies` (`ADMIN` — versions `ChinhSachHeThong`, expiring previous active version of same `loaiChinhSach`)
  - `GET /api/v1/audit-logs?doiTuong&from&to` (`ADMIN`, `LANH_DAO` — strictly read-only)

- [ ] **Step 1: Write failing HR, License Validation & Policy Versioning tests**

```ts
// BusFlow-Backend/test/hr-policies.e2e-spec.ts
describe('HR Staff, Policies & Audit Logs', () => {
  it('requires hangBangLai and ngayHetHanBang when creating a TAI_XE employee', async () => {
    await request(server).post('/api/v1/hr/staff').set('Authorization', `Bearer ${nhanSuToken}`)
      .send({ hoTen: 'Tai Xe Moi', chucVu: 'TAI_XE', phongBan: 'Dieu hanh', soDienThoai: '0901112233' })
      .expect(400);
  });

  it('soft-offboards employee with history to NGHI_VIEC instead of deleting row', async () => {
    const res = await request(server).patch(`/api/v1/hr/staff/${driverWithHistory}`)
      .set('Authorization', `Bearer ${nhanSuToken}`).send({ trangThaiNhanSu: 'NGHI_VIEC' }).expect(200);
    expect(res.body.trangThaiNhanSu).toBe('NGHI_VIEC');
  });

  it('versions ChinhSachHeThong and records NhatKyKiemToan entry readable by ADMIN/LANH_DAO only', async () => {
    await request(server).post('/api/v1/policies').set('Authorization', `Bearer ${adminToken}`).send({
      loaiChinhSach: 'GIU_GHE', maHieu: 'CS-GG-2026-02', cauHinhJson: { ttlSeconds: 600 }, hieuLucTu: new Date().toISOString(),
    }).expect(201);
    await request(server).get('/api/v1/audit-logs').set('Authorization', `Bearer ${banVeToken}`).expect(403);
    const logs = await request(server).get('/api/v1/audit-logs?doiTuong=ChinhSachHeThong').set('Authorization', `Bearer ${lanhDaoToken}`).expect(200);
    expect(logs.body.items.length).toBeGreaterThanOrEqual(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- hr-policies.e2e-spec.ts`
Expected: FAIL (`404 Not Found`).

- [ ] **Step 3: Implement `UsersModule` and `PoliciesModule`**

Enforce `chucVu === 'TAI_XE'` ⇒ `hangBangLai` and `ngayHetHanBang` mandatory (`400`). Expose NO `DELETE /api/v1/hr/staff/:id` endpoint. On `POST /api/v1/policies`, mark prior `HIEU_LUC` row of same `loaiChinhSach` as `HET_HIEU_LUC` inside a transaction and call `AuditService.record`.

- [ ] **Step 4: Run test to verify pass**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- hr-policies.e2e-spec.ts`
Expected: PASS (3/3).

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Backend/src/modules/users BusFlow-Backend/src/modules/policies BusFlow-Backend/test/hr-policies.e2e-spec.ts BusFlow-Backend/src/app.module.ts
git commit -m "feat(hr,policies): add HR staff/license management, versioned policies, and read-only audit log API"
```

---

### Task 2: `DOI_SOAT` Accounting Reconciliation & Net Revenue / Occupancy / On-Time KPI Analytics

**Files:**
- Create: `BusFlow-Backend/src/modules/payments/reconciliation.service.ts`
- Modify: `BusFlow-Backend/src/modules/payments/{payments.controller.ts,payments.module.ts}`
- Create: `BusFlow-Backend/src/modules/analytics/{analytics.module.ts,analytics.controller.ts,analytics.service.ts,analytics.dto.ts}`
- Modify: `BusFlow-Backend/src/app.module.ts`
- Test: `BusFlow-Backend/test/analytics-reconciliation.e2e-spec.ts`

**Interfaces:**
- Consumes: `PrismaService`, `PrismaReadService`, `PaymentGatewayAdapter`, `AuditService`, `JwtAuthGuard`, `PositionsGuard` (`KE_TOAN`, `LANH_DAO`, `ADMIN`).
- Produces:
  - `GET /api/v1/payments/reconciliation` (`KE_TOAN`, `ADMIN` — lists `DOI_SOAT` bookings & `HoanTien(LOI|CHO_HOAN)`)
  - `POST /api/v1/payments/reconciliation/:maDatVe/refund` (`KE_TOAN`, `ADMIN` — creates `HoanTien(maYeuCau=null, loaiHoan='DOI_SOAT_DEN_MUON')` + calls gateway + audits)
  - `GET /api/v1/analytics/revenue?from&to&maTuyen?` -> `{ doanhThuVeGop, tongHoanVe, doanhThuVeThuan, doanhThuHangKyGui, doanhThuPhuThuPhat, tongDoanhThuThuan, khoanDoiSoat, theoKenh }`
  - `GET /api/v1/analytics/operations?from&to&maTuyen?` -> `{ tyLeLapDayTrungBinh, tyLeDungGio, chuyenChuaDuDuLieuCount, trips: TripKpiRow[] }`
  - `GET /api/v1/analytics/export?from&to` (streams CSV and writes `EXPORT_REPORT` entry to `NhatKyKiemToan`)

- [ ] **Step 1: Write failing Accounting & KPI e2e tests (covers Review Focus #1 & #2)**

```ts
// BusFlow-Backend/test/analytics-reconciliation.e2e-spec.ts
describe('Accounting Reconciliation & Operational KPIs', () => {
  it('excludes THAT_BAI and DOI_SOAT payments from doanhThuVeThuan and reports cargo/surcharges separately', async () => {
    const res = await request(server).get(`/api/v1/analytics/revenue?from=${from}&to=${to}`)
      .set('Authorization', `Bearer ${keToanToken}`).expect(200);
    expect(res.body.doanhThuVeThuan).toBe(expectedConfirmedMinusRefunds);
    expect(res.body.doanhThuHangKyGui).toBe(expectedCargoTotal);
    expect(res.body.doanhThuPhuThuPhat).toBe(expectedSurchargeTotal);
    expect(res.body.tongDoanhThuThuan).toBe(expectedConfirmedMinusRefunds + expectedCargoTotal + expectedSurchargeTotal);
  });

  it('resolves DOI_SOAT booking via direct refund (maYeuCau = null, loaiHoan = DOI_SOAT_DEN_MUON) and logs AuditLog', async () => {
    const res = await request(server).post(`/api/v1/payments/reconciliation/${doiSoatDatVe}/refund`)
      .set('Authorization', `Bearer ${keToanToken}`).send({ lyDo: 'Hoan tien thanh toan den muon' }).expect(201);
    expect(res.body.maYeuCau).toBeNull();
    expect(res.body.loaiHoan).toBe('DOI_SOAT_DEN_MUON');
  });

  it('labels completed trip with null gioDenThucTe as CHUA_DU_LIEU instead of guessing on-time KPI', async () => {
    const res = await request(server).get(`/api/v1/analytics/operations?from=${from}&to=${to}`)
      .set('Authorization', `Bearer ${lanhDaoToken}`).expect(200);
    const missingRow = res.body.trips.find((t: any) => t.maChuyen === tripMissingActualArrival);
    expect(missingRow.chiSoDungGio).toBe('CHUA_DU_LIEU');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- analytics-reconciliation.e2e-spec.ts`
Expected: FAIL (`404 Not Found`).

- [ ] **Step 3: Implement `ReconciliationService`, `AnalyticsService`, and `AnalyticsController`**

Query `PrismaReadService` for `/analytics/*` endpoints. On-time rule: if `gioDiThucTe === null || gioDenThucTe === null`, `chiSoDungGio = 'CHUA_DU_LIEU'`; else `DUNG_GIO` if arrival delay `<= 15` minutes, else `TRE`.

- [ ] **Step 4: Run test to verify pass**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- analytics-reconciliation.e2e-spec.ts`
Expected: PASS (3/3).

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Backend/src/modules/payments/reconciliation.service.ts BusFlow-Backend/src/modules/payments/payments.controller.ts BusFlow-Backend/src/modules/payments/payments.module.ts BusFlow-Backend/src/modules/analytics BusFlow-Backend/test/analytics-reconciliation.e2e-spec.ts BusFlow-Backend/src/app.module.ts
git commit -m "feat(analytics,payments): add DOI_SOAT reconciliation and net revenue / occupancy / on-time KPI reports"
```

---

### Task 3: Dynamic Pricing Engine (`DeXuatGia`) & Approval Workflow

**Files:**
- Create: `BusFlow-Backend/src/modules/analytics/{dynamic-pricing.engine.ts,dynamic-pricing.service.ts,dynamic-pricing.controller.ts}`
- Modify: `BusFlow-Backend/src/modules/analytics/analytics.module.ts`
- Test: `BusFlow-Backend/test/dynamic-pricing.e2e-spec.ts`

**Interfaces:**
- Consumes: `PrismaService`, `PrismaReadService`, `AuditService`, `JwtAuthGuard`, `PositionsGuard` (`LANH_DAO`, `ADMIN`).
- Produces:
  - `computeSuggestedFare(input: { currentPrice: number; minPrice: number; maxPrice: number; occupancyRate: number; bookingVelocityPerHour: number; hoursToDeparture: number; historicalCompletedTrips: number }): PricingSuggestionResult`
  - `POST /api/v1/pricing/trips/:maChuyen/suggest` (`DIEU_HANH`, `LANH_DAO`, `ADMIN`)
  - `GET /api/v1/pricing/proposals` (`LANH_DAO`, `ADMIN`)
  - `POST /api/v1/pricing/proposals/:maDeXuat/approve` (`LANH_DAO`, `ADMIN`)
  - `POST /api/v1/pricing/proposals/:maDeXuat/reject` (`LANH_DAO`, `ADMIN` — requires `lyDoTuChoi`)

- [ ] **Step 1: Write failing Dynamic Pricing tests (covers Review Focus #3 & #4)**

```ts
// BusFlow-Backend/test/dynamic-pricing.e2e-spec.ts
describe('Dynamic Pricing Engine & Leadership Approval', () => {
  it('returns DU_LIEU_KHONG_DU_TIN_CAY and persists 0 DeXuatGia rows when route has < 5 completed trips', async () => {
    const res = await request(server).post(`/api/v1/pricing/trips/${lowDataTrip}/suggest`)
      .set('Authorization', `Bearer ${lanhDaoToken}`).expect(200);
    expect(res.body).toMatchObject({ status: 'DU_LIEU_KHONG_DU_TIN_CAY', persisted: false });
    expect(await prisma.deXuatGia.count({ where: { maChuyen: lowDataTrip } })).toBe(0);
  });

  it('clamps suggested price to [giaToiThieu, giaToiDa] and does not mutate ChuyenXe until LANH_DAO approves', async () => {
    const sug = await request(server).post(`/api/v1/pricing/trips/${highDemandTrip}/suggest`)
      .set('Authorization', `Bearer ${dieuHanhToken}`).expect(201);
    expect(Number(sug.body.giaDeXuat)).toBeLessThanOrEqual(routeMaxPrice);
    expect(Number(sug.body.giaDeXuat)).toBeGreaterThanOrEqual(routeMinPrice);
    expect(Number((await prisma.chuyenXe.findUniqueOrThrow({ where: { maChuyen: highDemandTrip } })).giaVeCoBan)).toBe(initialPrice);

    await request(server).post(`/api/v1/pricing/proposals/${sug.body.maDeXuat}/approve`)
      .set('Authorization', `Bearer ${dieuHanhToken}`).expect(403);

    await request(server).post(`/api/v1/pricing/proposals/${sug.body.maDeXuat}/approve`)
      .set('Authorization', `Bearer ${lanhDaoToken}`).expect(200);
    expect(Number((await prisma.chuyenXe.findUniqueOrThrow({ where: { maChuyen: highDemandTrip } })).giaVeCoBan)).toBe(Number(sug.body.giaDeXuat));
    expect(Number((await prisma.chiTietDatVe.findFirstOrThrow({ where: { maChuyen: highDemandTrip } })).giaVe)).toBe(existingLockedFare);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- dynamic-pricing.e2e-spec.ts`
Expected: FAIL (`404 Not Found`).

- [ ] **Step 3: Implement `computeSuggestedFare`, `DynamicPricingService`, and `DynamicPricingController`**

Deterministic formula:
- If `historicalCompletedTrips < 5`, return `{ status: 'DU_LIEU_KHONG_DU_TIN_CAY', suggestedPrice: currentPrice, persisted: false }`.
- Multiplier `m = 1.0`: `+0.15` if `occupancyRate >= 80`, `+0.08` if `occupancyRate >= 65`, `-0.10` if `occupancyRate < 30 && hoursToDeparture <= 24`, `+0.05` if `bookingVelocityPerHour >= 4`.
- `suggestedPrice = clamp(ROUND(currentPrice * m, -3), minPrice, maxPrice)`.
- Approval updates `DeXuatGia(DA_DUYET, maNguoiDuyet, thoiGianDuyet)`, updates `ChuyenXe.giaVeCoBan`, and writes `NhatKyKiemToan` in one transaction.

- [ ] **Step 4: Run test to verify pass**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- dynamic-pricing.e2e-spec.ts`
Expected: PASS (2/2).

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Backend/src/modules/analytics BusFlow-Backend/test/dynamic-pricing.e2e-spec.ts
git commit -m "feat(pricing): add rule-based Dynamic Pricing engine with low-data guard and leadership approval"
```

---

### Task 4: Grounded 24/7 AI Chatbot (`chatbot`) With CSKH Escalation

**Files:**
- Create: `BusFlow-Backend/src/modules/chatbot/{chatbot.module.ts,chatbot.controller.ts,chatbot.service.ts,ai-assistant.adapter.ts,chatbot.dto.ts}`
- Modify: `BusFlow-Backend/src/app.module.ts`
- Test: `BusFlow-Backend/test/chatbot.e2e-spec.ts`

**Interfaces:**
- Consumes: `PrismaReadService`, `PrismaService`, `RoutesService`, `PoliciesService`, `BookingService` (search only, read-only), `NotificationsService`.
- Produces:
  - `POST /api/v1/chatbot/message` (`{ message: string; sessionId?: string } -> { reply: string; intent: 'SCHEDULE' | 'PRICE' | 'POLICY' | 'ESCALATE_CSKH' | 'UNKNOWN'; links?: { label: string; href: string }[]; escalated: boolean }`)
  - `AiAssistantAdapter` interface (default `RuleGroundedChatbotAdapter`, optional external LLM synthesis when `AI_API_KEY` is configured).

- [ ] **Step 1: Write failing Chatbot grounding & escalation tests (covers Review Focus #5)**

```ts
// BusFlow-Backend/test/chatbot.e2e-spec.ts
describe('Grounded 24/7 AI Chatbot', () => {
  it('returns live trip schedule/fare from database without fabricating non-existent routes', async () => {
    const ok = await request(server).post('/api/v1/chatbot/message').send({ message: 'Giá vé Hà Nội đi Hải Phòng' }).expect(200);
    expect(ok.body.intent).toBe('SCHEDULE');
    expect(ok.body.reply).toMatch(/Hà Nội|Hải Phòng/i);

    const missing = await request(server).post('/api/v1/chatbot/message').send({ message: 'Xe đi Sao Hỏa giá bao nhiêu' }).expect(200);
    expect(missing.body.reply).not.toMatch(/\d{3,}\s*VND/);
  });

  it('escalates transaction requests (cancel/refund) to CSKH via ThongBao without mutating bookings', async () => {
    const res = await request(server).post('/api/v1/chatbot/message')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ message: 'Tôi muốn hủy vé và hoàn tiền gấp' }).expect(200);
    expect(res.body.intent).toBe('ESCALATE_CSKH');
    expect(res.body.escalated).toBe(true);
    expect(res.body.links).toEqual(expect.arrayContaining([expect.objectContaining({ href: '/my-tickets' })]));
    expect(await prisma.thongBao.count({ where: { tieuDe: { contains: 'CSKH' } } })).toBeGreaterThanOrEqual(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- chatbot.e2e-spec.ts`
Expected: FAIL (`404 Not Found`).

- [ ] **Step 3: Implement `RuleGroundedChatbotAdapter`, `ChatbotService`, and `ChatbotController`**

Classify intents (`SCHEDULE`/`PRICE` → query active routes & upcoming `MO_BAN` trips via `PrismaReadService`; `POLICY` → read active `ChinhSachHeThong.HUY_DOI_VE`; `ESCALATE_CSKH` → insert `ThongBao` to active `CSKH` staff accounts and return `/my-tickets` + hotline). Never invoke write operations on bookings/tickets/payments.

- [ ] **Step 4: Run test to verify pass**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- chatbot.e2e-spec.ts`
Expected: PASS (2/2).

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Backend/src/modules/chatbot BusFlow-Backend/test/chatbot.e2e-spec.ts BusFlow-Backend/src/app.module.ts
git commit -m "feat(chatbot): add grounded 24/7 AI assistant with CSKH escalation"
```

---

### Task 5: Executive Dashboard, HR/Reconciliation/Dynamic Pricing UI (`apps/admin`) & Chatbot Widget (`apps/user`)

**Files:**
- Create: `BusFlow-Frontend/apps/admin/src/pages/{ExecutiveDashboardPage.tsx,DynamicPricingPage.tsx,ReconciliationPage.tsx,HrStaffPage.tsx,PoliciesAuditPage.tsx}`
- Create: `BusFlow-Frontend/apps/user/src/components/ChatbotWidget.tsx`
- Modify: `BusFlow-Frontend/apps/admin/src/App.tsx`, `BusFlow-Frontend/apps/user/src/App.tsx`
- Test: `BusFlow-Frontend/apps/admin/src/__tests__/enterprise-dashboard.test.tsx`

**Interfaces:**
- Consumes: `/api/v1/analytics/*`, `/api/v1/pricing/*`, `/api/v1/payments/reconciliation/*`, `/api/v1/hr/*`, `/api/v1/policies`, `/api/v1/audit-logs`, `/api/v1/chatbot/message`.
- Produces: Complete Subsystem 3 Admin UI (`:8081`) with Recharts charts & CSV export + floating 24/7 Chatbot drawer on Passenger SPA (`:8080`).

- [ ] **Step 1: Write failing Frontend Vitest test for Executive Dashboard KPI cards & Dynamic Pricing approve gate**

```tsx
// BusFlow-Frontend/apps/admin/src/__tests__/enterprise-dashboard.test.tsx
describe('Enterprise Dashboard & Dynamic Pricing UI', () => {
  it('renders net ticket revenue, cargo/surcharge totals, and CHUA_DU_LIEU badge for incomplete trips', async () => {
    renderDashboardWithMockApi();
    expect(await screen.findByText(/doanh thu vé thuần/i)).toBeInTheDocument();
    expect(screen.getByText(/chưa đủ dữ liệu/i)).toBeInTheDocument();
  });

  it('disables Approve button on DynamicPricingPage for non-LANH_DAO/ADMIN roles', async () => {
    renderWithAuth(<DynamicPricingPage />, { vaiTro: 'DIEU_HANH', chucVu: 'DIEU_HANH' });
    expect(screen.queryByRole('button', { name: /phê duyệt giá/i })).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run Vitest to verify failure**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml run --rm frontend-admin sh -c "npm test -- --run"`
Expected: FAIL (pages missing).

- [ ] **Step 3: Implement all 5 Admin Enterprise pages (Recharts revenue/occupancy charts, `DOI_SOAT` refund button, expiring driver-license alerts, `DeXuatGia` approve/reject modal, Audit Log filter table) and `ChatbotWidget.tsx`**

- [ ] **Step 4: Run Vitest & Docker build verification**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml up -d --build frontend-admin frontend-user` ; `docker compose -f BusFlow-Infra/docker-compose.yml run --rm frontend-admin sh -c "npm test -- --run"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Frontend
git commit -m "feat(frontend): add Executive Dashboard, Dynamic Pricing, HR, Reconciliation, Audit UI, and Chatbot widget"
```
