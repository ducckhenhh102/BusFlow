#!/usr/bin/env bash
# QA-034: Verifies release-manifest.json integrity, SHA256 checksums, immutable image tag,
# and ensures no secret files (.env, *.pem, *.key) are bundled in the manifest.
set -euo pipefail

MANIFEST_FILE="${1:?Usage: verify-release-manifest.sh <manifest.json> [release_root] [expected_tag]}"
RELEASE_ROOT="${2:-$(dirname "${MANIFEST_FILE}")}"
EXPECTED_TAG="${3:-}"

python3 - "${MANIFEST_FILE}" "${RELEASE_ROOT}" "${EXPECTED_TAG}" <<'PY'
import hashlib, json, os, sys

manifest_file, release_root, expected_tag = sys.argv[1:4]
if not os.path.isfile(manifest_file):
    raise SystemExit(f"MANIFEST_MISSING: {manifest_file}")

with open(manifest_file, "r", encoding="utf-8") as f:
    m = json.load(f)

image_tag = m.get("image_tag", "")
if not image_tag:
    raise SystemExit("MANIFEST_INVALID: missing image_tag")
if expected_tag and image_tag != expected_tag:
    raise SystemExit(f"TAG_MISMATCH: manifest={image_tag} expected={expected_tag}")

artifacts = m.get("artifacts", {})
if not artifacts:
    raise SystemExit("MANIFEST_INVALID: empty artifacts list")

for rel, expected_sha in artifacts.items():
    lower = rel.lower()
    if lower.endswith(".env") or "/.env" in lower or lower.endswith(".pem") or lower.endswith(".key"):
        raise SystemExit(f"FORBIDDEN_SECRET_IN_MANIFEST: {rel}")
    full = os.path.join(release_root, rel)
    if not os.path.isfile(full):
        raise SystemExit(f"ARTIFACT_MISSING: {rel}")
    with open(full, "rb") as f:
        actual_sha = hashlib.sha256(f.read()).hexdigest()
    if actual_sha != expected_sha:
        raise SystemExit(f"CHECKSUM_MISMATCH: {rel} expected={expected_sha} actual={actual_sha}")

print(f"RELEASE_MANIFEST_VERIFIED=PASS tag={image_tag} files={len(artifacts)}")
PY
