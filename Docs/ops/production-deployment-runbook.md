# BusFlow Production Deployment, Migration & Recovery Runbook

## 1. Minimum Runtime Prerequisites

- **Docker Engine:** `>= 24.0`
- **Docker Compose:** `>= 2.24.0` (required for `!reset` override semantics in `BusFlow-Infra/docker-compose.prod.yml`)
- **TLS Certificates:** Mount valid `fullchain.pem` and `privkey.pem` via `TLS_CERTS_DIR` (never commit private keys to Git).
- **Server-side Secrets:** Store production environment variables in `${DEPLOY_PATH}/.env.prod` (never committed to Git or bundled into release archives).

## 2. Production Network, Port Exposure & Decoupled API Startup (QA-028 / QA-034)

`BusFlow-Infra/docker-compose.prod.yml` resets all internal host port mappings (`postgres`, `redis`, `rabbitmq`, `minio`, `api`, `frontend-user`, `frontend-admin`, `landing`). **Only `gateway` publishes ports `80` and `443`.**

Production `api` runs `["node", "dist/main.js"]` directly and **never** executes `prisma migrate deploy` during container boot, preventing preflight bypass and multi-replica migration races.

Verify merged configuration before every rollout:

```powershell
powershell -ExecutionPolicy Bypass -File BusFlow-Infra/scripts/verify-prod-compose.ps1
```

## 3. Traceable Release Bundle & Checksum Verification (QA-034 / QA-037 / QA-038)

Every production deployment checks out the exact requested **40-character lowercase hex commit SHA** (`IMAGE_TAG=<40-hex-sha>`, rejecting `latest`, `main`, `dev`, `staging`, or mismatched SHA) and packages all 9 static deployment, PostgreSQL init, and migration artifacts (`docker-compose.yml`, `docker-compose.prod.yml`, `gateway.prod.conf`, `postgres/init.sql`, `preflight.sql`, `backfill-reschedule-binding.sql`, `migrate-prod.sh`, `migration-runner.js`, `verify-release-manifest.sh`) alongside a SHA256 `release-manifest.json`.

```bash
# Build manifest (enforces repo HEAD == GIT_SHA == IMAGE_TAG == 40-char hex)
GHCR_OWNER=<owner> GIT_SHA=<40-hex-sha> IMAGE_TAG=<40-hex-sha> \
  bash BusFlow-Infra/scripts/build-release-manifest.sh release-manifest.json

# Verify manifest on target host BEFORE pulling or migrating
bash BusFlow-Infra/scripts/verify-release-manifest.sh release-manifest.json /path/to/release <40-hex-sha>
```

Any SHA mismatch, image version mismatch, missing required artifact (including `postgres/init.sql`), checksum mismatch, or forbidden secret file (`.env`, `*.pem`, `*.key`) aborts deployment with non-zero exit code.

## 4. Safe Database Upgrade Procedure (QA-030 / QA-033 / QA-036 / QA-039)

Migration scripts NEVER hardcode development credentials, NEVER pass `DATABASE_URL` or passwords in CLI arguments (credentials are passed strictly via restricted temporary `--env-file` and cleaned up on exit), and NEVER log secrets. `migration-runner.js` holds a PostgreSQL session advisory lock (`pg_try_advisory_lock(847291042)`) on a live `pg.Client` session for the exact duration of `preflight -> prisma migrate deploy -> backfill` and releases it immediately via `pg_advisory_unlock` + `client.end()` in `finally` and on `SIGINT`/`SIGTERM` (zero `pg_sleep(600)` or orphan locks).

1. **Take a verified pre-upgrade backup:**
   ```bash
   docker run --rm --network "${DOCKER_NETWORK}" -e "DATABASE_URL=${DATABASE_URL}" \
     postgres:16-alpine pg_dump "${DATABASE_URL}" -Fc > pre-deploy.dump
   ```
