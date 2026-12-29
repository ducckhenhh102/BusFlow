#!/usr/bin/env bash
# QA-034 / QA-037 / QA-038: Independently verifies release-manifest.json integrity,
# strict 40-char commit SHA equality (git_sha == image_tag == expected_sha == all 4 image tags),
# presence of all required static artifacts (including postgres/init.sql & migration-runner.js),
# SHA256 checksums, and absence of secret files (.env, *.pem, *.key).
set -euo pipefail

MANIFEST_FILE="${1:?Usage: verify-release-manifest.sh <manifest.json> [release_root] [expected_sha]}"
RELEASE_ROOT="${2:-$(dirname "${MANIFEST_FILE}")}"
EXPECTED_SHA="${3:-}"

python3 - "${MANIFEST_FILE}" "${RELEASE_ROOT}" "${EXPECTED_SHA}" <<'PY'
import hashlib, json, os, re, sys

manifest_file, release_root, expected_sha = sys.argv[1:4]
if not os.path.isfile(manifest_file):
    raise SystemExit(f"MANIFEST_MISSING: {manifest_file}")

with open(manifest_file, "r", encoding="utf-8") as f:
    m = json.load(f)

sha40 = re.compile(r"^[0-9a-f]{40}$")
git_sha = str(m.get("git_sha", ""))
image_tag = str(m.get("image_tag", ""))

if not sha40.match(git_sha):
    raise SystemExit(f"INVALID_GIT_SHA: '{git_sha}'")
if not sha40.match(image_tag):
    raise SystemExit(f"INVALID_IMAGE_TAG: '{image_tag}'")
if git_sha != image_tag:
    raise SystemExit(f"SHA_MISMATCH: manifest git_sha={git_sha} != image_tag={image_tag}")
if expected_sha:
    if not sha40.match(expected_sha):
        raise SystemExit(f"INVALID_EXPECTED_SHA: '{expected_sha}'")
    if git_sha != expected_sha or image_tag != expected_sha:
        raise SystemExit(f"TAG_MISMATCH: manifest={git_sha}/{image_tag} expected={expected_sha}")

images = m.get("images", {})
required_images = {
    "backend": "busflow-backend",
    "frontend_user": "busflow-frontend-user",
    "frontend_admin": "busflow-frontend-admin",
    "landing": "busflow-landing",
}
owner = str(m.get("ghcr_owner", "")).strip()
for key, repo_name in required_images.items():
    ref = str(images.get(key, ""))
    if not ref:
        raise SystemExit(f"IMAGE_MISSING: {key}")
    if owner:
        expected_ref = f"ghcr.io/{owner}/{repo_name}:{git_sha}"
        if ref != expected_ref:
            raise SystemExit(f"IMAGE_VERSION_MISMATCH: {key}='{ref}' expected='{expected_ref}'")
    else:
        if not ref.endswith(f"/{repo_name}:{git_sha}"):
            raise SystemExit(f"IMAGE_VERSION_MISMATCH: {key}='{ref}' does not match '{repo_name}:{git_sha}'")

artifacts = m.get("artifacts", {})
if not artifacts:
    raise SystemExit("MANIFEST_INVALID: empty artifacts list")

required_artifacts = [
    "BusFlow-Infra/docker-compose.yml",
    "BusFlow-Infra/docker-compose.prod.yml",
    "BusFlow-Infra/nginx/gateway.prod.conf",
    "BusFlow-Infra/postgres/init.sql",
    "BusFlow-Backend/prisma/scripts/preflight.sql",
    "BusFlow-Backend/prisma/scripts/backfill-reschedule-binding.sql",
    "BusFlow-Infra/scripts/migrate-prod.sh",
    "BusFlow-Infra/scripts/migration-runner.js",
    "BusFlow-Infra/scripts/verify-release-manifest.sh",
]
for req in required_artifacts:
    if req not in artifacts:
        raise SystemExit(f"REQUIRED_ARTIFACT_MISSING_FROM_MANIFEST: {req}")

for rel, expected_digest in artifacts.items():
    lower = rel.lower()
    if lower.endswith(".env") or "/.env" in lower or lower.endswith(".pem") or lower.endswith(".key"):
        raise SystemExit(f"FORBIDDEN_SECRET_IN_MANIFEST: {rel}")
    full = os.path.join(release_root, rel)
    if not os.path.isfile(full):
        raise SystemExit(f"ARTIFACT_MISSING: {rel}")
    with open(full, "rb") as f:
        actual_digest = hashlib.sha256(f.read()).hexdigest()
    if actual_digest != expected_digest:
        raise SystemExit(f"CHECKSUM_MISMATCH: {rel} expected={expected_digest} actual={actual_digest}")

print(f"RELEASE_MANIFEST_VERIFIED=PASS sha={git_sha} tag={image_tag} files={len(artifacts)}")
PY
