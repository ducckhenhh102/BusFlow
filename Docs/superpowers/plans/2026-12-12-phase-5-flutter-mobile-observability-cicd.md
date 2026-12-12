# BusFlow Phase 5: Flutter Mobile App, Full Observability Stack, k6 Load Verification, Backup/Restore Drill & CI/CD Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the Flutter Mobile App (`BusFlow-Mobile/` for Driver QR check-in & Passenger E-tickets), wire full observability matching `Class-Trello-Clone` (OpenTelemetry + Pino + Prometheus + Grafana + Loki + Tempo + Alertmanager with `p95 < 2s` SLO alerts), prove NFR performance & zero double-booking with k6 at 100 concurrent virtual users, automate PostgreSQL backup/restore drills to MinIO/S3 (`RTO <= 60 min`, `RPO <= 15 min`), and publish GitHub Actions CI/CD workflows + production Compose configs.

**Architecture:** `BusFlow-Mobile` consumes the existing NestJS `/api/v1/*` REST API via `dio` + `flutter_riverpod` + `mobile_scanner`. `BusFlow-Backend/src/observability/` exposes `/metrics` (`prom-client`), structured JSON logs (`pino`), and OTLP traces scraped by `BusFlow-Infra/docker-compose.monitoring.yml`. k6 runs containerized against the Nginx gateway to verify peak-season behavior without requiring host tools.

**Tech Stack:** Flutter 3.24+ (Dart, `dio`, `flutter_riverpod`, `mobile_scanner`, `qr_flutter`, `flutter_secure_storage`), OpenTelemetry SDK, `pino`, `prom-client`, Prometheus, Grafana, Loki, Promtail, Tempo, Alertmanager, Grafana k6 (`grafana/k6` Docker image), PostgreSQL `pg_dump`/`pg_restore` + MinIO `mc`, GitHub Actions.

