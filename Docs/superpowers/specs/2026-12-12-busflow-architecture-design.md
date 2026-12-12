# BusFlow — Master Architecture & System Design Specification

**Date:** 2026-12-12
**Source Spec:** `Docs/Final_ChinhSua_TheoMau_BTL_QTHTTT-v2.docx`
**Repository:** `d:\web\BusFlow`
**Status:** Design Specification (Builder-Checked & Locked for Implementation Planning)

---

## 1. Intent & Why

Build **BusFlow**, an integrated intercity coach operations and online ticketing information system designed around the core principle:
> *"Tối ưu trải nghiệm đặt vé – Tính sẵn sàng cao trong cao điểm – Dữ liệu vé và dòng tiền chính xác tuyệt đối."*

BusFlow replaces fragmented Excel sheets, phone-based dispatch, paper boarding lists, and manual end-of-shift accounting with a centralized relational system serving 3 integrated subsystems across Web (Passenger + Admin/Staff) and Mobile (Driver/Conductor QR Scanner + Passenger E-Ticket):

1. **Phân hệ 1 — Quản lý bán vé và khách hàng** (Ticketing, Redis Seat Lock, Payments, QR E-Tickets, Cancel/Reschedule/Refund, Loyalty Ledger, Reviews, AI Chatbot).
2. **Phân hệ 2 — Quản lý điều hành vận tải và đội xe** (Routes, Stops, Fleet, Seat Matrices, Scheduling, Crew Assignment, QR Boarding Verification, Consignment Cargo, Surcharges/Fines, Operational KPIs).
3. **Phân hệ 3 — Quản lý doanh nghiệp** (HR/Driver Licenses, Accounting Reconciliation, Policies/Workflows, RBAC & Audit Logs, Executive Dashboards, Dynamic Pricing Suggestions).

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Eliminate double-booking completely — including across overlapping route segments `[ThuTuLen, ThuTuXuong)` on the same `(MaChuyen, MaGhe)` — while allowing adjacent non-overlapping segments (e.g., `[1, 3)` and `[3, 5)`) to share the same seat.
- Guarantee payment idempotency (duplicate webhooks never issue duplicate tickets or double-count revenue) and isolate late-arriving payments into a reconciliation (`DOI_SOAT`) workflow.
- Enforce role-based access control (RBAC) strictly on the NestJS API server and record immutable audit logs for sensitive operations.
- Deliver working, independently testable software at the end of every phase using Docker Compose so the entire stack runs reproducibly on any machine with Docker.

### Non-Goals
- Building real GPS hardware telematics ingestion or live vehicle map tracking (only scheduled vs. actual departure/arrival timestamps and gate updates are in scope).
- Production AWS Terraform provisioning scripts beyond ready-to-use Dockerfiles, Nginx configs, and PostgreSQL backup/WAL restore procedures.
- Real bank settlement clearing (handled via payment gateway adapter; Sandbox/Mock gateway implements full HMAC signature verification, callback webhooks, and refund states).

### Anti-Goals (Unacceptable Failures Even If Features "Work")
- **Trusting client-side redirects** for payment confirmation without server-side webhook signature + amount + order verification.
- **Retroactively changing prices** on existing bookings (`DatVe`/`ChiTietDatVe`) when a Dynamic Pricing suggestion (`DeXuatGia`) or route tariff changes.
- **Deleting historical financial/boarding records** (`NhatKySoatVe`, `LichSuDiemThuong`, `ThanhToan`, `HoanTien`, `NhanVien`, `TuyenDuong` with transactions) instead of soft-deactivating or recording compensating ledger entries.
- **Auto-applying AI price suggestions** without explicit human approval (`MaNguoiDuyet`, `ThoiGianDuyet`).
- **UI-only RBAC** where an unauthorized caller can invoke backend endpoints directly.

---

## 3. Global Constraints (Copied Verbatim / Pinned From Source Spec)

1. **Architecture:** Extended 3-Tier Architecture — Presentation (`React.js + TypeScript + Tailwind CSS`, `Flutter`), Application (`Node.js + NestJS` Modular Monolith behind `Nginx` Reverse Proxy / Rate Limiter), Data & Integration (`PostgreSQL` Primary + Read Replica support, `Redis`, `RabbitMQ`).
2. **Database Core:** 24 domain entities matching ERD 4.1 (14 core), 4.2 (7 ops/service), 4.3 (3 extended), plus 2 governance tables (`NhatKyKiemToan`, `ChinhSachHeThong`) required by Chapter II §3.3 & Chapter III §1.2.
3. **Zero Overlapping Seat Bookings:** PostgreSQL `EXCLUDE USING GiST` with `int4range(thu_tu_len, thu_tu_xuong, '[)')` on `(ma_chuyen, ma_ghe)` for active ticket rows (`CHO_THANH_TOAN`, `DA_THANH_TOAN`, `DA_LEN_XE`). Adjacent intervals `[1,3)` and `[3,5)` MUST be allowed.
4. **Atomic Seat Hold:** Redis lock with TTL **600 seconds** (10 minutes) using atomic `SET ... NX EX 600` semantics; lock release MUST verify the owning `MaTokenGiuCho` token.
5. **Payment Idempotency:** `ThanhToan.MaGiaoDich` is `UNIQUE`. Repeated webhooks (2–10x) MUST be no-ops. Successful payment arriving after hold expiry when the seat is no longer available MUST NOT issue a ticket and MUST transition the booking to `DOI_SOAT`.
6. **Single E-Ticket Per Booking Detail:** `VeXe.MaChiTiet` is `UNIQUE`; `VeXe.MaQR` is `UNIQUE`. Rescheduling MUST NOT overwrite an existing used/old ticket; create a replacement ticket and preserve history.
7. **Separated Refund Tracking:** `YeuCauDoiHuy.TrangThai` and `HoanTien.TrangThai` are strictly separated; never mark refunded until partner confirmation succeeds.
8. **Atomic QR Boarding:** Only drivers/conductors assigned via `PhanCongChuyenXe` may scan tickets for that `MaChuyen`. Concurrent double-scans MUST allow at most one `HOP_LE` transition and log every attempt into append-only `NhatKySoatVe`.
9. **Cargo Weight Limit:** Sum of active `HangKyGui.KhoiLuong` on a `ChuyenXe` MUST NOT exceed `Xe.TaiTrongKhoangHang`.
10. **RBAC 5 Core Roles:** `ADMIN`, `DIEU_HANH`, `BAN_VE`, `TAI_XE_PHU_XE`, `HANH_KHACH` enforced via NestJS `JwtAuthGuard` + `RolesGuard` (with `NhanVien.ChucVu` sub-permissions for `KE_TOAN`, `NHAN_SU`, `KHO_HANG`, `CSKH`, `LANH_DAO`, `DOI_XE`).
11. **Performance & Recovery Targets:** Search/booking API `p95 < 2s` at `100` concurrent virtual users (k6 load test), `0` overlapping seat bookings under contention; backup/restore drill targeting `RTO <= 60 min`, `RPO <= 15 min`.
12. **Dynamic Pricing Safety:** Suggested price MUST be clamped to `[GiaToiThieu, GiaToiDa]`. When historical data is insufficient (`< 5` completed trips on route), warn `DU_LIEU_KHONG_DU_TIN_CAY` and keep current price.
13. **KPI Honesty:** Trips missing `GioDiThucTe` or `GioDenThucTe` MUST be labeled `CHUA_DU_LIEU` for on-time KPI rather than guessing.
14. **Net Revenue Formula:** `DoanhThuVeThuan = SUM(ThanhToan WHERE TrangThai='THANH_CONG') - SUM(HoanTien WHERE TrangThai='THANH_CONG' AND LoaiHoan <> 'DOI_SOAT_DEN_MUON')` (failed/pending/unverified/`DOI_SOAT` transactions excluded from ticket revenue; `DOI_SOAT` is tracked in a separate reconciliation section). Auxiliary revenue (`HangKyGui`, `PhuThuPhat`) is reported separately and summed into `TongDoanhThuThuan`. Occupancy rate = `(Valid Sold Seats / Total Open Seats) * 100%`.

