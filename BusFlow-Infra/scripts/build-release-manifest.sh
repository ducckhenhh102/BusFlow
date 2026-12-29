#!/usr/bin/env bash
# QA-034: Builds an immutable release-manifest.json binding Git SHA, immutable image tags,
# and SHA256 checksums of all deployment & migration artifacts (excluding secrets/.env/certs).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
OUT_FILE="${1:-${REPO_ROOT}/release-manifest.json}"
GHCR_OWNER="${GHCR_OWNER:-ducckhenhh102}"
GIT_SHA="${GIT_SHA:-$(git -C "${REPO_ROOT}" rev-parse HEAD)}"
IMAGE_TAG="${IMAGE_TAG:-${GIT_SHA}}"

ARTIFACTS=(
  "BusFlow-Infra/docker-compose.yml"
  "BusFlow-Infra/docker-compose.prod.yml"
  "BusFlow-Infra/nginx/gateway.prod.conf"
  "BusFlow-Backend/prisma/scripts/preflight.sql"
  "BusFlow-Backend/prisma/scripts/backfill-reschedule-binding.sql"
  "BusFlow-Infra/scripts/migrate-prod.sh"
  "BusFlow-Infra/scripts/verify-release-manifest.sh"
)

python3 - "${REPO_ROOT}" "${OUT_FILE}" "${GHCR_OWNER}" "${GIT_SHA}" "${IMAGE_TAG}" "${ARTIFACTS[@]}" <<'PY'
import hashlib, json, os, sys
from datetime import datetime, timezone

repo_root, out_file, owner, git_sha, image_tag = sys.argv[1:6]
rel_paths = sys.argv[6:]

checksums = {}
for rel in rel_paths:
    full = os.path.join(repo_root, rel)
    if not os.path.isfile(full):
        raise SystemExit(f"Missing release artifact: {rel}")
    with open(full, "rb") as f:
        checksums[rel] = hashlib.sha256(f.read()).hexdigest()

manifest = {
    "schema_version": 1,
    "generated_at": datetime.now(timezone.utc).isoformat(),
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
