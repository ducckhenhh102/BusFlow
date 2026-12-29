#!/usr/bin/env bash
# QA-034 / QA-037 / QA-038: Builds an immutable release-manifest.json binding exact Git checkout SHA,
# matching 40-char hex image tags, and SHA256 checksums of all static deployment/migration/init artifacts
# (strictly excluding .env, private keys, and TLS certificates).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
OUT_FILE="${1:-${REPO_ROOT}/release-manifest.json}"
GHCR_OWNER="${GHCR_OWNER:-ducckhenhh102}"
ACTUAL_HEAD_SHA="$(git -C "${REPO_ROOT}" rev-parse HEAD)"
GIT_SHA="${GIT_SHA:-${ACTUAL_HEAD_SHA}}"
IMAGE_TAG="${IMAGE_TAG:-${GIT_SHA}}"

ARTIFACTS=(
  "BusFlow-Infra/docker-compose.yml"
  "BusFlow-Infra/docker-compose.prod.yml"
  "BusFlow-Infra/nginx/gateway.prod.conf"
  "BusFlow-Infra/postgres/init.sql"
  "BusFlow-Backend/prisma/scripts/preflight.sql"
  "BusFlow-Backend/prisma/scripts/backfill-reschedule-binding.sql"
  "BusFlow-Infra/scripts/migrate-prod.sh"
  "BusFlow-Infra/scripts/migration-runner.js"
  "BusFlow-Infra/scripts/verify-release-manifest.sh"
)

python3 - "${REPO_ROOT}" "${OUT_FILE}" "${GHCR_OWNER}" "${ACTUAL_HEAD_SHA}" "${GIT_SHA}" "${IMAGE_TAG}" "${ARTIFACTS[@]}" <<'PY'
import hashlib, json, os, re, sys
from datetime import datetime, timezone

repo_root, out_file, owner, actual_head, git_sha, image_tag = sys.argv[1:7]
rel_paths = sys.argv[7:]

sha40 = re.compile(r"^[0-9a-f]{40}$")
if not sha40.match(actual_head):
    raise SystemExit(f"INVALID_HEAD_SHA: {actual_head}")
if not sha40.match(git_sha):
    raise SystemExit(f"INVALID_GIT_SHA: '{git_sha}' (must be a full 40-char lowercase hex commit SHA)")
if not sha40.match(image_tag):
    raise SystemExit(f"INVALID_IMAGE_TAG: '{image_tag}' (must be a full 40-char lowercase hex commit SHA; mutable tags are forbidden)")
if git_sha != image_tag:
    raise SystemExit(f"SHA_MISMATCH: GIT_SHA={git_sha} does not match IMAGE_TAG={image_tag}")
if actual_head != git_sha:
    raise SystemExit(f"CHECKOUT_SHA_MISMATCH: repo HEAD={actual_head} does not match requested GIT_SHA={git_sha}")

checksums = {}
for rel in rel_paths:
    full = os.path.join(repo_root, rel)
    if not os.path.isfile(full):
        raise SystemExit(f"ARTIFACT_MISSING: {rel}")
    with open(full, "rb") as f:
        checksums[rel] = hashlib.sha256(f.read()).hexdigest()

manifest = {
    "schema_version": 2,
    "generated_at": datetime.now(timezone.utc).isoformat(),
    "ghcr_owner": owner,
    "git_sha": git_sha,
    "image_tag": image_tag,
    "images": {
        "backend": f"ghcr.io/{owner}/busflow-backend:{image_tag}",
        "frontend_user": f"ghcr.io/{owner}/busflow-frontend-user:{image_tag}",
        "frontend_admin": f"ghcr.io/{owner}/busflow-frontend-admin:{image_tag}",
        "landing": f"ghcr.io/{owner}/busflow-landing:{image_tag}",
    },
    "artifacts": checksums,
}

with open(out_file, "w", encoding="utf-8") as f:
    json.dump(manifest, f, indent=2, sort_keys=True)
    f.write("\n")

print(f"RELEASE_MANIFEST_BUILT={out_file} sha={git_sha} tag={image_tag} files={len(checksums)}")
PY