---

## 4. Approaches Considered & Decision

| Approach | Summary | Trade-offs | Decision |
| --- | --- | --- | --- |
| **A (Vertical Slices, 5 Phases)** | Foundation/Ops Core → Booking/Payment MVP → Ops/QR/Refund/Cargo → Enterprise/Pricing/AI → Flutter & Load Test | Working end-to-end demo by Phase 2; avoids circular dependencies between Ops and Ticketing. | Core structure adopted |
| **B (Pure 3-Subsystem Split)** | Finish all of Subsystem 2, then Subsystem 1, then Subsystem 3 | Matches report chapters 1-to-1, but Subsystem 2 QR scanning & ticket surcharges depend on Subsystem 1 `VeXe`, delaying end-to-end demo. | Rejected |
| **C (Web-First PWA QR Scanner)** | Add browser-camera QR scanner screen in Phase 3 before Flutter Mobile in Phase 5 | Unblocks live QR testing immediately on machines without Flutter/Android SDK installed. | Merged with A |

**Selected Approach: Approach A + C (5 Vertical-Slice Phases with Web Mobile QR in Phase 3 and Flutter Mobile + Load Testing in Phase 5).**

### Builder Calls Documented Explicitly
- **Runtime & Dev Environment:** Full Docker Compose stack (`postgres`, `redis`, `rabbitmq`, `api`, `web`, `nginx`) so development, migrations, and automated tests run identically without requiring local Node/Postgres/Redis/RabbitMQ installation.
- **External Integrations (Adapter Pattern):**
  - `PaymentGatewayAdapter`: Default `MockSandboxPaymentAdapter` (full HMAC-SHA256 signing, simulated checkout page, webhook callback trigger, refund webhook simulation); pluggable `VnpayAdapter` / `MomoAdapter` via env config.
  - `NotificationAdapter`: Default `DatabaseAndConsoleNotificationAdapter` (persists `ThongBao`, logs payload, optional SMTP Mailpit in Docker); pluggable SMS/Zalo/Email providers.
  - `AiAssistantAdapter`: Default `RuleAndApiGroundedChatbotAdapter` (queries real schedule/price/policy APIs + optional LLM provider via `AI_API_KEY` env var, escalates transaction requests to CSKH).
- **Database Tooling:** PostgreSQL 16 (`btree_gist` extension) managed via **Prisma 6** ORM + raw SQL migrations for GiST exclusion constraints, partial indexes, and check constraints.

---

## 5. Repository Structure (Aligned With `Class-Trello-Clone`)

The repository follows the exact multi-component monorepo convention of `Class-Trello-Clone` (`*-Backend`, `*-Frontend` with npm workspaces + `packages/ui`, `*-Infra` with Docker Compose + Nginx gateway + Prometheus/Grafana/Loki/Tempo monitoring, and `.github/workflows` CI/CD), plus `BusFlow-Mobile/` for the Flutter app required by the specification:

