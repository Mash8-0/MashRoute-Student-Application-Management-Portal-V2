#!/usr/bin/env bash
# Reviewed versioned release only. Never fetches arbitrary new source or replaces secrets.
set -euo pipefail
MASHROUTE_RELEASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MASHROUTE_MODE="${1:-prepare}"
: "${MASHROUTE_SHARED_DIR:?Set the persistent shared directory}"
: "${MASHROUTE_RELEASE_ID:?Set the reviewed release directory name}"
: "${MASHROUTE_TESTED_NODE:?Set the exact runtime version verified in rehearsal, e.g. v24.14.1}"
[[ "$(basename "$MASHROUTE_RELEASE_DIR")" == "$MASHROUTE_RELEASE_ID" ]] || { echo 'Release ID mismatch'; exit 1; }
[[ "$(node --version)" == "$MASHROUTE_TESTED_NODE" ]] || { echo 'Runtime differs from the rehearsed version'; exit 1; }
[[ "$MASHROUTE_SHARED_DIR" = /* && "$MASHROUTE_SHARED_DIR" != "$MASHROUTE_RELEASE_DIR"* ]] || { echo 'Persistent storage must be outside the release'; exit 1; }
cd "$MASHROUTE_RELEASE_DIR"
python3 scripts/verify-release.py
[[ -f "$MASHROUTE_SHARED_DIR/backend.env" ]] || { echo 'Existing operator-managed environment missing'; exit 1; }
[[ -e backend/.env ]] || ln -s "$MASHROUTE_SHARED_DIR/backend.env" backend/.env
[[ "$(readlink backend/.env)" == "$MASHROUTE_SHARED_DIR/backend.env" ]] || { echo 'Expected shared environment symlink'; exit 1; }
if [[ "$MASHROUTE_MODE" == prepare ]]; then
  (cd backend && npm ci && npm run prisma:generate && npm test)
  (cd frontend && npm ci && npm run lint && npm run build)
  node -e "require('fs').writeFileSync('.prepared-release.json',JSON.stringify({node:process.version,at:new Date().toISOString()}))"
  echo 'Build prepared. Production schema and services were not changed.'
  exit 0
fi
[[ "$MASHROUTE_MODE" == activate ]] || { echo 'Use prepare or activate'; exit 1; }
[[ -f .prepared-release.json ]] || { echo 'Prepare and test this release first'; exit 1; }
: "${MASHROUTE_BACKUP_EVIDENCE:?Path to verified database/private-file restore evidence}"
[[ -f "$MASHROUTE_BACKUP_EVIDENCE" ]] || exit 1
[[ "${MASHROUTE_WRITES_PAUSED:-false}" == true ]] || { echo 'Pause writes and workers before migration'; exit 1; }
(cd backend && node -r dotenv/config scripts/upgrade-preflight.js && npm run prisma:deploy)
# The operator runs reviewed per-tenant backfills and compares balances before switching.
echo 'Migrations applied. Run reviewed reconciliation and smoke checks before changing the current symlink.'
echo 'Workers and outbound delivery remain governed by the preserved environment. This script does not enable them.'
