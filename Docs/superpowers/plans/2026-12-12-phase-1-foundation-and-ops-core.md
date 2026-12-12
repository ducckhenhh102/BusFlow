# BusFlow Phase 1: Foundation, 24-Table Schema, RBAC & Operations Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the Dockerized `BusFlow-Infra` / `BusFlow-Backend` / `BusFlow-Frontend` skeleton matching `Class-Trello-Clone`, migrate all 24 domain tables + 2 governance tables (with PostgreSQL GiST range exclusion), enforce JWT + 5-role/position RBAC, implement core transport operations (Routes, Stops, Fleet, Seat Matrices, Schedules, Crew Assignment, Vehicle Swap), and ship the Admin Operations Core UI.

**Architecture:** `BusFlow-Infra` orchestrates PostgreSQL 16 (`btree_gist`), Redis 7, RabbitMQ 3, MinIO, Nginx Gateway (`:80`), `BusFlow-Backend` (NestJS 10 Modular Monolith on `:4000`), and `BusFlow-Frontend` npm workspaces (`@busflow/ui`, `@busflow/admin` on `:8081`, `@busflow/user` on `:8080`, `@busflow/landing` on `:3000`). Prisma manages the 26-table schema with a raw SQL migration enforcing `EXCLUDE USING GiST` on `chi_tiet_dat_ve`.

**Tech Stack:** Docker Compose, PostgreSQL 16 (`btree_gist`), Redis 7, RabbitMQ 3, MinIO, Nginx, Node.js 20, NestJS 10 (TypeScript strict), Prisma 6, Jest + Supertest, React 18 + Vite + TypeScript + Tailwind CSS, Vitest.