```text
BusFlow/
├── .github/
│   └── workflows/
│       ├── docker-publish-backend.yml
│       ├── docker-publish-frontend.yml
│       └── deploy.yml
├── BusFlow-Backend/                # NestJS 10 Modular Monolith (TypeScript strict) + Prisma + PostgreSQL
│   ├── .dockerignore
│   ├── .env.example
│   ├── .gitignore
│   ├── Dockerfile
│   ├── package.json
│   ├── tsconfig.json
│   ├── prisma/
│   │   ├── schema.prisma           # 24 domain entities + 2 governance tables
│   │   └── migrations/
│   │       ├── migration_lock.toml
│   │       └── 0000000000000_init/migration.sql  # includes btree_gist + EXCLUDE USING GiST
│   └── src/
│       ├── main.ts                 # entry point (port 4000, OpenTelemetry bootstrap)
│       ├── app.module.ts           # root NestJS module
│       ├── config/                 # env.ts, db.ts (Primary + Read Replica), redis.ts, rabbitmq.ts, minio.ts
│       ├── db/                     # seed.ts, demo-seed.ts
│       ├── lib/                    # errors.ts, qr.ts, pricing.ts, mailer.ts, emailTemplates.ts
│       ├── middleware/             # jwt-auth.guard.ts, roles.guard.ts, positions.guard.ts, error.filter.ts, sanitize.pipe.ts
│       ├── observability/          # tracing.ts, logger.ts, httpLogger.ts, metrics.ts (prom-client)
│       ├── queues/                 # connection.ts (RabbitMQ), notifications.worker.ts, loyalty.worker.ts, analytics.worker.ts, hold-expiry.cron.ts
│       ├── realtime/               # seat-events.gateway.ts (Socket.IO live seat status broadcast)
│       └── modules/
│           ├── auth/               # auth.module.ts, auth.controller.ts, auth.service.ts, auth.dto.ts, tokens.ts
│           ├── rbac/               # perms.ts, audit.service.ts
│           ├── users/              # NguoiDung, KhachHang, NhanVien (HR + license expiry)
│           ├── routes/             # TuyenDuong, TramDung, TuyenTram + Redis cache
│           ├── fleet/              # Xe, Ghe seat matrix generator, inspection/maintenance
│           ├── schedules/          # ChuyenXe, PhanCongChuyenXe, surge detection, vehicle swap
│           ├── booking/            # Search ranking, seat map, Redis Lua lock, DatVe/ChiTietDatVe
│           ├── payments/           # PaymentGatewayAdapter (Sandbox/VNPAY/MoMo), HMAC webhook, idempotency, HoaDon, DOI_SOAT
│           ├── tickets/            # VeXe, QR HMAC signing, E-ticket PDF stored on MinIO/S3
│           ├── afterSales/         # YeuCauDoiHuy, HoanTien, DanhGia
│           ├── boarding/           # Atomic QR check-in, NhatKySoatVe, actual departure/arrival
│           ├── cargo/              # HangKyGui (capacity check + QR waybill), PhuThuPhat
│           ├── notifications/      # ThongBao, LichSuDiemThuong
│           ├── analytics/          # Net revenue, occupancy, KPIs, Dynamic Pricing (DeXuatGia)
│           ├── policies/           # ChinhSachHeThong
│           ├── backup/             # pg_dump/MinIO backup trigger & backup-run tracking
│           └── chatbot/            # Grounded 24/7 AI assistant + CSKH escalation
├── BusFlow-Frontend/               # npm workspaces: packages/ui + apps (user, admin, landing)
│   ├── .dockerignore
│   ├── .gitignore
│   ├── package.json                # workspaces: ["packages/*", "apps/*"]
│   ├── packages/
│   │   └── ui/                     # @busflow/ui — api.ts, auth.tsx, permissions.ts, components.tsx, theme.tsx, tokens.ts
│   └── apps/
│       ├── user/                   # @busflow/user (Vite + React 18 + TS + Tailwind, port 8080:80) — Passenger Portal
│       │   ├── Dockerfile
│       │   ├── nginx.conf
│       │   ├── package.json
│       │   ├── vite.config.ts
│       │   └── src/                # Search, SeatMap+HoldTimer, Checkout, MyTickets(QR), Cancel/Reschedule, Review, Chatbot
│       ├── admin/                  # @busflow/admin (Vite + React 18 + TS + Tailwind, port 8081:80) — Ops/Counter/Cargo/HR/Finance/Driver PWA QR
│       │   ├── Dockerfile
│       │   ├── nginx.conf
│       │   ├── package.json
│       │   ├── vite.config.ts
│       │   └── src/                # Routes, Fleet, SeatMatrix, Schedules, Crew, Counter, Cargo, Surcharges, Driver PWA QR, HR, Reconciliation, DynamicPricing, AuditLog
│       └── landing/                # @busflow/landing (Next.js, port 3000) — Public SEO Landing, Featured Routes, Quick Search
│           ├── Dockerfile
│           ├── next.config.mjs
│           ├── package.json
│           └── app/
├── BusFlow-Mobile/                 # Flutter 3.24+ (Android/iOS — Phase 5)
│   └── lib/
│       ├── core/                   # Dio client, secure storage, router
│       ├── features/auth/
│       ├── features/driver/        # Assigned trips, passenger manifest, camera QR scanner
│       └── features/passenger/     # My tickets, QR display, notifications
├── BusFlow-Infra/                  # Docker Compose + Nginx Gateway + Monitoring + Load/Backup scripts
│   ├── .env.example
│   ├── .env.monitoring.example
│   ├── .gitignore
│   ├── Makefile                    # dev, down, prod, migrate, seed, test, health, logs, backup, restore
│   ├── README.md
│   ├── docker-compose.yml          # postgres, redis, rabbitmq, minio, createbuckets, api, gateway, frontend-user, frontend-admin, landing
│   ├── docker-compose.prod.yml
│   ├── docker-compose.monitoring.yml # prometheus, grafana, loki, promtail, tempo, alertmanager
│   ├── nginx/
│   │   └── gateway.conf            # Edge gateway on :80/:443 + rate limiting
│   ├── postgres/
│   │   └── init.sql                # CREATE EXTENSION IF NOT EXISTS btree_gist;
│   ├── scripts/
│   │   ├── backup-postgres.ps1
│   │   └── restore-postgres.ps1
│   ├── tests/
│   │   └── load/
│   │       ├── search-p95.js       # k6: 100 VUs searching -> p95 < 2000ms
│   │       └── booking-contention.js # k6: 100 VUs racing for same seat -> 0 double-bookings
│   └── monitoring/
│       ├── alertmanager.yml
│       ├── loki-config.yml
│       ├── prometheus.yml
│       ├── promtail-config.yml
│       ├── tempo.yml
│       ├── rules/
│       │   ├── infra.rules.yml
│       │   └── slo.rules.yml
│       └── grafana/
│           ├── provisioning/
│           └── dashboards/
│               └── api-red-slo.json
├── Docs/
│   └── Final_ChinhSua_TheoMau_BTL_QTHTTT-v2.docx
└── docs/superpowers/
    ├── specs/2026-12-12-busflow-architecture-design.md
    └── plans/
        ├── 2026-12-12-phase-1-foundation-and-ops-core.md
        ├── 2026-12-12-phase-2-booking-payment-qr-mvp.md
        ├── 2026-12-12-phase-3-boarding-aftersales-cargo.md
        ├── 2026-12-12-phase-4-enterprise-analytics-pricing-ai.md
        └── 2026-12-12-phase-5-flutter-mobile-observability-cicd.md
```

### Local Service Ports (Matching `Class-Trello-Clone`)
| Service | Port | Description |
| --- | --- | --- |
| `gateway` (Nginx) | `80` / `443` | Edge reverse proxy routing by host/path + rate limiting |
| `frontend-user` | `8080` (`:80` internal) | Passenger Portal (`@busflow/user`) |
| `frontend-admin` | `8081` (`:80` internal) | Admin/Ops/Counter/Driver PWA (`@busflow/admin`) |
| `landing` | `3000` | Public Next.js Landing (`@busflow/landing`) |
| `api` | `4000` | NestJS Backend API (`/health`, `/metrics`, `/api/v1/*`) |
| `minio` | `9000` / `9001` | S3-compatible storage (E-Ticket PDF/QR, media, backups) |
| `rabbitmq` | `5672` / `15672` | RabbitMQ AMQP broker + management UI |
| `postgres` | `5432` | PostgreSQL 16 (`btree_gist`) |
| `redis` | `6379` | Redis 7 (atomic seat locks + cache) |

---

## 6. Complete Data Model (24 Domain Tables + 2 Governance Tables)