**Spec:** [2026-12-12-busflow-architecture-design.md](file:///d:/web/BusFlow/docs/superpowers/specs/2026-12-12-busflow-architecture-design.md)

## Global Constraints

- Mobile QR scanning is strictly online-only: on network failure or `401` token expiry, the Flutter app MUST display a clear connectivity/re-auth error and MUST NOT silently accept tickets offline.
- Load test targets (Chương III §1.2): `100` concurrent virtual users (VUs), search/booking API `p95 < 2000ms`, error rate `< 1%` (excluding intentional `409 SEAT_CONFLICT` in contention tests), and **exactly `0` overlapping seat bookings** in PostgreSQL after the 100-VU race.
- Recovery targets (Chương III §1.2): automated `pg_dump` full backup archived to MinIO/S3 (`busflow-backups` bucket) + WAL archiving config; scripted restore drill MUST verify row counts and GiST exclusion constraint intact within `RTO <= 60 min`, `RPO <= 15 min`.
- Monitoring stack and CI/CD workflows MUST follow the exact layout of `Class-Trello-Clone` (`BusFlow-Infra/docker-compose.monitoring.yml`, `BusFlow-Infra/monitoring/`, `BusFlow-Infra/docker-compose.prod.yml`, `.github/workflows/{docker-publish-backend.yml,docker-publish-frontend.yml,deploy.yml}`).

## Review Focus

1. **Flutter Driver QR offline/401/duplicate scan UX:** When `Dio` throws a connection timeout or `401`, the QR scanner screen MUST show `"Mất kết nối mạng / Phiên hết hạn — vui lòng đăng nhập lại"` and pause camera scanning until acknowledged; `DA_SU_DUNG` MUST render a red rejection card with prior timestamp — pinned in **Task 1**.
2. **Prometheus `/metrics` scrape & SLO rule validity:** `/metrics` MUST expose `http_request_duration_seconds` histogram buckets covering `2.0s`, and `promtool check rules` MUST validate both `infra.rules.yml` and `slo.rules.yml` with zero errors — pinned in **Task 2**.
3. **100-VU single-seat race contention (`0` double-bookings):** When 100 virtual users simultaneously attempt to hold and pay for the exact same `(maChuyen, maGhe, [1,3))`, k6 MUST assert `winners === 1`, `conflicts === 99`, and post-test SQL query MUST assert `0` overlapping `chi_tiet_dat_ve` rows — pinned in **Task 3**.
4. **Backup/restore integrity including `btree_gist` extension & GiST constraint:** Restoring a backup into a fresh PostgreSQL database MUST preserve all 26 tables, seeded/transactional rows, AND actively reject an overlapping `chi_tiet_dat_ve` insert with PostgreSQL error `23P01` — pinned in **Task 4**.
5. **CI/CD workflow syntax & non-root secret hygiene:** GitHub Actions workflows MUST build/push GHCR images for `BusFlow-Backend` and `BusFlow-Frontend` (`user`, `admin`, `landing`) without hardcoding credentials, and `docker compose -f docker-compose.yml -f docker-compose.prod.yml config` MUST validate cleanly — pinned in **Task 5**.

---

## File Structure

### Mobile (`BusFlow-Mobile/`)
- `pubspec.yaml` — Flutter 3.24+ dependencies (`dio`, `flutter_riverpod`, `go_router`, `mobile_scanner`, `qr_flutter`, `flutter_secure_storage`, `mocktail`).
- `lib/main.dart`, `lib/core/{api_client.dart,auth_storage.dart,router.dart}` — Typed Dio client with JWT interceptor & role-based home redirect (`TAI_XE_PHU_XE` vs `HANH_KHACH`).
- `lib/features/auth/{login_screen.dart,auth_provider.dart}` — Login + token persistence.
- `lib/features/driver/{assigned_trips_screen.dart,manifest_screen.dart,qr_scanner_screen.dart,driver_repository.dart}` — Assigned trips, stop-grouped passenger manifest, live camera QR boarding, Depart/Complete trip actions.
- `lib/features/passenger/{my_tickets_screen.dart,ticket_qr_screen.dart,notifications_screen.dart,passenger_repository.dart}` — E-Ticket list, full-brightness QR code display, notification feed.

### Observability (`BusFlow-Backend/src/observability/` & `BusFlow-Infra/monitoring/`)
- `BusFlow-Backend/src/observability/{tracing.ts,logger.ts,httpLogger.ts,metrics.ts}` — OpenTelemetry OTLP exporter, Pino JSON logger, Prometheus `/metrics` endpoint.
- `BusFlow-Infra/docker-compose.monitoring.yml` — Prometheus, Grafana, Loki, Promtail, Tempo, Alertmanager.
- `BusFlow-Infra/monitoring/{prometheus.yml,alertmanager.yml,loki-config.yml,promtail-config.yml,tempo.yml,README.md}`
- `BusFlow-Infra/monitoring/rules/{infra.rules.yml,slo.rules.yml}` — Alerts for API `p95 > 2s`, 5xx burn rate, Redis/RabbitMQ down, RabbitMQ DLQ depth > 0.
- `BusFlow-Infra/monitoring/grafana/{provisioning/datasources/datasources.yml,provisioning/dashboards/dashboards.yml,dashboards/api-red-slo.json}`.

### Load Testing, Backup/Restore & CI/CD
- `BusFlow-Infra/tests/load/{search-p95.js,booking-contention.js}` — k6 scripts runnable via `docker run --rm --network busflow_backend grafana/k6 run ...`.
- `BusFlow-Backend/src/modules/backup/{backup.module.ts,backup.controller.ts,backup.service.ts}` — Admin-triggered backup endpoint & run history.
- `BusFlow-Infra/scripts/{backup-postgres.ps1,restore-postgres.ps1}` — Automated `pg_dump` → MinIO upload & isolated restore drill verification.
- `BusFlow-Infra/docker-compose.prod.yml` — Production overrides (GHCR images, read-replica env hooks, TLS certs mount, WAL archive settings).
- `.github/workflows/{docker-publish-backend.yml,docker-publish-frontend.yml,deploy.yml}` & root `README.md`.

---

### Task 1: Flutter Mobile App (`BusFlow-Mobile/` — Driver QR Scanner & Passenger E-Tickets)

**Files:**
- Create: `BusFlow-Mobile/pubspec.yaml`
- Create: `BusFlow-Mobile/lib/{main.dart,core/api_client.dart,core/auth_storage.dart,core/router.dart}`
- Create: `BusFlow-Mobile/lib/features/auth/{auth_provider.dart,login_screen.dart}`
- Create: `BusFlow-Mobile/lib/features/driver/{driver_repository.dart,assigned_trips_screen.dart,manifest_screen.dart,qr_scanner_screen.dart}`
- Create: `BusFlow-Mobile/lib/features/passenger/{passenger_repository.dart,my_tickets_screen.dart,ticket_qr_screen.dart,notifications_screen.dart}`
- Test: `BusFlow-Mobile/test/qr_scanner_screen_test.dart`, `BusFlow-Mobile/test/ticket_qr_screen_test.dart`

**Interfaces:**
- Consumes: `POST /api/v1/auth/login`, `GET /api/v1/boarding/my-trips`, `GET /api/v1/boarding/trips/:id/manifest`, `POST /api/v1/boarding/trips/:id/scan`, `POST /api/v1/boarding/trips/:id/depart`, `POST /api/v1/boarding/trips/:id/complete`, `GET /api/v1/tickets/my`, `GET /api/v1/notifications/my`.
- Produces: `DriverRepository.scanQr(String maChuyen, String maQr) -> Future<QrScanResult>`; `PassengerRepository.fetchMyTickets() -> Future<List<TicketDto>>`.

- [ ] **Step 1: Write failing Flutter widget tests for QR scan outcomes & offline/401 handling (covers Review Focus #1)**

```dart
// BusFlow-Mobile/test/qr_scanner_screen_test.dart
testWidgets('displays green valid card on HOP_LE, red card on DA_SU_DUNG, and network error dialog on offline', (tester) async {
  when(() => mockRepo.scanQr('trip-1', 'BF.v1.a.b')).thenAnswer((_) async => QrScanResult(ketQua: 'HOP_LE', soGhe: 'A1', hoTen: 'Nguyen A'));
  await tester.pumpWidget(buildTestScanner(mockRepo));
  await triggerCode(tester, 'BF.v1.a.b');
  expect(find.textContaining('Vé hợp lệ'), findsOneWidget);
  expect(find.textContaining('A1'), findsOneWidget);

  when(() => mockRepo.scanQr('trip-1', 'BF.v1.a.b')).thenAnswer((_) async => QrScanResult(ketQua: 'DA_SU_DUNG', daQuetLuc: '2026-12-12T08:05:00Z'));
  await triggerCode(tester, 'BF.v1.a.b');
  expect(find.textContaining('Vé đã được sử dụng'), findsOneWidget);

  when(() => mockRepo.scanQr('trip-1', 'BF.v2.a.b')).thenThrow(DioException.connectionTimeout(timeout: const Duration(seconds: 5), requestOptions: RequestOptions()));
  await triggerCode(tester, 'BF.v2.a.b');
  expect(find.textContaining('Mất kết nối mạng'), findsOneWidget);
});
```

- [ ] **Step 2: Run Flutter tests inside official Flutter Docker container to verify failure**

Run: `docker run --rm -v "${PWD}/BusFlow-Mobile:/app" -w /app ghcr.io/cirruslabs/flutter:3.24.5 flutter test`
Expected: FAIL (missing files).

- [ ] **Step 3: Implement `BusFlow-Mobile/` core client, Auth flow, Driver screens (`assigned_trips`, `manifest`, `qr_scanner` with `mobile_scanner` + debounce 1.5s), and Passenger screens (`my_tickets`, `ticket_qr` with `qr_flutter`, `notifications`)**

- [ ] **Step 4: Run Flutter test suite & analyzer**

Run: `docker run --rm -v "${PWD}/BusFlow-Mobile:/app" -w /app ghcr.io/cirruslabs/flutter:3.24.5 sh -c "flutter pub get && flutter analyze && flutter test"`
Expected: `0` analyzer issues, all widget tests PASS.

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Mobile
git commit -m "feat(mobile): add Flutter app for driver QR boarding and passenger E-tickets"
```

---

### Task 2: Observability Instrumentation & Monitoring Stack (`Prometheus`, `Grafana`, `Loki`, `Tempo`, `Alertmanager`)

**Files:**
- Create: `BusFlow-Backend/src/observability/{tracing.ts,logger.ts,httpLogger.ts,metrics.ts}`
- Modify: `BusFlow-Backend/src/main.ts`, `BusFlow-Backend/src/app.module.ts`
- Create: `BusFlow-Infra/docker-compose.monitoring.yml`
- Create: `BusFlow-Infra/monitoring/{prometheus.yml,alertmanager.yml,loki-config.yml,promtail-config.yml,tempo.yml,README.md}`
- Create: `BusFlow-Infra/monitoring/rules/{infra.rules.yml,slo.rules.yml}`
- Create: `BusFlow-Infra/monitoring/grafana/provisioning/datasources/datasources.yml`
- Create: `BusFlow-Infra/monitoring/grafana/provisioning/dashboards/dashboards.yml`
- Create: `BusFlow-Infra/monitoring/grafana/dashboards/api-red-slo.json`
- Test: `BusFlow-Backend/test/metrics.e2e-spec.ts`

**Interfaces:**
- Consumes: `BusFlow-Backend` Express/NestJS HTTP pipeline + Docker network `busflow_backend`.
- Produces: `GET /metrics` (Prometheus text format with `http_request_duration_seconds`, `busflow_seat_locks_active`, `busflow_payment_webhooks_total`, `busflow_qr_scans_total`); Grafana dashboard at `:3001` visualizing RED metrics & `p95 < 2s` SLO.

- [ ] **Step 1: Write failing `/metrics` e2e test (covers Review Focus #2)**

```ts
// BusFlow-Backend/test/metrics.e2e-spec.ts
describe('GET /metrics', () => {
  it('exposes Prometheus http_request_duration_seconds with 2s SLO bucket and custom BusFlow counters', async () => {
    await request(server).get('/health').expect(200);
    const res = await request(server).get('/metrics').expect(200);
    expect(res.text).toContain('http_request_duration_seconds_bucket');
    expect(res.text).toContain('le="2"');
    expect(res.text).toContain('busflow_payment_webhooks_total');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- metrics.e2e-spec.ts`
Expected: FAIL (`404 Not Found`).

- [ ] **Step 3: Implement Backend `observability/` (`tracing.ts`, `logger.ts`, `httpLogger.ts`, `metrics.ts`) and `BusFlow-Infra/monitoring/` + `docker-compose.monitoring.yml`**

Define `slo.rules.yml` alerting when `histogram_quantile(0.95, sum(rate(http_request_duration_seconds_bucket[5m])) by (le)) > 2` for 2 minutes, or 5xx rate `> 1%`.

- [ ] **Step 4: Run `/metrics` test and validate Prometheus rules via `promtool`**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- metrics.e2e-spec.ts` ; `docker run --rm -v "${PWD}/BusFlow-Infra/monitoring:/etc/prometheus" --entrypoint promtool prom/prometheus:latest check rules /etc/prometheus/rules/slo.rules.yml /etc/prometheus/rules/infra.rules.yml`
Expected: e2e PASS; `promtool` prints `SUCCESS` for both rule files.

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Backend/src/observability BusFlow-Backend/src/main.ts BusFlow-Backend/src/app.module.ts BusFlow-Backend/test/metrics.e2e-spec.ts BusFlow-Infra/docker-compose.monitoring.yml BusFlow-Infra/monitoring
git commit -m "feat(observability): add OpenTelemetry/Pino/Prometheus metrics and Grafana/Loki/Tempo stack"
```

---

### Task 3: k6 Load & 100-VU Contention Verification Suite

**Files:**
- Create: `BusFlow-Infra/tests/load/search-p95.js`
- Create: `BusFlow-Infra/tests/load/booking-contention.js`
- Modify: `BusFlow-Infra/Makefile` (add `load-test` target)

**Interfaces:**
- Consumes: Running `BusFlow-Infra` stack (`gateway:80` / `api:4000`) seeded with 100 test passenger accounts and active trips.
- Produces: Executable k6 scripts enforcing thresholds `http_req_duration: ['p(95)<2000']` (`search-p95.js`) and `booking_winners: ['count==1']`, `booking_conflicts: ['count==99']` (`booking-contention.js`).

- [ ] **Step 1: Author `search-p95.js` (100 VUs for 60s) and `booking-contention.js` (100 VUs racing for 1 seat via `shared-iterations`, covers Review Focus #3)**

Exact threshold blocks:
```js
// search-p95.js
export const options = {
  vus: 100,
  duration: '60s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<2000'],
  },
};

// booking-contention.js
export const options = {
  scenarios: {
    race_single_seat: { executor: 'per-vu-iterations', vus: 100, iterations: 1 },
  },
  thresholds: {
    booking_winners: ['count==1'],
    booking_conflicts: ['count==99'],
  },
};
```

- [ ] **Step 2: Run both k6 scripts against Dockerized stack and verify 0 overlapping rows in PostgreSQL**

Run:
`docker run --rm --network busflow_backend -v "${PWD}/BusFlow-Infra/tests/load:/scripts" grafana/k6 run /scripts/search-p95.js`
`docker run --rm --network busflow_backend -v "${PWD}/BusFlow-Infra/tests/load:/scripts" grafana/k6 run /scripts/booking-contention.js`
`docker compose -f BusFlow-Infra/docker-compose.yml exec postgres psql -U busflow -d busflow -c "SELECT COUNT(*) FROM chi_tiet_dat_ve a JOIN chi_tiet_dat_ve b ON a.ma_chuyen=b.ma_chuyen AND a.ma_ghe=b.ma_ghe AND a.ma_chi_tiet<b.ma_chi_tiet AND a.trang_thai IN ('CHO_THANH_TOAN','DA_THANH_TOAN','DA_LEN_XE') AND b.trang_thai IN ('CHO_THANH_TOAN','DA_THANH_TOAN','DA_LEN_XE') AND int4range(a.thu_tu_len,a.thu_tu_xuong,'[)') && int4range(b.thu_tu_len,b.thu_tu_xuong,'[)');"`
Expected: Both k6 runs exit `0` (`p(95) < 2000ms`, `booking_winners == 1`, `booking_conflicts == 99`) and SQL returns `0`.

- [ ] **Step 3: Commit**

```bash
git add BusFlow-Infra/tests/load BusFlow-Infra/Makefile
git commit -m "test(load): add k6 100-VU p95 and single-seat contention verification suite"
```

---

### Task 4: PostgreSQL Backup/Restore Automation & Disaster Recovery Drill (`RTO <= 60m`, `RPO <= 15m`)

**Files:**
- Create: `BusFlow-Backend/src/modules/backup/{backup.module.ts,backup.controller.ts,backup.service.ts}`
- Modify: `BusFlow-Backend/src/app.module.ts`
- Create: `BusFlow-Infra/scripts/backup-postgres.ps1`
- Create: `BusFlow-Infra/scripts/restore-postgres.ps1`
- Modify: `BusFlow-Infra/Makefile` (add `backup` and `restore-drill` targets)
- Test: `BusFlow-Backend/test/backup.e2e-spec.ts`

**Interfaces:**
- Consumes: PostgreSQL 16 (`pg_dump`/`pg_restore`), MinIO `busflow-backups` bucket, `AuditService`, `JwtAuthGuard`, `PositionsGuard` (`ADMIN`).
- Produces: `POST /api/v1/admin/backups/run` & `GET /api/v1/admin/backups` (`ADMIN`); PowerShell scripts `backup-postgres.ps1` (creates custom-format dump + uploads to MinIO `busflow-backups` + records elapsed seconds) and `restore-postgres.ps1` (restores into scratch DB `busflow_restore_check`, verifies 26 table row counts AND GiST `23P01` constraint enforcement, prints measured RTO).

- [ ] **Step 1: Write failing Admin Backup API test (covers RBAC & audit logging)**

```ts
// BusFlow-Backend/test/backup.e2e-spec.ts
describe('Admin Backup API', () => {
  it('blocks non-ADMIN from triggering backup (403) and allows ADMIN to create backup artifact in MinIO', async () => {
    await request(server).post('/api/v1/admin/backups/run').set('Authorization', `Bearer ${dieuHanhToken}`).expect(403);
    const res = await request(server).post('/api/v1/admin/backups/run').set('Authorization', `Bearer ${adminToken}`).expect(201);
    expect(res.body).toMatchObject({ status: 'SUCCESS', objectKey: expect.stringMatching(/\.dump$/) });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- backup.e2e-spec.ts`
Expected: FAIL (`404 Not Found`).

- [ ] **Step 3: Implement `BackupModule` and `BusFlow-Infra/scripts/{backup-postgres.ps1,restore-postgres.ps1}`**

`BackupService.runBackup()` invokes `pg_dump -Fc`, uploads the `.dump` file to MinIO bucket `busflow-backups`, and records a `BACKUP_RUN` entry in `NhatKyKiemToan`; `GET /api/v1/admin/backups` lists objects in `busflow-backups` joined with `NhatKyKiemToan` run metadata (no extra schema tables required). `restore-postgres.ps1` creates `busflow_restore_check`, enables `btree_gist`, restores the latest MinIO `.dump`, verifies table counts match primary, attempts an overlapping `chi_tiet_dat_ve` insert and asserts PostgreSQL raises `23P01` (covers Review Focus #4), then drops the scratch DB and prints `RTO_SECONDS`.

- [ ] **Step 4: Run e2e test and execute full backup/restore drill**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml exec api npm run test:e2e -- backup.e2e-spec.ts` ; `powershell -ExecutionPolicy Bypass -File BusFlow-Infra/scripts/backup-postgres.ps1` ; `powershell -ExecutionPolicy Bypass -File BusFlow-Infra/scripts/restore-postgres.ps1`
Expected: e2e PASS; restore drill prints `GIST_VERIFIED=true` and `RTO_SECONDS < 3600`.

- [ ] **Step 5: Commit**

```bash
git add BusFlow-Backend/src/modules/backup BusFlow-Backend/src/app.module.ts BusFlow-Backend/test/backup.e2e-spec.ts BusFlow-Infra/scripts BusFlow-Infra/Makefile
git commit -m "feat(backup): add PostgreSQL-to-MinIO backup service and verified restore drill scripts"
```

---

### Task 5: Production Compose, GitHub Actions CI/CD Workflows & Root Documentation

**Files:**
- Create: `BusFlow-Infra/docker-compose.prod.yml`
- Create: `.github/workflows/docker-publish-backend.yml`
- Create: `.github/workflows/docker-publish-frontend.yml`
- Create: `.github/workflows/deploy.yml`
- Modify: `README.md`
- Create: `BusFlow-Infra/README.md`

**Interfaces:**
- Consumes: GHCR (`ghcr.io/<owner>/busflow-{backend,frontend-user,frontend-admin,landing}`), `BusFlow-Infra/docker-compose.yml`, `BusFlow-Infra/nginx/gateway.conf`.
- Produces: Reproducible CI/CD build/publish/deploy pipelines and complete developer/deployment `README.md` matching `Class-Trello-Clone`.

- [ ] **Step 1: Author `BusFlow-Infra/docker-compose.prod.yml` (pulling GHCR images, WAL archiving params `archive_mode=on`, `DATABASE_READ_URL` read-replica wiring, TLS cert mounts) and `.github/workflows/{docker-publish-backend.yml,docker-publish-frontend.yml,deploy.yml}`**

Ensure zero hardcoded secrets (use `${{ secrets.* }}` and `${{ github.token }}` only) and run unit/e2e test jobs before pushing images.

- [ ] **Step 2: Author root `README.md` and `BusFlow-Infra/README.md`**

Document project structure (`BusFlow-Backend`, `BusFlow-Frontend`, `BusFlow-Mobile`, `BusFlow-Infra`), quickstart (`make dev`, `make migrate`, `make seed`, `make health`), port table (`80`, `8080`, `8081`, `3000`, `4000`, `9000/9001`, `15672`), monitoring stack startup, load testing, and backup/restore drill.

- [ ] **Step 3: Validate Compose merged config & workflow YAML syntax (covers Review Focus #5)**

Run: `docker compose -f BusFlow-Infra/docker-compose.yml -f BusFlow-Infra/docker-compose.prod.yml config > $null` ; `docker compose -f BusFlow-Infra/docker-compose.yml -f BusFlow-Infra/docker-compose.monitoring.yml config > $null`
Expected: Both commands exit `0` with no schema or interpolation errors.

- [ ] **Step 4: Commit**

```bash
git add .github BusFlow-Infra/docker-compose.prod.yml BusFlow-Infra/README.md README.md
git commit -m "chore(ci,docs): add production Compose, GitHub Actions CI/CD workflows, and documentation"
```