**Spec:** [2026-12-12-busflow-architecture-design.md](file:///d:/web/BusFlow/docs/superpowers/specs/2026-12-12-busflow-architecture-design.md)

## Global Constraints

- Repository top-level layout MUST follow `BusFlow-Backend/`, `BusFlow-Frontend/` (`packages/ui`, `apps/user`, `apps/admin`, `apps/landing`), `BusFlow-Infra/`, `BusFlow-Mobile/`, `.github/workflows/`.
- Ports: `api:4000` (`/health`, `/metrics`, `/api/v1/*`), `frontend-user:8080->80`, `frontend-admin:8081->80`, `landing:3000`, `gateway:80/443`, `minio:9000/9001`, `rabbitmq:5672/15672`, `postgres:5432`, `redis:6379`.
- PostgreSQL MUST have `btree_gist` enabled and `EXCLUDE USING gist (ma_chuyen WITH =, ma_ghe WITH =, int4range(thu_tu_len, thu_tu_xuong, '[)') WITH &&) WHERE (trang_thai IN ('CHO_THANH_TOAN', 'DA_THANH_TOAN', 'DA_LEN_XE'))` on `chi_tiet_dat_ve`.
- RBAC MUST enforce 5 core roles (`ADMIN`, `DIEU_HANH`, `BAN_VE`, `TAI_XE_PHU_XE`, `HANH_KHACH`) plus `NhanVien.chuc_vu` claims at the NestJS API server via `JwtAuthGuard`, `RolesGuard`, and `PositionsGuard`.
- Never hard-delete `TuyenDuong`, `TramDung`, `Xe`, or `NhanVien` with dependent schedules/transactions; transition to `NGUNG_KHAI_THAC` / `NGUNG_VAN_HANH` / `NGHI_VIEC`.
- Driver license rule: `GHE_NGOI_29`/`LIMOUSINE_29` require `D` or `E`; `GIUONG_NAM_36`/`GIUONG_NAM_45` require `E`; `ngay_het_han_bang >= DATE(gio_khoi_hanh)`; minimum 4-hour turnaround rest between assigned trips.
- All development and verification commands run inside Docker Compose (`docker compose -f BusFlow-Infra/docker-compose.yml exec ...`) so no local Node/PostgreSQL install is required.

## Review Focus

1. **Overlapping vs. adjacent seat segments in PostgreSQL GiST:** Inserting `[1,3)` and `[2,4)` on the same `(ma_chuyen, ma_ghe)` MUST raise PostgreSQL error `23P01`, while `[1,3)` and `[3,5)` MUST succeed, and cancelled/expired (`DA_HUY`/`HET_HAN`) rows MUST NOT block reuse — pinned in **Task 2**.
2. **RBAC server-side enforcement across `vai_tro` and `chuc_vu`:** A `BAN_VE` user calling `POST /api/v1/routes` or a `KE_TOAN` user calling `POST /api/v1/schedules` MUST receive HTTP `403`, and an unauthenticated caller MUST receive `401` — pinned in **Task 3**.
3. **Soft-deactivation guard on active routes/stops/vehicles:** Attempting to delete or deactivate a `TuyenDuong`, `TramDung`, or `Xe` referenced by an open/active `ChuyenXe` MUST return HTTP `409` instead of corrupting foreign keys — pinned in **Task 4** & **Task 5**.
4. **Driver rest-gap boundary & license mismatch:** Assigning a `D`-licensed driver to a `GIUONG_NAM_45` vehicle, a driver whose license expires 1 day before `gio_khoi_hanh`, or a driver whose previous trip ended 3h59m before the new trip MUST return HTTP `409` with specific reason code — pinned in **Task 6**.
5. **Vehicle swap on trips with active bookings:** Swapping `ChuyenXe.ma_xe` via standard update when active bookings exist MUST fail (`409`); swapping via `POST /api/v1/schedules/:id/swap-vehicle` with an incompatible `loai_xe` MUST fail (`409`), while swapping to a matching `loai_xe` MUST atomically remap all `ChiTietDatVe.ma_ghe` and write `NhatKyKiemToan` — pinned in **Task 6**.

---

## File Structure

### Infrastructure (`BusFlow-Infra/`)
- `BusFlow-Infra/docker-compose.yml` — Core dev stack: `postgres`, `redis`, `rabbitmq`, `minio`, `createbuckets`, `api`, `frontend-user`, `frontend-admin`, `landing`, `gateway`.
- `BusFlow-Infra/.env.example` — Environment template (DB, Read DB URL, Redis, RabbitMQ, MinIO, JWT, QR HMAC).
- `BusFlow-Infra/Makefile` — `dev`, `down`, `migrate`, `seed`, `test-api`, `test-web`, `health`, `logs`.
- `BusFlow-Infra/postgres/init.sql` — Enables `btree_gist` and `uuid-ossp`.
- `BusFlow-Infra/nginx/gateway.conf` — Edge reverse proxy routing `/api/` → `api:4000`, host/path routing to `frontend-user`, `frontend-admin`, `landing`, `minio`, plus `limit_req_zone`.

### Backend (`BusFlow-Backend/`)
- `BusFlow-Backend/Dockerfile`, `package.json`, `tsconfig.json`, `.env.example` — NestJS 10 + Prisma 6 + Jest runtime.
- `BusFlow-Backend/prisma/schema.prisma` — All 24 domain models + `NhatKyKiemToan` + `ChinhSachHeThong`.
- `BusFlow-Backend/prisma/migrations/0000000000000_init/migration.sql` — Initial DDL + raw SQL `EXCLUDE USING GiST` constraint & partial indexes.
- `BusFlow-Backend/src/db/seed.ts` — Deterministic seed (5 roles + 11 staff positions, default `ChinhSachHeThong`, 3 routes, stops, 4 vehicles + seat matrices, sample trips).
- `BusFlow-Backend/src/main.ts`, `src/app.module.ts` — Bootstrap on `:4000`, global `ValidationPipe`, `/health` endpoint.
- `BusFlow-Backend/src/config/{env,db,redis,rabbitmq,minio}.ts` — Typed config + `PrismaService` (Primary) + `PrismaReadService` (`DATABASE_READ_URL` fallback).
- `BusFlow-Backend/src/lib/errors.ts`, `src/middleware/{jwt-auth.guard,roles.guard,positions.guard,error.filter,sanitize.pipe}.ts` — Auth/RBAC guards and standardized JSON error responses.
- `BusFlow-Backend/src/modules/rbac/{perms,audit.service}.ts` — Permission constants + append-only `NhatKyKiemToan` writer.
- `BusFlow-Backend/src/modules/auth/{auth.module,auth.controller,auth.service,auth.dto,tokens}.ts` — Register (`HANH_KHACH`), login, refresh, `/auth/me`.
- `BusFlow-Backend/src/modules/routes/{routes.module,routes.controller,routes.service,routes.dto}.ts` — `TuyenDuong`, `TramDung`, `TuyenTram` CRUD + Redis cache invalidation.
- `BusFlow-Backend/src/modules/fleet/{fleet.module,fleet.controller,fleet.service,fleet.dto,seat-matrix.generator}.ts` — `Xe` CRUD + deterministic seat matrix generator (`Ghe`).
- `BusFlow-Backend/src/modules/schedules/{schedules.module,schedules.controller,schedules.service,schedules.dto}.ts` — `ChuyenXe`, recurring schedule generator, `PhanCongChuyenXe` conflict/license/rest checks, `swap-vehicle`, surge demand detection.

### Frontend (`BusFlow-Frontend/`)
- `BusFlow-Frontend/package.json` — npm workspaces (`packages/*`, `apps/*`).
- `BusFlow-Frontend/packages/ui/` (`@busflow/ui`) — `api.ts`, `auth.tsx`, `permissions.ts`, `tokens.ts`, `theme.tsx`, `components.tsx`.
- `BusFlow-Frontend/apps/admin/` (`@busflow/admin`) — Vite + React 18 + TS + Tailwind + `Dockerfile` + `nginx.conf`; Login + Routes/Stops, Fleet/Seat Matrix, Schedules & Crew Assignment pages.
- `BusFlow-Frontend/apps/user/` & `BusFlow-Frontend/apps/landing/` — Minimal health-ready shells built by Docker Compose (fleshed out in Phase 2).

---

### Task 1: Infrastructure Compose Stack & Backend/Frontend Workspace Skeleton

**Files:**
- Create: `BusFlow-Infra/docker-compose.yml`
- Create: `BusFlow-Infra/.env.example`
- Create: `BusFlow-Infra/Makefile`
- Create: `BusFlow-Infra/postgres/init.sql`
- Create: `BusFlow-Infra/nginx/gateway.conf`
- Create: `BusFlow-Backend/Dockerfile`, `BusFlow-Backend/package.json`, `BusFlow-Backend/tsconfig.json`, `BusFlow-Backend/.env.example`
- Create: `BusFlow-Backend/src/main.ts`, `BusFlow-Backend/src/app.module.ts`, `BusFlow-Backend/src/config/env.ts`
- Create: `BusFlow-Frontend/package.json`, `BusFlow-Frontend/packages/ui/package.json`, `BusFlow-Frontend/apps/admin/Dockerfile`, `BusFlow-Frontend/apps/user/Dockerfile`, `BusFlow-Frontend/apps/landing/Dockerfile`
- Test: `BusFlow-Backend/test/health.e2e-spec.ts`

**Interfaces:**
- Consumes: Docker Compose environment variables (`DATABASE_URL`, `DATABASE_READ_URL`, `REDIS_URL`, `RABBITMQ_URL`, `MINIO_ENDPOINT`, `JWT_SECRET`, `QR_HMAC_SECRET`, `PORT=4000`).
- Produces: `GET /health -> { status: 'ok', postgres: 'up', redis: 'up', rabbitmq: 'up' }` on `api:4000`; `loadEnv(): AppEnv` in `src/config/env.ts`; `RabbitMqService` (`publish(routingKey: string, payload: unknown): Promise<void>`, `getChannel(): Promise<Channel>`) in `src/config/rabbitmq.ts`.

- [ ] **Step 1: Write failing health check e2e test**

```ts
// BusFlow-Backend/test/health.e2e-spec.ts
describe('GET /health', () => {
  it('returns 200 with postgres, redis, and rabbitmq status up', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toEqual({
      status: 'ok',
      postgres: 'up',
      redis: 'up',
      rabbitmq: 'up',
    });
  });
});
```

- [ ] **Step 2: Scaffold `BusFlow-Infra/` (`docker-compose.yml`, `init.sql`, `gateway.conf`, `Makefile`, `.env.example`) and `BusFlow-Backend/` + `BusFlow-Frontend/` minimal containers**

Configure `postgres:16-alpine` mounting `postgres/init.sql` (`CREATE EXTENSION IF NOT EXISTS btree_gist;`), `redis:7-alpine`, `rabbitmq:3-management-alpine`, `minio/minio` + `createbuckets` creating bucket `busflow`, `api` on `:4000`, `frontend-user` on `8080:80`, `frontend-admin` on `8081:80`, `landing` on `3000:3000`, and `gateway` (`nginx:alpine` on `80:80`) with `limit_req_zone` (`30r/s` burst `60`).

- [ ] **Step 3: Verify test fails before health controller checks dependencies**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml up -d --build postgres redis rabbitmq minio api` then `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- health.e2e-spec.ts`
Expected: FAIL (`404` or missing dependency fields).

- [ ] **Step 4: Implement `loadEnv()` in `src/config/env.ts`, connection modules in `src/config/{db,redis,rabbitmq,minio}.ts`, and `HealthController.check()` in `src/app.module.ts`**

Validate required env vars with `zod` on boot; ping PostgreSQL (`SELECT 1`), Redis (`PING`), and RabbitMQ channel in `GET /health`.

- [ ] **Step 5: Run health e2e test and `make health` to verify pass**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- health.e2e-spec.ts`
Expected: PASS (1/1).

- [ ] **Step 6: Commit**

```bash
git add BusFlow-Infra BusFlow-Backend BusFlow-Frontend
git commit -m "chore: bootstrap BusFlow-Infra, Backend, and Frontend workspace skeleton"
```

---

### Task 2: Complete 26-Table Prisma Schema, GiST Exclusion Migration & Seed

**Files:**
- Create: `BusFlow-Backend/prisma/schema.prisma`
- Create: `BusFlow-Backend/prisma/migrations/0000000000000_init/migration.sql`
- Create: `BusFlow-Backend/src/db/seed.ts`
- Modify: `BusFlow-Backend/src/config/db.ts`
- Test: `BusFlow-Backend/test/db-gist-constraint.e2e-spec.ts`

**Interfaces:**
- Consumes: `PrismaService` & `PrismaReadService` from `src/config/db.ts`.
- Produces: Generated `@prisma/client` types for all 24 domain tables (`NguoiDung`, `KhachHang`, `NhanVien`, `TuyenDuong`, `TramDung`, `TuyenTram`, `Xe`, `Ghe`, `ChuyenXe`, `PhanCongChuyenXe`, `DatVe`, `ChiTietDatVe`, `ThanhToan`, `HoaDon`, `VeXe`, `YeuCauDoiHuy`, `HoanTien`, `DanhGia`, `NhatKySoatVe`, `HangKyGui`, `PhuThuPhat`, `LichSuDiemThuong`, `ThongBao`, `DeXuatGia`) + 2 governance tables (`NhatKyKiemToan`, `ChinhSachHeThong`).

- [ ] **Step 1: Write failing database constraint integration test (covers Review Focus #1)**

```ts
// BusFlow-Backend/test/db-gist-constraint.e2e-spec.ts
describe('ChiTietDatVe GiST segment exclusion constraint', () => {
  it('rejects overlapping segment [2,4) when [1,3) is active with PG error 23P01', async () => {
    await insertDetail({ maChuyen, maGhe, thuTuLen: 1, thuTuXuong: 3, trangThai: 'DA_THANH_TOAN' });
    await expect(
      insertDetail({ maChuyen, maGhe, thuTuLen: 2, thuTuXuong: 4, trangThai: 'CHO_THANH_TOAN' }),
    ).rejects.toMatchObject({ code: 'P2010', meta: expect.objectContaining({ code: '23P01' }) });
  });

  it('allows adjacent non-overlapping segment [3,5) on same (maChuyen, maGhe)', async () => {
    await expect(
      insertDetail({ maChuyen, maGhe, thuTuLen: 3, thuTuXuong: 5, trangThai: 'DA_THANH_TOAN' }),
    ).resolves.toHaveProperty('maChiTiet');
  });

  it('allows re-booking [1,3) once previous row transitions to DA_HUY or HET_HAN', async () => {
    await cancelDetail(firstDetailId);
    await expect(
      insertDetail({ maChuyen, maGhe, thuTuLen: 1, thuTuXuong: 3, trangThai: 'CHO_THANH_TOAN' }),
    ).resolves.toHaveProperty('maChiTiet');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- db-gist-constraint.e2e-spec.ts`
Expected: FAIL (tables do not exist).

- [ ] **Step 3: Author `BusFlow-Backend/prisma/schema.prisma`, generate initial migration, append raw SQL `EXCLUDE USING gist` & `CHECK` constraints, and implement idempotent `src/db/seed.ts`**

Exact SQL appended to `0000000000000_init/migration.sql`:
```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE chi_tiet_dat_ve
  ADD CONSTRAINT chk_chi_tiet_thu_tu CHECK (thu_tu_len < thu_tu_xuong),
  ADD CONSTRAINT ex_chi_tiet_dat_ve_no_overlap
  EXCLUDE USING gist (
    ma_chuyen WITH =,
    ma_ghe WITH =,
    int4range(thu_tu_len, thu_tu_xuong, '[)') WITH &&
  )
  WHERE (trang_thai IN ('CHO_THANH_TOAN', 'DA_THANH_TOAN', 'DA_LEN_XE'));

ALTER TABLE danh_gia ADD CONSTRAINT chk_danh_gia_so_sao CHECK (so_sao BETWEEN 1 AND 5);
ALTER TABLE tuyen_duong ADD CONSTRAINT chk_tuyen_gia_bounds CHECK (gia_toi_da >= gia_toi_thieu AND gia_toi_thieu > 0);
ALTER TABLE chuyen_xe ADD CONSTRAINT chk_chuyen_thoi_gian CHECK (gio_den_du_kien > gio_khoi_hanh);
```
Seed default `ChinhSachHeThong` entries: `HUY_DOI_VE` (`>=24h: 10%`, `4h-24h: 30%`, `<4h: blocked`), `GIU_GHE` (`ttlSeconds: 600`), `NGHI_TAI_XE` (`minRestHours: 4`), `TICH_DIEM` (`earnPerVnd: 100000`, `vndPerPoint: 1000`), `TANG_CUONG_XE` (`occupancyThreshold: 85`), plus 1 account per role/position, 3 routes (`HN-HP`, `HN-VINH`, `HN-SAPA`), stops, 4 vehicles with generated seats, and upcoming trips.

- [ ] **Step 4: Apply migration, run seed, and execute constraint tests**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npx prisma migrate deploy` ; `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run seed` ; `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- db-gist-constraint.e2e-spec.ts`
Expected: PASS (3/3).

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Backend/prisma BusFlow-Backend/src/db/seed.ts BusFlow-Backend/src/config/db.ts BusFlow-Backend/test/db-gist-constraint.e2e-spec.ts
git commit -m "feat(db): add 26-table Prisma schema, GiST seat-segment exclusion, and seed data"
```

---

### Task 3: Authentication (JWT + bcrypt), 5-Role/Position RBAC Guards & Audit Logger

**Files:**
- Create: `BusFlow-Backend/src/modules/auth/{auth.module.ts,auth.controller.ts,auth.service.ts,auth.dto.ts,tokens.ts}`
- Create: `BusFlow-Backend/src/modules/rbac/{perms.ts,audit.service.ts,rbac.module.ts}`
- Create: `BusFlow-Backend/src/middleware/{jwt-auth.guard.ts,roles.guard.ts,positions.guard.ts,error.filter.ts,sanitize.pipe.ts}`
- Create: `BusFlow-Backend/src/lib/errors.ts`
- Modify: `BusFlow-Backend/src/app.module.ts`
- Test: `BusFlow-Backend/test/auth-rbac.e2e-spec.ts`

**Interfaces:**
- Consumes: `PrismaService`, `NguoiDung`, `KhachHang`, `NhanVien`, `NhatKyKiemToan`.
- Produces:
  - `POST /api/v1/auth/register` (`{ hoTen, soDienThoai, email?, matKhau } -> { accessToken, user }`)
  - `POST /api/v1/auth/login` (`{ tenDangNhap, matKhau } -> { accessToken, refreshToken, user }`)
  - `POST /api/v1/auth/refresh`, `GET /api/v1/auth/me`
  - Decorators `@Roles(...VaiTro[])`, `@Positions(...ChucVu[])`, `@CurrentUser()` -> `JwtPayload { sub: string; vaiTro: VaiTro; chucVu?: ChucVu; maNhanVien?: string; maKhachHang?: string }`
  - `AuditService.record(input: { maNguoiDung?: string; hanhDong: string; doiTuong: string; maDoiTuong: string; duLieuCu?: unknown; duLieuMoi?: unknown }): Promise<void>`

- [ ] **Step 1: Write failing Auth & RBAC e2e tests (covers Review Focus #2)**

```ts
// BusFlow-Backend/test/auth-rbac.e2e-spec.ts
describe('Auth & RBAC enforcement', () => {
  it('hashes password with bcrypt and registers HANH_KHACH + KhachHang profile', async () => {
    const res = await request(server).post('/api/v1/auth/register').send({
      hoTen: 'Nguyen Van A', soDienThoai: '0912345678', email: 'a@test.vn', matKhau: 'StrongPass1!',
    }).expect(201);
    expect(res.body.user.vaiTro).toBe('HANH_KHACH');
    expect(res.body.user.matKhauHash).toBeUndefined();
  });

  it('returns 401 on protected endpoint without token', async () => {
    await request(server).get('/api/v1/auth/me').expect(401);
  });

  it('returns 403 when BAN_VE or KE_TOAN attempts a DIEU_HANH-only route', async () => {
    await request(server).get('/api/v1/auth/test-ops-only').set('Authorization', `Bearer ${banVeToken}`).expect(403);
    await request(server).get('/api/v1/auth/test-ops-only').set('Authorization', `Bearer ${keToanToken}`).expect(403);
  });

  it('allows DIEU_HANH and ADMIN on DIEU_HANH-guarded endpoint', async () => {
    await request(server).get('/api/v1/auth/test-ops-only').set('Authorization', `Bearer ${dieuHanhToken}`).expect(200);
    await request(server).get('/api/v1/auth/test-ops-only').set('Authorization', `Bearer ${adminToken}`).expect(200);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- auth-rbac.e2e-spec.ts`
Expected: FAIL (`404 Not Found`).

- [ ] **Step 3: Implement `AuthModule`, `RbacModule`, `JwtAuthGuard`, `RolesGuard`, `PositionsGuard`, `AuditService`**

Use `bcrypt` (cost 10), access token TTL `15m`, refresh token TTL `7d`. `PositionsGuard` checks `user.chucVu` against `@Positions(...)` while always permitting `chucVu === 'ADMIN'`. Map Prisma errors (`P2002` → `409`, `P2025` → `404`, `23P01` → `409 SEAT_CONFLICT`) in `error.filter.ts`.

- [ ] **Step 4: Run tests to verify pass**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- auth-rbac.e2e-spec.ts`
Expected: PASS (4/4).

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Backend/src/modules/auth BusFlow-Backend/src/modules/rbac BusFlow-Backend/src/middleware BusFlow-Backend/src/lib/errors.ts BusFlow-Backend/test/auth-rbac.e2e-spec.ts
git commit -m "feat(auth): add JWT authentication, 5-role/position RBAC guards, and AuditService"
```

---

### Task 4: Routes, Stops & Ordered Route-Stop Tariff Module (`routes`)

**Files:**
- Create: `BusFlow-Backend/src/modules/routes/{routes.module.ts,routes.controller.ts,routes.service.ts,routes.dto.ts}`
- Modify: `BusFlow-Backend/src/app.module.ts`
- Test: `BusFlow-Backend/test/routes.e2e-spec.ts`

**Interfaces:**
- Consumes: `PrismaService`, `PrismaReadService`, `RedisService`, `AuditService`, `JwtAuthGuard`, `RolesGuard`, `PositionsGuard`.
- Produces:
  - `GET /api/v1/stops`, `POST /api/v1/stops`, `PATCH /api/v1/stops/:id` (`DIEU_HANH`, `ADMIN`)
  - `GET /api/v1/routes` (public, Redis-cached `cache:routes:active` TTL 300s), `GET /api/v1/routes/:id/stops`
  - `POST /api/v1/routes`, `PATCH /api/v1/routes/:id`, `PUT /api/v1/routes/:id/stops` (`DIEU_HANH`, `ADMIN`)
  - `RoutesService.getRouteStops(maTuyen: string): Promise<TuyenTramWithStop[]>`

- [ ] **Step 1: Write failing Routes & Stops e2e tests (covers Review Focus #3 for routes/stops)**

```ts
// BusFlow-Backend/test/routes.e2e-spec.ts
describe('Routes & Stops management', () => {
  it('rejects duplicate ThuTuDung or non-monotonic thoiGianDuKienPhut on PUT /routes/:id/stops', async () => {
    await request(server).put(`/api/v1/routes/${maTuyen}/stops`).set('Authorization', `Bearer ${dieuHanhToken}`).send({
      stops: [
        { maTram: s1, thuTuDung: 1, thoiGianDuKienPhut: 0, giaTichLuyTuDau: 0 },
        { maTram: s2, thuTuDung: 2, thoiGianDuKienPhut: 90, giaTichLuyTuDau: 100000 },
        { maTram: s3, thuTuDung: 3, thoiGianDuKienPhut: 60, giaTichLuyTuDau: 200000 },
      ],
    }).expect(400);
  });

  it('rejects deactivating a route that has active MO_BAN trips with HTTP 409', async () => {
    await request(server).patch(`/api/v1/routes/${routeWithOpenTrip}`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ trangThai: 'NGUNG_KHAI_THAC' })
      .expect(409);
  });

  it('caches active routes in Redis and invalidates on update', async () => {
    await request(server).get('/api/v1/routes').expect(200);
    expect(await redis.get('cache:routes:active')).not.toBeNull();
    await request(server).patch(`/api/v1/routes/${idleRoute}`).set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ cuLy: 125 }).expect(200);
    expect(await redis.get('cache:routes:active')).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- routes.e2e-spec.ts`
Expected: FAIL (`404 Not Found`).

- [ ] **Step 3: Implement `RoutesModule`, `RoutesController`, `RoutesService`, and DTO validation**

Validate strictly increasing `thuTuDung` (starting at `1`), strictly non-decreasing `thoiGianDuKienPhut` (first stop `0`), and strictly non-decreasing `giaTichLuyTuDau` (first stop `0`, last stop `> 0`). Block `NGUNG_KHAI_THAC` if any `ChuyenXe` on the route is in `['MO_BAN', 'SAN_SANG', 'DANG_CHAY']`. Invalidate `cache:routes:active` on every write.

- [ ] **Step 4: Run test to verify pass**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- routes.e2e-spec.ts`
Expected: PASS (3/3).

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Backend/src/modules/routes BusFlow-Backend/test/routes.e2e-spec.ts BusFlow-Backend/src/app.module.ts
git commit -m "feat(routes): add routes, stops, ordered stop tariffs, and Redis cache"
```

---

### Task 5: Fleet Management (`Xe`) & Automated Seat Matrix Generator (`Ghe`)

**Files:**
- Create: `BusFlow-Backend/src/modules/fleet/{fleet.module.ts,fleet.controller.ts,fleet.service.ts,fleet.dto.ts,seat-matrix.generator.ts}`
- Modify: `BusFlow-Backend/src/app.module.ts`
- Test: `BusFlow-Backend/test/fleet.e2e-spec.ts`

**Interfaces:**
- Consumes: `PrismaService`, `AuditService`, `JwtAuthGuard`, `PositionsGuard` (`DOI_XE`, `DIEU_HANH`, `ADMIN`).
- Produces:
  - `POST /api/v1/vehicles` (creates `Xe` + auto-generates `Ghe` rows in 1 transaction)
  - `GET /api/v1/vehicles`, `GET /api/v1/vehicles/:id/seats`, `PATCH /api/v1/vehicles/:id`, `PUT /api/v1/vehicles/:id/seats`
  - `generateSeatMatrix(loaiXe: LoaiXe): SeatSpec[]` (`GHE_NGOI_29`: 1 floor 29 seats `A1..A29`; `LIMOUSINE_29`: 1 floor 29 VIP seats `V1..V29`; `GIUONG_NAM_36`: 2 floors 36 seats `A1..A18`, `B1..B18`; `GIUONG_NAM_45`: 2 floors 45 seats `A1..A23`, `B1..B22`).

- [ ] **Step 1: Write failing Fleet & Seat Matrix tests (covers Review Focus #3 for vehicles)**

```ts
// BusFlow-Backend/test/fleet.e2e-spec.ts
describe('Fleet & Seat Matrix', () => {
  it('creates GIUONG_NAM_36 vehicle and generates exactly 36 unique 2-floor seats', async () => {
    const res = await request(server).post('/api/v1/vehicles').set('Authorization', `Bearer ${doiXeToken}`).send({
      bienSo: '29B-999.01', loaiXe: 'GIUONG_NAM_36', hanDangKiem: '2027-12-31', taiTrongKhoangHang: 1200,
    }).expect(201);
    const seats = await request(server).get(`/api/v1/vehicles/${res.body.maXe}/seats`).set('Authorization', `Bearer ${doiXeToken}`).expect(200);
    expect(seats.body).toHaveLength(36);
    expect(seats.body.filter((s: any) => s.tang === 2)).toHaveLength(18);
  });

  it('rejects duplicate BienSo with HTTP 409', async () => {
    await request(server).post('/api/v1/vehicles').set('Authorization', `Bearer ${doiXeToken}`).send({
      bienSo: '29B-999.01', loaiXe: 'GHE_NGOI_29', hanDangKiem: '2027-12-31', taiTrongKhoangHang: 800,
    }).expect(409);
  });

  it('rejects setting NGUNG_VAN_HANH when vehicle is assigned to upcoming active trip', async () => {
    await request(server).patch(`/api/v1/vehicles/${vehicleWithActiveTrip}`)
      .set('Authorization', `Bearer ${doiXeToken}`)
      .send({ trangThai: 'NGUNG_VAN_HANH' })
      .expect(409);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- fleet.e2e-spec.ts`
Expected: FAIL (`404 Not Found`).

- [ ] **Step 3: Implement `generateSeatMatrix`, `FleetService`, `FleetController`, and `FleetModule`**

Enforce `UNIQUE(bienSo)`, auto-derive `soTang` and `soCho` from `loaiXe`, and reject `NGUNG_VAN_HANH` or `DANG_BAO_TRI` if the vehicle has any `ChuyenXe` in `['MO_BAN', 'SAN_SANG', 'DANG_CHAY']` with `gioKhoiHanh > NOW()`.

- [ ] **Step 4: Run test to verify pass**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- fleet.e2e-spec.ts`
Expected: PASS (3/3).

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Backend/src/modules/fleet BusFlow-Backend/test/fleet.e2e-spec.ts BusFlow-Backend/src/app.module.ts
git commit -m "feat(fleet): add vehicle lifecycle management and seat matrix generator"
```

---

### Task 6: Scheduling (`ChuyenXe`), Crew Assignment (`PhanCongChuyenXe`), Vehicle Swap & Surge Detection

**Files:**
- Create: `BusFlow-Backend/src/modules/schedules/{schedules.module.ts,schedules.controller.ts,schedules.service.ts,schedules.dto.ts}`
- Modify: `BusFlow-Backend/src/app.module.ts`
- Test: `BusFlow-Backend/test/schedules.e2e-spec.ts`

**Interfaces:**
- Consumes: `PrismaService`, `AuditService`, `RoutesService`, `ChinhSachHeThong` (`NGHI_TAI_XE`, `TANG_CUONG_XE`), `JwtAuthGuard`, `PositionsGuard` (`DIEU_HANH`, `ADMIN`).
- Produces:
  - `POST /api/v1/schedules`, `POST /api/v1/schedules/recurring`, `GET /api/v1/schedules`, `PATCH /api/v1/schedules/:id/status`
  - `POST /api/v1/schedules/:id/assignments` (`{ assignments: { maNhanVien, nhiemVu }[] }`)
  - `POST /api/v1/schedules/:id/swap-vehicle` (`{ maXeMoi, lyDo }`)
  - `GET /api/v1/schedules/surge-suggestions` (routes/time-windows exceeding `occupancyThreshold` 85%)
  - `SchedulesService.assertCrewEligible(maChuyen: string, maNhanVien: string, nhiemVu: NhiemVu): Promise<void>`

- [ ] **Step 1: Write failing Schedule, Crew & Swap e2e tests (covers Review Focus #4 & #5)**

```ts
// BusFlow-Backend/test/schedules.e2e-spec.ts
describe('Schedules, Crew constraints & Vehicle swap', () => {
  it('rejects assigning driver with license D to GIUONG_NAM_45 (requires E) with 409', async () => {
    await request(server).post(`/api/v1/schedules/${sleeper45Trip}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ assignments: [{ maNhanVien: driverLicenseD, nhiemVu: 'TAI_XE_CHINH' }] })
      .expect(409);
  });

  it('rejects assigning driver with expired license or < 4h rest gap between trips', async () => {
    await request(server).post(`/api/v1/schedules/${tripWith3h59mGap}/assignments`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ assignments: [{ maNhanVien: driverLicenseE, nhiemVu: 'TAI_XE_CHINH' }] })
      .expect(409);
  });

  it('rejects vehicle swap to incompatible LoaiXe when active bookings exist, and remaps MaGhe atomically for matching LoaiXe', async () => {
    await request(server).post(`/api/v1/schedules/${bookedTrip}/swap-vehicle`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ maXeMoi: incompatible29SeatBus, lyDo: 'Su co' })
      .expect(409);

    const res = await request(server).post(`/api/v1/schedules/${bookedTrip}/swap-vehicle`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ maXeMoi: matching36SleeperBus, lyDo: 'Thay xe du phong' })
      .expect(200);
    expect(res.body.remappedSeats).toBeGreaterThanOrEqual(1);
  });

  it('blocks transition MO_BAN -> SAN_SANG without at least 1 TAI_XE_CHINH assigned', async () => {
    await request(server).patch(`/api/v1/schedules/${unassignedTrip}/status`)
      .set('Authorization', `Bearer ${dieuHanhToken}`)
      .send({ trangThai: 'SAN_SANG' })
      .expect(409);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- schedules.e2e-spec.ts`
Expected: FAIL (`404 Not Found`).

- [ ] **Step 3: Implement `SchedulesService`, `SchedulesController`, and `SchedulesModule`**

Enforce: (a) vehicle inspection `hanDangKiem >= DATE(gioKhoiHanh)`, `trangThai === 'SAN_SANG'`, `trangThaiBaoTri === 'BINH_THUONG'`, and no overlapping vehicle trip window; (b) driver license tier (`D|E` for 29-seat, `E` for 36/45-seat), `ngayHetHanBang >= DATE(gioKhoiHanh)`, and `>= 4h` gap (`ChinhSachHeThong.NGHI_TAI_XE`) from every other assigned non-cancelled trip; (c) atomic `swap-vehicle` transaction remapping `ChiTietDatVe.ma_ghe` by `so_ghe` + writing `NhatKyKiemToan`.

- [ ] **Step 4: Run test to verify pass**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- schedules.e2e-spec.ts`
Expected: PASS (4/4).

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Backend/src/modules/schedules BusFlow-Backend/test/schedules.e2e-spec.ts BusFlow-Backend/src/app.module.ts
git commit -m "feat(schedules): add trip scheduling, crew eligibility checks, and atomic vehicle swap"
```

---

### Task 7: Shared `@busflow/ui` Package & Admin Operations Core UI (`apps/admin`)

**Files:**
- Create: `BusFlow-Frontend/packages/ui/src/{index.ts,tokens.ts,theme.tsx,api.ts,auth.tsx,permissions.ts,components.tsx}`
- Create: `BusFlow-Frontend/apps/admin/src/{main.tsx,App.tsx,pages/Login.tsx,pages/RoutesPage.tsx,pages/FleetPage.tsx,pages/SchedulesPage.tsx}`
- Create: `BusFlow-Frontend/apps/admin/{vite.config.ts,nginx.conf,package.json,index.html}`
- Test: `BusFlow-Frontend/apps/admin/src/__tests__/ops-core.test.tsx`

**Interfaces:**
- Consumes: `/api/v1/auth/*`, `/api/v1/routes/*`, `/api/v1/stops/*`, `/api/v1/vehicles/*`, `/api/v1/schedules/*`.
- Produces: `@busflow/ui` exports (`apiClient`, `AuthProvider`, `useAuth`, `canAccess(user, roles, positions)`, `Button`, `DataTable`, `Modal`, `StatusBadge`); Admin SPA served on `:8081`.

- [ ] **Step 1: Write failing Frontend Vitest unit/component test for RBAC route guard & Seat Matrix viewer**

```tsx
// BusFlow-Frontend/apps/admin/src/__tests__/ops-core.test.tsx
describe('Admin Ops Core UI', () => {
  it('hides Ops navigation and blocks /schedules for HANH_KHACH role', () => {
    renderWithAuth(<App />, { vaiTro: 'HANH_KHACH' });
    expect(screen.getByText(/không có quyền truy cập/i)).toBeInTheDocument();
  });

  it('renders 2-floor seat matrix when selecting a GIUONG_NAM_36 vehicle', async () => {
    renderWithAuth(<FleetPage />, { vaiTro: 'DIEU_HANH', chucVu: 'DOI_XE' });
    expect(await screen.findByText('Tầng 1')).toBeInTheDocument();
    expect(await screen.findByText('Tầng 2')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run Vitest to verify failure**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml run --rm frontend-admin sh -c "npm test -- --run"` (or build/test stage in `BusFlow-Frontend`)
Expected: FAIL (modules not created).

- [ ] **Step 3: Implement `@busflow/ui` and Admin Operations Core pages (`Login`, `RoutesPage`, `FleetPage` with 1/2-floor visual seat matrix, `SchedulesPage` with crew assignment & swap modal)**

Use React 18 + TypeScript + Tailwind CSS + TanStack Query + Axios interceptor attaching `Bearer` JWT and auto-refreshing on `401`.

- [ ] **Step 4: Run Vitest & Docker build verification**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml build frontend-admin` ; `docker compose -f BusFlow-Infra/docker-compose.yml up -d` ; `curl -fsS http://localhost:8081`
Expected: Vitest PASS (2/2), HTTP 200 on `:8081` and `:4000/health`.

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Frontend
git commit -m "feat(web-admin): add @busflow/ui shared package and Admin Operations Core UI"
```