All primary keys use `UUID` (or `BIGSERIAL` — **Builder Call: `UUID` (`@default(uuid())`) for external-facing IDs to prevent enumeration**), timestamps use `TIMESTAMPTZ`, monetary values use `NUMERIC(12, 2)`, weights use `NUMERIC(10, 2)`. Table names in PostgreSQL use `snake_case`; Prisma models use the exact Vietnamese PascalCase entity names from Chương IV §1.1.

### Group A — Customers, Bookings, Payments & After-Sales (10 Tables)

1. **`NguoiDung` (`nguoi_dung`)** *(in Group D of ERD, referenced here)*: `ma_nguoi_dung` PK, `ten_dang_nhap` UNIQUE NOT NULL, `mat_khau_hash` NOT NULL, `vai_tro` ENUM(`ADMIN`, `DIEU_HANH`, `BAN_VE`, `TAI_XE_PHU_XE`, `HANH_KHACH`), `trang_thai` ENUM(`HOAT_DONG`, `KHOA`), `created_at`, `updated_at`.
2. **`KhachHang` (`khach_hang`)**: `ma_khach_hang` PK, `ma_nguoi_dung` FK UNIQUE NULL, `ho_ten` NOT NULL, `so_dien_thoai` NOT NULL, `email` NULL, `cccd` NULL, `hang_thanh_vien` ENUM(`DONG`, `BAC`, `VANG`, `KIM_CUONG`) DEFAULT `DONG`, `tong_diem` INT DEFAULT 0.
3. **`DatVe` (`dat_ve`)**: `ma_dat_ve` PK, `ma_khach_hang` FK NOT NULL, `ma_chuyen` FK NOT NULL, `kenh_ban` ENUM(`TRUC_TUYEN`, `TAI_QUAY`, `DAI_LY`) DEFAULT `TRUC_TUYEN`, `tong_tien` NUMERIC(12,2) NOT NULL CHECK (`tong_tien >= 0`), `diem_su_dung` INT NOT NULL DEFAULT 0 CHECK (`diem_su_dung >= 0`), `so_tien_giam_diem` NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (`so_tien_giam_diem >= 0`), `thoi_gian_dat` TIMESTAMPTZ DEFAULT NOW(), `trang_thai` ENUM(`CHO_THANH_TOAN`, `DA_THANH_TOAN`, `HET_HAN`, `DA_HUY`, `DOI_SOAT`), `thoi_han_thanh_toan` TIMESTAMPTZ NOT NULL, `ma_token_giu_cho` VARCHAR(128) NULL.
4. **`ChiTietDatVe` (`chi_tiet_dat_ve`)**: `ma_chi_tiet` PK, `ma_dat_ve` FK NOT NULL, `ma_chuyen` FK NOT NULL, `ma_ghe` FK NOT NULL, `gia_ve` NUMERIC(12,2) NOT NULL CHECK (`gia_ve >= 0`), `trang_thai` ENUM(`CHO_THANH_TOAN`, `DA_THANH_TOAN`, `DA_LEN_XE`, `HET_HAN`, `DA_HUY`, `DA_DOI`), `ma_tram_len` FK NOT NULL, `ma_tram_xuong` FK NOT NULL, `thu_tu_len` INT NOT NULL, `thu_tu_xuong` INT NOT NULL, `CHECK (thu_tu_len < thu_tu_xuong)`.
   - **CRITICAL GiST Exclusion Constraint (raw SQL migration):**
     ```sql
     ALTER TABLE chi_tiet_dat_ve
       ADD CONSTRAINT ex_chi_tiet_dat_ve_no_overlap
       EXCLUDE USING gist (
         ma_chuyen WITH =,
         ma_ghe WITH =,
         int4range(thu_tu_len, thu_tu_xuong, '[)') WITH &&
       )
       WHERE (trang_thai IN ('CHO_THANH_TOAN', 'DA_THANH_TOAN', 'DA_LEN_XE'));
     ```
5. **`ThanhToan` (`thanh_toan`)**: `ma_thanh_toan` PK, `ma_dat_ve` FK NOT NULL, `ma_giao_dich` VARCHAR(128) UNIQUE NOT NULL, `so_tien` NUMERIC(12,2) NOT NULL CHECK (`so_tien > 0`), `phuong_thuc` ENUM(`VNPAY`, `MOMO`, `ZALOPAY`, `TIEN_MAT`, `CHUYEN_KHOAN`, `SANDBOX`), `trang_thai` ENUM(`CHO_XU_LY`, `THANH_CONG`, `THAT_BAI`, `DOI_SOAT`), `raw_payload` JSONB NULL, `thoi_gian_thanh_toan` TIMESTAMPTZ DEFAULT NOW().
6. **`HoaDon` (`hoa_don`)**: `ma_hoa_don` PK, `ma_dat_ve` FK UNIQUE NOT NULL, `so_hoa_don` VARCHAR(64) UNIQUE NOT NULL, `so_tien` NUMERIC(12,2) NOT NULL CHECK (`so_tien >= 0`), `ngay_lap` TIMESTAMPTZ DEFAULT NOW(), `trang_thai` ENUM(`DA_LAP`, `DA_HUY`, `DIEU_CHINH`).
7. **`VeXe` (`ve_xe`)**: `ma_ve` PK, `ma_chi_tiet` FK UNIQUE NOT NULL, `ma_qr` VARCHAR(255) UNIQUE NOT NULL, `ngay_phat_hanh` TIMESTAMPTZ DEFAULT NOW(), `trang_thai` ENUM(`HIEU_LUC`, `DA_LEN_XE`, `DA_HUY`, `DA_DOI`).
8. **`YeuCauDoiHuy` (`yeu_cau_doi_huy`)**: `ma_yeu_cau` PK, `ma_ve` FK NOT NULL, `loai_yeu_cau` ENUM(`DOI_CHUYEN`, `HUY_VE`), `phi_xu_ly` NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (`phi_xu_ly >= 0`), `chenh_lech_gia` NUMERIC(12,2) DEFAULT 0, `ma_chuyen_moi` FK NULL, `ma_ghe_moi` FK NULL, `ma_tram_len_moi` FK NULL, `ma_tram_xuong_moi` FK NULL, `ma_ve_moi` FK NULL, `ly_do` TEXT NULL, `thoi_gian` TIMESTAMPTZ DEFAULT NOW(), `trang_thai` ENUM(`CHO_XU_LY`, `CHO_THANH_TOAN_BU`, `DA_DUYET`, `TU_CHOI`, `HOAN_TAT`), `ma_nguoi_xu_ly` FK NULL.
9. **`HoanTien` (`hoan_tien`)**: `ma_hoan_tien` PK, `ma_dat_ve` FK NOT NULL, `ma_yeu_cau` FK NULL, `ma_thanh_toan` FK NOT NULL, `loai_hoan` ENUM(`HUY_VE`, `DOI_CHUYEN_CHENH_LECH`, `DOI_SOAT_DEN_MUON`, `HUY_CHUYEN_NHA_XE`) NOT NULL, `ma_giao_dich_hoan` VARCHAR(128) UNIQUE NULL, `so_tien` NUMERIC(12,2) NOT NULL CHECK (`so_tien > 0`), `trang_thai` ENUM(`CHO_HOAN`, `THANH_CONG`, `LOI`), `ly_do_loi` TEXT NULL, `thoi_gian_cap_nhat` TIMESTAMPTZ DEFAULT NOW().
10. **`DanhGia` (`danh_gia`)**: `ma_danh_gia` PK, `ma_ve` FK UNIQUE NOT NULL, `so_sao` INT NOT NULL CHECK (`so_sao BETWEEN 1 AND 5`), `noi_dung` TEXT NULL, `ngay_danh_gia` TIMESTAMPTZ DEFAULT NOW().
11. **`LichSuDiemThuong` (`lich_su_diem_thuong`)**: `ma_lich_su` PK, `ma_khach_hang` FK NOT NULL, `ma_dat_ve` FK NULL, `so_diem` INT NOT NULL, `loai_bien_dong` ENUM(`CONG_MUA_VE`, `DIEU_CHINH_HUY`, `DOI_UU_DAI`), `ma_su_kien` VARCHAR(128) UNIQUE NOT NULL, `thoi_gian` TIMESTAMPTZ DEFAULT NOW().

