#!/usr/bin/env bash
# QA-033 / QA-036 / QA-039: Production-safe database preflight, advisory-locked migration, and backfill runner.
# - NEVER hardcodes development credentials.
# - NEVER passes DATABASE_URL or passwords in command arguments (uses chmod 600 temporary --env-file).
# - NEVER uses pg_sleep(600); advisory lock is held on a live pg.Client session and released immediately in finally.
#
# Required env:
#   DATABASE_URL         - PostgreSQL connection URI (custom host/port/user/pass/db/sslmode)
#   MIGRATE_IMAGE        - Release Docker image containing node, pg, prisma & migrations
#
# Optional env:
#   EXPECTED_DB_NAME     - Fails fast if connected database name does not match
#   DOCKER_NETWORK       - Docker network to attach the migration runner container to
#   LOCK_KEY             - PostgreSQL advisory lock key (default: 847291042)
#   LOCK_HOLD_SECONDS    - Extra hold seconds for concurrency testing (default: 0)

set -euo pipefail

RUNNER_ARGS=()
for arg in "$@"; do
  case "$arg" in
    --run-migrate|--run-backfill) RUNNER_ARGS+=("$arg") ;;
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

MIGRATE_IMAGE="${MIGRATE_IMAGE:-busflow-api-prod:latest}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
RUNNER_JS="${SCRIPT_DIR}/migration-runner.js"
PREFLIGHT_SQL="${REPO_ROOT}/BusFlow-Backend/prisma/scripts/preflight.sql"
BACKFILL_SQL="${REPO_ROOT}/BusFlow-Backend/prisma/scripts/backfill-reschedule-binding.sql"

SECRET_DIR="$(mktemp -d)"
SECRET_ENV_FILE="${SECRET_DIR}/db.env"
cleanup() {
  rm -rf "${SECRET_DIR}"
}
trap cleanup EXIT

chmod 700 "${SECRET_DIR}"
(
  umask 077
  printf 'DATABASE_URL=%s\n' "${DATABASE_URL}" > "${SECRET_ENV_FILE}"
  printf 'DATABASE_READ_URL=%s\n' "${DATABASE_READ_URL:-${DATABASE_URL}}" >> "${SECRET_ENV_FILE}"
)
chmod 600 "${SECRET_ENV_FILE}"

DOCKER_ARGS=(run --rm --env-file "${SECRET_ENV_FILE}")
if [[ -n "${DOCKER_NETWORK:-}" ]]; then
  DOCKER_ARGS+=(--network "${DOCKER_NETWORK}")
fi
if [[ -n "${EXPECTED_DB_NAME:-}" ]]; then
  DOCKER_ARGS+=(-e "EXPECTED_DB_NAME=${EXPECTED_DB_NAME}")
fi
if [[ -n "${LOCK_KEY:-}" ]]; then
  DOCKER_ARGS+=(-e "LOCK_KEY=${LOCK_KEY}")
fi
if [[ -n "${LOCK_HOLD_SECONDS:-}" ]]; then
  DOCKER_ARGS+=(-e "LOCK_HOLD_SECONDS=${LOCK_HOLD_SECONDS}")
fi

DOCKER_ARGS+=(
  -v "${RUNNER_JS}:/scripts/migration-runner.js:ro"
  -v "${PREFLIGHT_SQL}:/scripts/preflight.sql:ro"
  -v "${BACKFILL_SQL}:/scripts/backfill-reschedule-binding.sql:ro"
  "${MIGRATE_IMAGE}"
  node /scripts/migration-runner.js
)
if [[ "${#RUNNER_ARGS[@]}" -gt 0 ]]; then
  DOCKER_ARGS+=("${RUNNER_ARGS[@]}")
fi

docker "${DOCKER_ARGS[@]}"