2. **Run preflight, advisory-locked migration, and idempotent backfill (Linux / CI):**
   ```bash
   export DATABASE_URL="postgresql://<prod_user>:<prod_pass>@<host>:<port>/<prod_db>?sslmode=require"
   export EXPECTED_DB_NAME="<prod_db>"
   export MIGRATE_IMAGE="ghcr.io/<owner>/busflow-backend:<sha>"
   export DOCKER_NETWORK="<compose_network>"
   bash BusFlow-Infra/scripts/migrate-prod.sh --run-migrate --run-backfill
   ```
   Or on Windows / PowerShell:
   ```powershell
   powershell -ExecutionPolicy Bypass -File BusFlow-Infra/scripts/migration-preflight-and-backfill.ps1 `
     -DatabaseUrl $env:DATABASE_URL -ExpectedDbName "<prod_db>" `
     -MigrateImage "ghcr.io/<owner>/busflow-backend:<sha>" -DockerNetwork "<network>" `
     -RunMigrate -RunBackfill
   ```
   - If `NEGATIVE_LOYALTY_POINTS > 0`, `DUPLICATE_ACTIVE_DOI_SOAT_REFUND > 0`, or `DUPLICATE_ACTIVE_REQUEST_REFUND > 0`: rollout HALTS before `prisma migrate deploy`.
   - Any remaining `CHO_THANH_TOAN_BU` rows printed by `backfill-reschedule-binding.sql` had `0` or `>1` candidate bookings and require manual CSKH/Accounting review.

## 5. Refund Crash Recovery & Stale Lease Operations (QA-032)

Every refund claim records durable metadata on `hoan_tien` (`processing_started_at`, `lease_expires_at`, `claim_version`, `retry_count`, `last_inquiry_at`) using PostgreSQL server `NOW()`. Lease duration is configured via `REFUND_STALE_LEASE_SECONDS` (default `300`).

- If a worker crashes while `trang_thai = 'CHO_HOAN'` (even with `ly_do_loi = NULL`), `POST /api/v1/after-sales/refunds/:maHoanTien/retry` becomes eligible once `lease_expires_at <= NOW()` (or `thoi_gian_cap_nhat` exceeds `REFUND_STALE_LEASE_SECONDS`).
- Recovery atomically bumps `claim_version` (fencing out any stalled prior worker), queries `inquireRefundStatus(idempotencyKey)` without issuing duplicate `requestRefund` calls, and reconciles `THANH_CONG`, `LOI`, `CHO_HOAN`, or `MANUAL_RECONCILIATION_REQUIRED`.
- `THANH_CONG` is strictly terminal and can never be downgraded by a late worker.

## 6. Post-Rollout Verification & Rollback

1. **Verify HTTPS endpoints** (strict `--cacert`, never `-k` in production):
   - `https://<domain>/health` -> HTTP `200` (`postgres: up`, `redis: up`, `rabbitmq: up`)
   - `https://<domain>/api/v1/routes` -> HTTP `200`
   - `https://<domain>/`, `/admin/`, `/app/` -> HTTP `200`
2. **Rollback:**
   - Application rollback: switch `${DEPLOY_PATH}/current` back to previous `${DEPLOY_PATH}/releases/<prev_sha>` and re-run `docker compose up -d`.
   - Schema/data rollback: additive migrations (`qa021_024`, `qa027`, `qa032`) are backward-compatible for reads; if full state restore is needed, restore `pre-deploy.dump` via `pg_restore` / `BusFlow-Infra/scripts/restore-postgres.ps1`.

## 7. Live Payment Readiness Checklist (QA-031)

When `NODE_ENV=production` and `PAYMENT_MODE=live`, BusFlow **refuses to boot or process simulated payments** (`UnconfiguredLivePaymentAdapter` fail-closed). Required merchant credentials (never stored in Git):

- `PAYMENT_MODE=live`
- `PAYMENT_PROVIDER` (`VNPAY` | `MOMO` | `PAYOS` — `SANDBOX` is forbidden)
- `PAYMENT_WEBHOOK_SECRET` (cryptographically random, `>= 32` characters, non-default)
- `PAYMENT_MERCHANT_ID`, `PAYMENT_API_KEY`, `PAYMENT_API_URL`