### Group B — Routes, Stops, Fleet & Schedules (6 Tables)

12. **`TuyenDuong` (`tuyen_duong`)**: `ma_tuyen` PK, `ma_tuyen_code` VARCHAR(32) UNIQUE NOT NULL, `ben_di` VARCHAR(128) NOT NULL, `ben_den` VARCHAR(128) NOT NULL, `cu_ly` INT NOT NULL CHECK (`cu_ly > 0`), `gia_toi_thieu` NUMERIC(12,2) NOT NULL CHECK (`gia_toi_thieu > 0`), `gia_toi_da` NUMERIC(12,2) NOT NULL CHECK (`gia_toi_da >= gia_toi_thieu`), `trang_thai` ENUM(`HOAT_DONG`, `NGUNG_KHAI_THAC`).
13. **`TramDung` (`tram_dung`)**: `ma_tram` PK, `ten_tram` VARCHAR(128) NOT NULL, `dia_chi` TEXT NOT NULL, `tinh_thanh` VARCHAR(64) NOT NULL, `trang_thai` ENUM(`HOAT_DONG`, `NGUNG_KHAI_THAC`).
14. **`TuyenTram` (`tuyen_tram`)**: `ma_tuyen_tram` PK, `ma_tuyen` FK NOT NULL, `ma_tram` FK NOT NULL, `thu_tu_dung` INT NOT NULL CHECK (`thu_tu_dung >= 1`), `thoi_gian_du_kien_phut` INT NOT NULL CHECK (`thoi_gian_du_kien_phut >= 0`), `gia_tich_luy_tu_dau` NUMERIC(12,2) NOT NULL DEFAULT 0, UNIQUE(`ma_tuyen`, `thu_tu_dung`), UNIQUE(`ma_tuyen`, `ma_tram`).
15. **`Xe` (`xe`)**: `ma_xe` PK, `bien_so` VARCHAR(32) UNIQUE NOT NULL, `loai_xe` ENUM(`GHE_NGOI_29`, `GIUONG_NAM_36`, `GIUONG_NAM_45`, `LIMOUSINE_29`), `so_tang` INT NOT NULL CHECK (`so_tang IN (1, 2)`), `so_cho` INT NOT NULL CHECK (`so_cho > 0`), `han_dang_kiem` DATE NOT NULL, `tai_trong_khoang_hang` NUMERIC(10,2) NOT NULL CHECK (`tai_trong_khoang_hang >= 0`), `trang_thai` ENUM(`SAN_SANG`, `DANG_CHAY`, `NGUNG_VAN_HANH`), `trang_thai_bao_tri` ENUM(`BINH_THUONG`, `DANG_BAO_TRI`, `CAN_BAO_TRI`).
16. **`Ghe` (`ghe`)**: `ma_ghe` PK, `ma_xe` FK NOT NULL, `so_ghe` VARCHAR(16) NOT NULL, `loai_ghe` ENUM(`THUONG`, `VIP`, `GIUONG_NAM`), `vi_tri` VARCHAR(64) NOT NULL, `tang` INT NOT NULL DEFAULT 1, `hang` INT NOT NULL, `cot` INT NOT NULL, UNIQUE(`ma_xe`, `so_ghe`).
17. **`ChuyenXe` (`chuyen_xe`)**: `ma_chuyen` PK, `ma_tuyen` FK NOT NULL, `ma_xe` FK NOT NULL, `gio_khoi_hanh` TIMESTAMPTZ NOT NULL, `gio_den_du_kien` TIMESTAMPTZ NOT NULL CHECK (`gio_den_du_kien > gio_khoi_hanh`), `gio_di_thuc_te` TIMESTAMPTZ NULL, `gio_den_thuc_te` TIMESTAMPTZ NULL, `gia_ve_co_ban` NUMERIC(12,2) NOT NULL CHECK (`gia_ve_co_ban > 0`), `cong_don` VARCHAR(64) NULL, `trang_thai` ENUM(`NHAP`, `MO_BAN`, `SAN_SANG`, `DANG_CHAY`, `HOAN_THANH`, `DA_HUY`).

### Group C — Operations, Boarding, Cargo & Surcharges (4 Tables)

