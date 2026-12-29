# BusFlow Production Deployment, Migration & Recovery Runbook

## 1. Minimum Runtime Prerequisites

- **Docker Engine:** `>= 24.0`
- **Docker Compose:** `>= 2.24.0` (required for `!reset` override semantics in `BusFlow-Infra/docker-compose.prod.yml`)
- **TLS Certificates:** Mount valid `fullchain.pem` and `privkey.pem` via `TLS_CERTS_DIR` (never commit private keys to Git).

## 2. Production Network & Port Exposure (QA-028)

`BusFlow-Infra/docker-compose.prod.yml` resets all internal host port mappings (`postgres`, `redis`, `rabbitmq`, `minio`, `api`, `frontend-user`, `frontend-admin`, `landing`). **Only `gateway` publishes ports `80` and `443`.**

Verify merged configuration before every rollout:

```powershell
powershell -ExecutionPolicy Bypass -File BusFlow-Infra/scripts/verify-prod-compose.ps1
```

## 3. Safe Database Upgrade Procedure (QA-030)

1. **Take a verified pre-upgrade backup:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File BusFlow-Infra/scripts/backup-postgres.ps1
   ```
2. **Run migration preflight BEFORE `prisma migrate deploy`:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File BusFlow-Infra/scripts/migration-preflight-and-backfill.ps1 -DatabaseName busflow
   ```
   - If `NEGATIVE_LOYALTY_POINTS > 0`: halt rollout, investigate ledger history (`lich_su_diem_thuong`), resolve via audited accounting adjustment (never silently zero balances).
   - If `DUPLICATE_ACTIVE_DOI_SOAT_REFUND > 0` or `DUPLICATE_ACTIVE_REQUEST_REFUND > 0`: halt rollout and reconcile duplicate refund records first.
3. **Apply migrations and safe idempotent backfill:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File BusFlow-Infra/scripts/migration-preflight-and-backfill.ps1 -DatabaseName busflow -RunMigrate -RunBackfill
   ```
   - Any remaining `CHO_THANH_TOAN_BU` rows printed by `backfill-reschedule-binding.sql` had `0` or `>1` candidate bookings and MUST be reviewed manually by CSKH/Accounting.
4. **Verify post-migration health & rollback readiness:**
   - Check `https://<domain>/health` returns HTTP `200` with `postgres: "up", redis: "up", rabbitmq: "up"`.
   - Rollback note: Additive migrations (`ma_dat_ve_bu`, `ma_yeu_cau_hoan`, check/unique constraints) are backward-compatible with previous read queries; if rolling back container images, verify the prior image does not violate `chk_khach_hang_tong_diem_non_negative` or `uq_hoan_tien_*`, otherwise restore the pre-upgrade `.dump` using `BusFlow-Infra/scripts/restore-postgres.ps1`.

## 4. Live Payment Readiness Checklist (QA-031)

When `NODE_ENV=production` and `PAYMENT_MODE=live`, BusFlow **refuses to boot or process simulated payments** unless a real merchant provider is configured. Required merchant credentials (never stored in Git):

- `PAYMENT_MODE=live`
- `PAYMENT_PROVIDER` (`VNPAY` | `MOMO` | `PAYOS` — `SANDBOX` is forbidden)
- `PAYMENT_WEBHOOK_SECRET` (cryptographically random, `>= 32` characters, non-default)
- `PAYMENT_MERCHANT_ID` (assigned by provider)
- `PAYMENT_API_KEY` (assigned by provider)
- `PAYMENT_API_URL` (official provider production API endpoint)
