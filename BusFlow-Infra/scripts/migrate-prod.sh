#!/usr/bin/env bash
# QA-033: Production-safe database preflight, advisory-locked migration, and idempotent backfill runner.
# NEVER hardcodes development credentials and NEVER prints passwords or raw DATABASE_URL to logs.
#
# Required env:
#   DATABASE_URL         - PostgreSQL connection URI (supports custom host/port/user/pass/db/sslmode)
#
# Optional env:
#   EXPECTED_DB_NAME     - Fails fast if connected database name does not match
#   MIGRATE_IMAGE        - Docker image containing prisma CLI & migrations (required when --run-migrate)
#   DOCKER_NETWORK       - Docker network to attach psql / migrate containers to (optional)
#   PSQL_IMAGE           - Postgres client image (default: postgres:16-alpine)
#   LOCK_KEY             - PostgreSQL advisory lock key (default: 847291042)
#   LOCK_HOLD_SECONDS    - Extra hold seconds for concurrency testing (default: 0)

set -euo pipefail

RUN_MIGRATE=false
RUN_BACKFILL=false

for arg in "$@"; do
  case "$arg" in
    --run-migrate) RUN_MIGRATE=true ;;
    --run-backfill) RUN_BACKFILL=true ;;
    *)
      echo "Unknown argument: $arg" >&2
      exit 2
      ;;
  esac
done

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL environment variable is required (no hardcoded credentials allowed)." >&2
  exit 2
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
PREFLIGHT_SQL="${REPO_ROOT}/BusFlow-Backend/prisma/scripts/preflight.sql"
BACKFILL_SQL="${REPO_ROOT}/BusFlow-Backend/prisma/scripts/backfill-reschedule-binding.sql"
PSQL_IMAGE="${PSQL_IMAGE:-postgres:16-alpine}"
LOCK_KEY="${LOCK_KEY:-847291042}"
LOCK_HOLD_SECONDS="${LOCK_HOLD_SECONDS:-0}"

NET_ARGS=()
if [[ -n "${DOCKER_NETWORK:-}" ]]; then
  NET_ARGS=(--network "${DOCKER_NETWORK}")
fi

run_psql() {
  docker run --rm -i "${NET_ARGS[@]}" -e "DATABASE_URL=${DATABASE_URL}" "${PSQL_IMAGE}" \
    psql "${DATABASE_URL}" -v ON_ERROR_STOP=1 "$@"
}

# 1) Verify connectivity and target DB identity without leaking credentials
CONNECTED_DB="$(run_psql -t -A -c "SELECT current_database();" | tr -d '\r\n')"
if [[ -z "${CONNECTED_DB}" ]]; then
  echo "ERROR: Failed to verify connected PostgreSQL database." >&2
  exit 1
fi
echo "[Target] Connected to PostgreSQL database='${CONNECTED_DB}'"

if [[ -n "${EXPECTED_DB_NAME:-}" && "${CONNECTED_DB}" != "${EXPECTED_DB_NAME}" ]]; then
  echo "ERROR: Target database mismatch! Connected='${CONNECTED_DB}', Expected='${EXPECTED_DB_NAME}'." >&2
  exit 1
fi

# 2) Acquire PostgreSQL session advisory lock to prevent concurrent migration runners
LOCK_CONTAINER="busflow-mig-lock-$$-$(date +%s)"
LOCK_READY_FILE="$(mktemp)"
cleanup() {
  docker stop -t 2 "${LOCK_CONTAINER}" >/dev/null 2>&1 || true
  docker rm -f "${LOCK_CONTAINER}" >/dev/null 2>&1 || true
  rm -f "${LOCK_READY_FILE}"
}
trap cleanup EXIT

# Open a dedicated session holding pg_try_advisory_lock until script exits
docker run -d --name "${LOCK_CONTAINER}" "${NET_ARGS[@]}" \
  -e "DATABASE_URL=${DATABASE_URL}" \
  "${PSQL_IMAGE}" sh -c "
    psql \"\${DATABASE_URL}\" -v ON_ERROR_STOP=1 -t -A -c \"
      DO \\\$\\\$
      BEGIN
        IF NOT pg_try_advisory_lock(${LOCK_KEY}) THEN
          RAISE EXCEPTION 'MIGRATION_LOCK_BUSY';
        END IF;
        PERFORM pg_sleep(600);
      END \\\$\\\$;
    \"
  " >/dev/null