18. **`PhanCongChuyenXe` (`phan_cong_chuyen_xe`)**: `ma_phan_cong` PK, `ma_chuyen` FK NOT NULL, `ma_nhan_vien` FK NOT NULL, `nhiem_vu` ENUM(`TAI_XE_CHINH`, `TAI_XE_PHU`, `PHU_XE`), UNIQUE(`ma_chuyen`, `ma_nhan_vien`).
19. **`NhatKySoatVe` (`nhat_ky_soat_ve`)**: `ma_nhat_ky` PK, `ma_ve` FK NULL, `ma_chuyen` FK NOT NULL, `ma_nhan_vien` FK NOT NULL, `ma_qr_nhap` VARCHAR(255) NOT NULL, `ket_qua` ENUM(`HOP_LE`, `DA_SU_DUNG`, `SAI_CHUYEN`, `CHUA_THANH_TOAN`, `DA_HUY`, `KHONG_HOP_LE`), `thoi_gian_quet` TIMESTAMPTZ DEFAULT NOW(). *(Append-only).*
20. **`HangKyGui` (`hang_ky_gui`)**: `ma_hang` PK, `ma_chuyen` FK NOT NULL, `ma_dat_ve` FK NULL, `ma_van_don_qr` VARCHAR(128) UNIQUE NOT NULL, `nguoi_gui` VARCHAR(128) NOT NULL, `sdt_nguoi_gui` VARCHAR(20) NOT NULL, `nguoi_nhan` VARCHAR(128) NOT NULL, `sdt_nguoi_nhan` VARCHAR(20) NOT NULL, `khoi_luong` NUMERIC(10,2) NOT NULL CHECK (`khoi_luong > 0`), `phi_cuoc` NUMERIC(12,2) NOT NULL CHECK (`phi_cuoc >= 0`), `trang_thai` ENUM(`DA_TIEP_NHAN`, `DANG_VAN_CHUYEN`, `DA_DEN_BEN`, `DA_GIAO`, `DA_HUY`), `thoi_gian_tiep_nhan` TIMESTAMPTZ DEFAULT NOW().
21. **`PhuThuPhat` (`phu_thu_phat`)**: `ma_phu_thu_phat` PK, `ma_chuyen` FK NOT NULL, `ma_nhan_vien` FK NOT NULL, `ma_ve` FK NULL, `loai` ENUM(`PHU_THU_HANH_LY`, `PHAT_VI_PHAM`, `PHU_THU_KHAC`), `ly_do` TEXT NOT NULL, `so_tien` NUMERIC(12,2) NOT NULL CHECK (`so_tien > 0`), `thoi_gian_lap` TIMESTAMPTZ DEFAULT NOW().

### Group D — HR, Notifications & Dynamic Pricing (3 Remaining + `NguoiDung` Above = 4 Tables)

22. **`NhanVien` (`nhan_vien`)**: `ma_nhan_vien` PK, `ma_nguoi_dung` FK UNIQUE NULL, `ho_ten` NOT NULL, `chuc_vu` ENUM(`ADMIN`, `DIEU_HANH`, `DOI_XE`, `BAN_VE`, `CSKH`, `KHO_HANG`, `TAI_XE`, `PHU_XE`, `KE_TOAN`, `NHAN_SU`, `LANH_DAO`), `phong_ban` VARCHAR(64) NOT NULL, `so_dien_thoai` VARCHAR(20) NOT NULL, `hang_bang_lai` ENUM(`B2`, `C`, `D`, `E`) NULL, `ngay_het_han_bang` DATE NULL, `trang_thai_nhan_su` ENUM(`DANG_LAM_VIEC`, `TAM_NGHI`, `NGHI_VIEC`) DEFAULT `DANG_LAM_VIEC`.
23. **`ThongBao` (`thong_bao`)**: `ma_thong_bao` PK, `ma_nguoi_dung` FK NULL, `nguoi_nhan_lien_he` VARCHAR(128) NULL, `ma_chuyen` FK NULL, `ma_dat_ve` FK NULL, `kenh` ENUM(`EMAIL`, `SMS`, `PUSH_APP`, `ZALO`), `tieu_de` VARCHAR(255) NOT NULL, `noi_dung` TEXT NOT NULL, `ma_su_kien` VARCHAR(128) UNIQUE NOT NULL, `trang_thai` ENUM(`CHO_GUI`, `DA_GUI`, `THAT_BAI`), `thoi_gian_gui` TIMESTAMPTZ NULL.
24. **`DeXuatGia` (`de_xuat_gia`)**: `ma_de_xuat` PK, `ma_chuyen` FK NOT NULL, `ma_nguoi_duyet` FK NULL, `gia_hien_tai` NUMERIC(12,2) NOT NULL, `gia_de_xuat` NUMERIC(12,2) NOT NULL, `ty_le_lap_day` NUMERIC(5,2) NOT NULL, `toc_do_ban` NUMERIC(8,2) NOT NULL, `ly_do_de_xuat` TEXT NOT NULL, `ly_do_tu_choi` TEXT NULL, `trang_thai` ENUM(`CHO_DUYET`, `DA_DUYET`, `TU_CHOI`), `thoi_gian_tao` TIMESTAMPTZ DEFAULT NOW(), `thoi_gian_duyet` TIMESTAMPTZ NULL.

### Governance Tables (2 Tables)
25. **`NhatKyKiemToan` (`nhat_ky_kiem_toan`)**: `ma_log` PK, `ma_nguoi_dung` FK NULL, `hanh_dong` VARCHAR(100) NOT NULL, `doi_tuong` VARCHAR(64) NOT NULL, `ma_doi_tuong` VARCHAR(64) NOT NULL, `du_lieu_cu` JSONB NULL, `du_lieu_moi` JSONB NULL, `thoi_gian` TIMESTAMPTZ DEFAULT NOW(). *(Append-only).*
26. **`ChinhSachHeThong` (`chinh_sach_he_thong`)**: `ma_chinh_sach` PK, `loai_chinh_sach` ENUM(`HUY_DOI_VE`, `GIU_GHE`, `NGHI_TAI_XE`, `TICH_DIEM`, `TANG_CUONG_XE`), `ma_hieu` VARCHAR(64) UNIQUE NOT NULL, `cau_hinh_json` JSONB NOT NULL, `hieu_luc_tu` TIMESTAMPTZ NOT NULL, `hieu_luc_den` TIMESTAMPTZ NULL, `trang_thai` ENUM(`HIEU_LUC`, `HET_HIEU_LUC`), `ma_nguoi_ban_hanh` FK NULL.

---

## 7. Key Technical Contracts

### 7.1 Redis Atomic Segment Seat Lock (Lua Scripts)
Because two passengers may legally hold non-overlapping segments `[1, 3)` and `[3, 5)` on the same `(maChuyen, maGhe)` at the exact same time, locks are acquired atomically across elementary hops `hop ∈ [thuTuLen, thuTuXuong - 1]`:
- **Key per hop:** `seat_lock:{maChuyen}:{maGhe}:{hop}`
- **Acquire Lua Script:** Check `EXISTS` for all keys in `[thuTuLen..thuTuXuong-1]`. If any exists, return `0` (conflict). Otherwise, execute `SET key token NX EX 600` for all keys and return `1`.
- **Release Lua Script:** For each key in `[thuTuLen..thuTuXuong-1]`, only `DEL` if `GET key == token`. Return count deleted.
- **Lazy + Periodic Expiry Reconciliation:** Before inserting a new `CHO_THANH_TOAN` row into `chi_tiet_dat_ve`, the booking transaction first updates any stale `CHO_THANH_TOAN` rows for `(maChuyen, maGhe)` whose parent `dat_ve.thoi_han_thanh_toan < NOW()` to `HET_HAN`, preventing stale DB locks from blocking a seat whose Redis TTL already expired. A NestJS `@Cron('*/30 * * * * *')` job also sweeps expired holds globally.

### 7.2 RabbitMQ Topology
- **Exchange:** `busflow.events` (topic, durable)
- **Queues & Routing Keys:**
  - `q.notifications` ← `booking.confirmed`, `trip.schedule_changed`, `refund.updated`
  - `q.loyalty` ← `booking.confirmed`, `ticket.cancelled`
  - `q.analytics` ← `trip.completed`, `booking.confirmed`
- **Idempotency:** Every published message carries a deterministic `eventId` (`MaSuKien`), enforced via `UNIQUE` constraints on `ThongBao.MaSuKien` and `LichSuDiemThuong.MaSuKien`. Dead-letter exchange `busflow.dlx` captures poison messages after 3 retries.

### 7.3 QR Code Security Contract
- Format: `BF.<maVe>.<8-char-hex-nonce>.<16-char-hex-hmac>` where `hmac = HMAC_SHA256(QR_HMAC_SECRET, "${maVe}:${maChuyen}:${nonce}")`.
- Boarding scan verifies HMAC first, then runs a single PostgreSQL transaction:
  1. Verify employee is assigned to `maChuyen` in `PhanCongChuyenXe`.
  2. Look up `VeXe` joined to `ChiTietDatVe` and `DatVe`.
  3. Perform conditional atomic update `UPDATE ve_xe SET trang_thai = 'DA_LEN_XE' WHERE ma_ve = $1 AND trang_thai = 'HIEU_LUC' RETURNING *` (and mirror `chi_tiet_dat_ve.trang_thai = 'DA_LEN_XE'`).
  4. Insert immutable `NhatKySoatVe` row with exact `KetQua` (`HOP_LE`, `DA_SU_DUNG`, `SAI_CHUYEN`, `CHUA_THANH_TOAN`, `DA_HUY`, `KHONG_HOP_LE`).

### 7.4 Segment Pricing Formula
- `TuyenTram.gia_tich_luy_tu_dau` stores cumulative base fare from stop `1` to stop `k` (with stop `1` = `0`).
- Segment fare ratio = `(giaTichLuy[thuTuXuong] - giaTichLuy[thuTuLen]) / giaTichLuy[lastStop]`.
- Final seat fare = `ROUND(ChuyenXe.gia_ve_co_ban * segmentRatio, -3)` (rounded to nearest 1,000 VND) × seat type multiplier (`THUONG`: 1.0, `VIP`: 1.15, `GIUONG_NAM`: 1.0). Fixed into `ChiTietDatVe.gia_ve` at booking creation.

### 7.5 Resolved Domain & Operational Rules (Builder-Check Decisions)
- **RBAC Mapping (`NguoiDung.vai_tro` ↔ `NhanVien.chuc_vu`) & Authorization Matrix:**
  - `ADMIN` → `ADMIN`, `LANH_DAO`, `KE_TOAN`, `NHAN_SU`; `DIEU_HANH` → `DIEU_HANH`, `DOI_XE`; `BAN_VE` → `BAN_VE`, `CSKH`, `KHO_HANG`; `TAI_XE_PHU_XE` → `TAI_XE`, `PHU_XE`; `HANH_KHACH` → customer account. JWT carries `{ sub, vaiTro, chucVu?, maNhanVien?, maKhachHang? }`.
  - Sensitive endpoint permissions (enforced by `JwtAuthGuard` + `RolesGuard` + `PositionsGuard`):
    - Approve/reject `DeXuatGia`: `LANH_DAO`, `ADMIN`
    - Resolve `DOI_SOAT`, retry `HoanTien`, financial reconciliation reports: `KE_TOAN`, `ADMIN`
    - Manage `ChinhSachHeThong`, RBAC accounts, read `NhatKyKiemToan`: `ADMIN` (`LANH_DAO` read-only on audit log)
    - Manage `NhanVien` HR records: `NHAN_SU`, `ADMIN`
    - Manage `TuyenDuong`, `TramDung`, `ChuyenXe`, `PhanCongChuyenXe`, surge approvals: `DIEU_HANH`, `ADMIN`
    - Manage `Xe` & `Ghe`: `DOI_XE`, `DIEU_HANH`, `ADMIN`
    - Counter booking (`TAI_QUAY`/`DAI_LY`) & cash confirmation: `BAN_VE`, `ADMIN`
    - Out-of-policy `YeuCauDoiHuy` exception approval & `DanhGia` handling: `CSKH`, `ADMIN`
    - `HangKyGui` intake/status: `KHO_HANG`, `BAN_VE`, `ADMIN`
    - `PhuThuPhat` creation: `BAN_VE`, `TAI_XE`, `PHU_XE`, `ADMIN`
    - QR Boarding scan & trip actual start/complete: `TAI_XE`, `PHU_XE` (strictly scoped to assigned `PhanCongChuyenXe.ma_chuyen`)
- **Late Payment (`DOI_SOAT`) Resolution:** Any successful webhook arriving after `DatVe.thoi_han_thanh_toan` unconditionally marks `ThanhToan.trang_thai = 'DOI_SOAT'` and `DatVe.trang_thai = 'DOI_SOAT'` (never auto-issues a ticket). `KE_TOAN`/`ADMIN` resolves `DOI_SOAT` via `POST /payments/reconcile/:maDatVe` by either initiating a 100% refund (`HoanTien` with `ma_yeu_cau = NULL`, `loai_hoan = 'DOI_SOAT_DEN_MUON'`) or reassigning to an open seat.
- **Cancel & Reschedule (`YeuCauDoiHuy`) Mechanics:**
  - In-policy requests (Cancel ≥ 4h before departure; Reschedule ≥ 4h before departure, max 1 reschedule/ticket) execute automatically after passenger confirmation; out-of-policy requests enter `CHO_XU_LY` for `CSKH`/`ADMIN` manual decision.
  - Reschedule with net balance `<= 0`: single ACID transaction inserts new `ChiTietDatVe` + new `VeXe`, marks old `VeXe`/`ChiTietDatVe` = `DA_DOI`, updates `HoaDon` (`DIEU_CHINH`), and if `< 0` inserts `HoanTien` (`DOI_CHUYEN_CHENH_LECH`).
  - Reschedule with top-up `> 0`: locks new seat (Redis 600s + pending `ChiTietDatVe`) while old ticket stays `HIEU_LUC`, creates top-up `ThanhToan` on same `DatVe`; webhook confirmation commits swap (`DA_DOI` on old, new `VeXe` issued, `HoaDon` = `DIEU_CHINH`).
  - Partial cancellation of 1 seat in a multi-seat `DatVe`: cancels that `ChiTietDatVe` + `VeXe` and refunds only its net paid share; `DatVe.trang_thai` switches to `DA_HUY` only when zero active tickets remain.