# Wait briefly for lock acquisition or immediate failure
sleep 1
LOCK_STATUS="$(docker inspect -f '{{.State.Running}}' "${LOCK_CONTAINER}" 2>/dev/null || echo 'false')"
if [[ "${LOCK_STATUS}" != "true" ]]; then
  LOCK_LOGS="$(docker logs "${LOCK_CONTAINER}" 2>&1 || true)"
  if echo "${LOCK_LOGS}" | grep -q "MIGRATION_LOCK_BUSY"; then
    echo "ERROR: MIGRATION_LOCK_BUSY - another migration runner currently holds advisory lock ${LOCK_KEY}." >&2
  else
    echo "ERROR: Failed to acquire migration advisory lock." >&2
  fi
  exit 1
fi
echo "[Lock] Acquired PostgreSQL advisory lock ${LOCK_KEY}"

if [[ "${LOCK_HOLD_SECONDS}" -gt 0 ]]; then
  sleep "${LOCK_HOLD_SECONDS}"
fi

# 3) Run preflight SQL
echo "[Preflight] Inspecting database '${CONNECTED_DB}'..."
PREFLIGHT_OUT="$(run_psql -t -A -F '=' < "${PREFLIGHT_SQL}")"

BLOCKERS=()
FRESH_INSTALL=0
while IFS= read -r line; do
  line="${line//$'\r'/}"
  [[ -z "${line}" ]] && continue
  echo "PREFLIGHT:${line}"
  name="${line%%=*}"
  cnt="${line#*=}"
  if [[ "${name}" == "FRESH_INSTALL" && "${cnt}" == "1" ]]; then
    FRESH_INSTALL=1
  fi
  if [[ "${name}" == "NEGATIVE_LOYALTY_POINTS" || "${name}" == "DUPLICATE_ACTIVE_DOI_SOAT_REFUND" || "${name}" == "DUPLICATE_ACTIVE_REQUEST_REFUND" ]]; then
    if [[ "${cnt}" -gt 0 ]]; then
      BLOCKERS+=("${name}=${cnt}")
    fi
  fi
done <<< "${PREFLIGHT_OUT}"

if [[ "${#BLOCKERS[@]}" -gt 0 ]]; then
  echo "ERROR: PREFLIGHT_BLOCKED: Resolve data anomalies before running prisma migrate deploy: ${BLOCKERS[*]}" >&2
  exit 1
fi

if [[ "${FRESH_INSTALL}" -eq 1 ]]; then
  echo "[Preflight] Fresh database detected (no existing business tables). Proceeding safely."
fi

# 4) Run Prisma migrate deploy using immutable release image
if [[ "${RUN_MIGRATE}" == "true" ]]; then
  if [[ -z "${MIGRATE_IMAGE:-}" ]]; then
    echo "ERROR: MIGRATE_IMAGE is required when --run-migrate is specified." >&2
    exit 2
  fi
  echo "[Migrate] Running prisma migrate deploy using image '${MIGRATE_IMAGE}'..."
  docker run --rm "${NET_ARGS[@]}" \
    -e "DATABASE_URL=${DATABASE_URL}" \
    -e "DATABASE_READ_URL=${DATABASE_URL}" \
    "${MIGRATE_IMAGE}" npx prisma migrate deploy
fi

# 5) Run safe idempotent backfill
if [[ "${RUN_BACKFILL}" == "true" ]]; then
  echo "[Backfill] Running safe idempotent reschedule binding backfill on '${CONNECTED_DB}'..."
  BACKFILL_OUT="$(run_psql -t -A < "${BACKFILL_SQL}")"
  while IFS= read -r line; do
    line="${line//$'\r'/}"
    [[ -z "${line}" ]] && continue
    echo "BACKFILL:${line}"
  done <<< "${BACKFILL_OUT}"
fi

echo "MIGRATION_WORKFLOW=PASS"