- **Trip State Machine, Vehicle Swap & Crew Rules:**
  - `NHAP` → `MO_BAN` (requires valid `Xe` with non-expired `han_dang_kiem` & `trang_thai_bao_tri = 'BINH_THUONG'`) → `SAN_SANG` (requires ≥ 1 `TAI_XE_CHINH`) → `DANG_CHAY` (`gio_di_thuc_te`) → `HOAN_THANH` (`gio_den_thuc_te`).
  - Vehicle swap on a trip with active bookings is rejected (`409`) unless invoked via `POST /schedules/:id/swap-vehicle` with a replacement vehicle of the same `loai_xe` containing matching `so_ghe` codes (atomically remapped + audited).
  - Cancelling a `ChuyenXe` (`DA_HUY`) automatically cancels all active `VeXe`/`ChiTietDatVe`, creates 100% fee-waived `HoanTien` (`HUY_CHUYEN_NHA_XE`), and publishes `trip.schedule_changed`.
  - License matrix: `GHE_NGOI_29`/`LIMOUSINE_29` require `D` or `E`; `GIUONG_NAM_36`/`GIUONG_NAM_45` require `E`. Minimum rest gap between assigned trips: 4 hours (`ChinhSachHeThong.NGHI_TAI_XE`).
- **Online vs. Counter (`TAI_QUAY`) & Agency (`DAI_LY`):** Online checkout requires authenticated `HANH_KHACH`; counter/agency bookings (`DAI_LY` is a channel tag recorded by `BAN_VE`) support walk-in `KhachHang` (`ma_nguoi_dung = NULL`) and synchronous cash confirmation while still enforcing Redis lock + PostgreSQL GiST checks.
- **Loyalty Points:** Earn 1 point per 100,000 VND paid; redeem 1 point = 1,000 VND (`DatVe.diem_su_dung`, `so_tien_giam_diem`) at checkout. Refunds apply only to the cash-paid portion; point clawback (`DIEU_CHINH_HUY`) logs the full negative delta while flooring `KhachHang.tong_diem` at `0`.
- **QR Boarding Connectivity:** Strictly **online-only** (per Chương III §2.2.5: offline devices display connectivity error and require re-authentication).
- **Read Replica Readiness:** `PrismaReadService` reads from `DATABASE_READ_URL` (defaulting to `DATABASE_URL` locally) exclusively for public route/trip search and Phase 4 analytics reports; all seat-availability, locking, booking, payment, and QR-boarding paths strictly query Primary.
- **AI Chatbot Escalation & Dynamic Pricing Low-Data Guard:** Chatbot escalation emits a `ThongBao` alert to `CSKH` + returns self-service deep-links (no extra chat tables). `DynamicPricingEngine` uses a deterministic rule-based formula in NestJS; if `< 5` completed historical trips exist on the route, it returns `{ status: 'DU_LIEU_KHONG_DU_TIN_CAY', suggestedPrice: currentPrice, persisted: false }` without creating a `DeXuatGia` record.

---

## 8. Five-Phase Implementation Roadmap

| Phase | Plan File | Independently Testable Deliverable |
| --- | --- | --- |
| **Phase 1** | `2026-12-12-phase-1-foundation-and-ops-core.md` | Docker stack + 24-table PostgreSQL schema (with GiST exclusion verified by DB tests) + JWT/RBAC (5 roles) + Routes/Stops/Fleet/SeatMatrix/Schedules/Crew CRUD & conflict validation + Admin Web Core UI. |
| **Phase 2** | `2026-12-12-phase-2-booking-payment-qr-mvp.md` | End-to-end Passenger & Counter Booking: Search/ranking, segment seat map, Redis Lua 600s hold, Sandbox/HMAC payment webhook (idempotency + late `DOI_SOAT`), `HoaDon` & signed `VeXe` QR, RabbitMQ notification & loyalty workers, Passenger + Counter Web UI. |
| **Phase 3** | `2026-12-12-phase-3-boarding-aftersales-cargo.md` | Cancel/Reschedule (`YeuCauDoiHuy`) + separated `HoanTien` tracking, atomic QR boarding API + Web Mobile PWA QR Scanner (`NhatKySoatVe`), `HangKyGui` (capacity check + QR waybill), `PhuThuPhat`, `DanhGia`, bulk schedule-change notifications. |
| **Phase 4** | `2026-12-12-phase-4-enterprise-analytics-pricing-ai.md` | HR & license expiry dashboard, Accounting reconciliation (Net Revenue / Occupancy / On-Time KPIs with `CHUA_DU_LIEU` guard), Policy & Audit Log management, Dynamic Pricing (`DeXuatGia` with approval workflow), Grounded 24/7 AI Chatbot + Executive Web Dashboard. |
| **Phase 5** | `2026-12-12-phase-5-flutter-mobile-observability-cicd.md` | Flutter Android/iOS app (`BusFlow-Mobile/`), Prometheus/Grafana/Loki/Tempo monitoring stack (`BusFlow-Infra/docker-compose.monitoring.yml`), k6 load test suite (`100` VUs, `p95 < 2s`, `0` double-bookings), PostgreSQL backup/restore drill (`RTO <= 60m`, `RPO <= 15m`), GitHub Actions CI/CD workflows (`.github/workflows/`). |

---

## 9. What Is Left to the Builder

- Exact Tailwind CSS visual theme tokens (colors, spacing, icons) so long as responsive layouts work on desktop & mobile viewports.
- Internal helper naming within private service classes not exposed in module interfaces.
- Choice of PDF library (e.g., `pdfkit`) for downloadable E-Ticket PDF rendering.
- Exact seed data names (Vietnamese intercity routes like Hà Nội – Hải Phòng, Hà Nội – Vinh, Hà Nội – Sa Pa, etc.).
