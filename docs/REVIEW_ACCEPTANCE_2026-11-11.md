# Review acceptance — 11 November 2026

Implemented in `review/portal-audit-2026-11-11`, directly based on current GitHub `main` at `bef7207988e688d46a9c6dce0c18f96514bf1d2c`. The supplied archive's application source matched main. Existing local configuration and private files were preserved. [Provenance and baseline](qa/review-2026-11-11/provenance.json) distinguish the temporary archive checkpoint from the genuine upstream commit.

This is a tested local review release. It is not a production deployment or a certification of unavailable historical data and live providers.

## Review material

- [Module, route, role and workflow coverage; fixes and cleanup](PORTAL_REVIEW_2026-11-11.md).
- [API contracts, dynamic callers and external-consumer unknowns](API_CONTRACT_REVIEW_2026-11-11.md), [every explicit mounted route](qa/review-2026-11-11/api-coverage.csv), [machine-readable inventory](qa/review-2026-11-11/api-inventory.json).
- [Finance controls and accounting evidence](qa/review-2026-11-11/finance-review.md), [frontend regressions](qa/review-2026-11-11/frontend-review.md), [design/accessibility review](qa/review-2026-11-11/design-review.md).
- [Screenshot index](qa/review-2026-11-11/screenshots.md), including the actual Finance overview and commission detail in both themes and desktop/mobile sizes.
- [Exact Hostinger prepare, activation and rollback procedure](HOSTINGER_REVIEW_RUNBOOK_2026-11-11.md).

## Environment and baseline

Node `v24.12.0`, npm `11.6.2`, native PostgreSQL `16.11` at `127.0.0.1:55439`, database `mashroute_test`; Chromium from the locked Playwright package. Node satisfies both package engine declarations. Both dependency lockfiles were used; the release rehearsal performs fresh `npm ci` installs. The native PostgreSQL client binaries used for backup and restore were built from the official 16.11 source with its published checksum verified.

On immutable main: frontend lint/build passed, application-flow unit tests **2 passed**, and the flagged backend suite **125 passed, 0 failed, 0 skipped**. Both bundled Noto Sans font binaries were present. The missing-font failure described in the supplied earlier review did not reproduce, so invoice code was not changed to bypass it. [Baseline integration log](qa/review-2026-11-11/baseline-integration.txt).

Baseline counts: **547 tracked files, 79 Prisma models, 24 migrations, 253 versioned HTTP method/path pairs, 255 explicit frontend Axios calls**. Final source has **83 models, 26 migrations, 254 versioned method/path pairs and 257 Axios calls**; the final tracked-file count, including evidence, is in the inventory. The six dynamic caller expressions are individually resolved in the API report. API counts exclude implicit HEAD/CORS OPTIONS and describe source, not exhaustive runtime coverage.

## Final validation

All results below are from the final source checks; earlier diagnostic failures are retained separately.

| Check | Result / evidence |
|---|---|
| Prisma validate, generate, migrate status | PASS; 26 migrations current — [log](qa/review-2026-11-11/final-prisma.txt) |
| Backend, both integration flags | 174 passed, 0 failed, 0 skipped — [log](qa/review-2026-11-11/final-backend.txt) |
| Frontend ESLint, zero-warning policy | PASS — [log](qa/review-2026-11-11/final-lint.txt) |
| Production frontend build | PASS — [log](qa/review-2026-11-11/final-build.txt) |
| Application-flow unit tests | 2 passed, 0 failed — [log](qa/review-2026-11-11/final-flow-tests.txt) |
| Combined Chromium desktop/mobile suites | 138 passed, 0 failed, 0 skipped, 0 flaky — [log](qa/review-2026-11-11/final-browser.txt), [JSON](qa/review-2026-11-11/final-browser-results.json) |
| Fresh empty-database bootstrap | PASS; 26 migrations — [log](qa/review-2026-11-11/final-fresh-install.txt) |
| Old-schema upgrade, repeatable backfill, native dump/restore | PASS; stable IDs, counts/totals, 26 migration names/checksums preserved — [log](qa/review-2026-11-11/final-upgrade-restore.txt) |
| English/Bangla document generation and visual check | PASS; 45 lines, 5 pages, total 4490, no draft watermark — [PDF evidence](qa/review-2026-11-11/pdf/validation.json) |
| Local packaged release prepare / activate | PASS; fresh locked installs, 108 unit tests passed / 10 integration skips, lint/build and 26 migrations — [prepare](qa/review-2026-11-11/release-prepare.txt), [activate](qa/review-2026-11-11/release-activate.txt) |
| Packaged API smoke | PASS; readiness 200, protected API 401, public uploads 401 — [JSON](qa/review-2026-11-11/release-smoke.json) |

The browser breakdown is 48 application, 2 student-profile, 12 experience, 6 finance, 16 design, 50 regression and 4 signup cases. All 183 backend JavaScript files also passed `node --check`.

The API boundary integration sends missing and malformed authentication to all 257 enumerated API method/path entries (514 requests). It is included in the backend count; it is not a claim that every business payload was exercised. Provider recovery uses blocked external networking and provider doubles. Browser tests combine actual local workflows and explicit intercepted failure/race/permission fixtures, described in their reports.

### Reproduction commands

Use disposable data only. The integration tests deliberately reject an unexpected database host, port or name. Preserve production secrets; these are synthetic test values and must never become deployed credentials.

```sh
export DATABASE_URL=postgresql://mashroute@127.0.0.1:55439/mashroute_test
export NODE_ENV=test
export OUTBOUND_MESSAGING_ENABLED=false
export NOTIFICATION_WORKER_ENABLED=false
export STORAGE_SYNC_WORKER_ENABLED=false
export USE_LOCAL_STORAGE=true
export UPLOADS_ROOT=/tmp/mashroute-native-pg/uploads
export JWT_SECRET=review-synthetic-access-secret
export JWT_REFRESH_SECRET=review-synthetic-refresh-secret
export PAYMENT_ACCOUNT_ENCRYPTION_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123
export RESEND_API_KEY='' GOOGLE_CLIENT_ID='' GOOGLE_CLIENT_SECRET=''
export GOOGLE_REFRESH_TOKEN='' GOOGLE_REFRESH_TOKEN_FILE='' GOOGLE_DRIVE_FOLDER_ID=''
export WHATSAPP_ACCESS_TOKEN='' WHATSAPP_PHONE_NUMBER_ID=''
export CLOUDINARY_API_KEY='' CLOUDINARY_API_SECRET=''

# From repository root; the API inventory uses the frontend Babel parser:
cd frontend
npm ci
cd ../backend
npm ci
npx prisma validate
npx prisma generate
npx prisma migrate status
node scripts/audit-api-contracts.js ../docs/qa/review-2026-11-11
MASHROUTE_INTEGRATION=1 MASHROUTE_PROFILE_INTEGRATION=1 npm test -- --test-concurrency=1
node scripts/audit-data-integrity.js
PG_DUMP_BIN=/tmp/mashroute-pg-clients/install/bin/pg_dump \
PG_RESTORE_BIN=/tmp/mashroute-pg-clients/install/bin/pg_restore \
  node scripts/verify-finance-upgrade.js
```

For a **verified empty disposable database only**, use `MASHROUTE_EMPTY_DATABASE_BOOTSTRAP=1 node scripts/bootstrap-empty-database.js` before testing. Existing databases use the migration deployment procedure in the runbook; the empty bootstrap is not an upgrade command. The final fresh-install rehearsal used its own `mashroute_review_fresh_20261111` database.

Run preview seed/finance fixture commands only in the guarded disposable preview, then start the API and Vite in separate terminals with the same isolated environment. The seed creates admin, staff, agent and super-admin synthetic accounts. Preview credentials and database restrictions are documented in the seed script. Do not seed a real environment. For a fresh database, choose a new finance state path as below, preserving committed evidence; for a resumed run against the same database, reuse that run's state path. Never discard state to rerun postings in a nonzero preview ledger.

```sh
# backend, synthetic database:
MASHROUTE_PREVIEW_FIXTURES=1 node scripts/seed-upgrade-preview.js
PORT=3001 node src/server.js
# separate terminal, same environment:
export MASHROUTE_REVIEW_STATE="$(mktemp -d /tmp/mashroute-finance-state.XXXXXX)/finance-fixture.json"
MASHROUTE_REVIEW_FIXTURE=1 node scripts/seed-finance-review.js
# Capture ready-to-claim state before settling:
MASHROUTE_REVIEW_FIXTURE=1 node scripts/seed-finance-review.js settle

# frontend:
npm ci
npm run lint
npm run build
node --test tests/*.test.js
npx playwright install chromium
npm run dev -- --host 127.0.0.1
# separate frontend terminal after both services are ready:
npx playwright test --config playwright.audit.config.js
```

The finance fixture retains JSON snapshots of ready-to-claim and settled states; browser runs capture the separate screenshots. Its final MYR figures are earned revenue **3000**, expense **500**, operating profit **2500**, cash **2800**, supplier payable **300**, remaining commission **0**. The independent RM 10,000 direct-university tuition test clears the student obligation with zero agency cash and income. Assertions cover reports, ledger, drill-downs/CSV, duplicate requests, partial refunds, concurrency, delegated permissions, approvals, material-edit reapproval, source adapters, reversals and locked periods.

PDF generation: `node backend/scripts/verify-finance-pdfs.js docs/qa/review-2026-11-11/pdf`. Poppler was unavailable locally; PyMuPDF 1.26.5 rendered every page and all five PNGs were visually inspected. Bangla extraction ordering is not represented as linguistic proofreading.

## Bundle, dependencies and operational findings

| Main build artifact | Main baseline | Review |
|---|---:|---:|
| Main entry, raw / gzip kB | 1043.16 / 286.00 | 257.86 / 83.60 |
| IIMAT renderer, raw / gzip kB | 1469.64 / 492.55 | 1469.61 / 492.55 |

Route-level lazy loading reduces the main entry by approximately 75% raw and 71% gzip. IIMAT remains lazy and large; the build warning and shared static/dynamic PDF-renderer import warning remain documented. Fonts, templates and compatible routes were retained. Four generated log audit manifests were removed from tracking without deleting local files or audit history.

Multer was upgraded to 2.5.0 because the old multipart parser was affected by an unauthenticated denial-of-service advisory; public signup makes this relevant. [Primary advisory](https://github.com/expressjs/multer/security/advisories/GHSA-wc9g-mqfw-jrwm), [release notes](https://github.com/expressjs/multer/releases/tag/v2.5.0). The 12 multipart regressions and 10 tenant/storage regressions exercise the upgraded parser, aborted/truncated requests, exact error status, preserved successful bytes, transactional ownership and failure cleanup; they are included in the 174-test backend run. The npm audit output alone had omitted this older-version issue, so its empty production result is not treated as a universal safety guarantee.

Two moderate development-only nodemon/minimatch audit findings remain. The advisory's `optimizationLevel >= 2` trigger is not enabled by installed nodemon. A forced incompatible override was not applied. [Primary minimatch advisory](https://github.com/isaacs/minimatch/security/advisories/GHSA-g3hv-75wg-m249). Backend production and frontend dependency audits both report zero findings; their complete JSON output is retained in the review evidence. Existing deprecated ESLint/Recharts and transitive packages were not broadly upgraded in this functional review.

The first synthetic restore comparison exposed nondeterministic SQL grouping order; the verifier now orders grouped totals. A first local activation then correctly refused a synthetic raw-schema restore lacking `_prisma_migrations` history (`P3005`). The rehearsal now records only its known applied baseline/migrations, verifies their checksums after restore, and the final activation succeeds. Neither workaround baselines an unknown populated production database. The earlier failures are retained as diagnostic evidence, not hidden or counted as final passes.

## Release artifact and unresolved boundaries

`output/releases/mashroute-review-2026-11-11.zip` and its `.sha256` companion contain reviewed source, locked dependencies, fonts, migration history, tests and runbooks, with `SOURCE_MANIFEST.json`. [Package hash and size](qa/review-2026-11-11/release-package.json). The ZIP excludes secrets, installed dependencies, uploads, logs, generated builds and QA images. Evidence remains in this review branch. The manifest verifier was exercised in an extracted directory without Git metadata. The final package comparison verifies every prepared application-source byte is unchanged; only documentation is finalized after test completion.

Actual Hostinger Linux/PM2/Nginx/TLS switching and rollback were not run. Local prepare, activation against restored synthetic PostgreSQL, readiness and private-route denial are separate from that claim. No real emails, WhatsApp messages, Drive sync, production deployment or destructive business-data changes were performed.

No authorized historical staging restore was supplied. [Read-only SQL](qa/review-2026-11-11/staging-readonly-checks.sql) and `backend/scripts/audit-finance-readonly.sql` are supplied; their historical results remain unverified. Synthetic integrity reports contain deliberately injected provider-fixture storage owners and must not be used as production orphan counts. Production thresholds/delegates, provider credentials/delivery, live webhook subscriptions, OCR accuracy on real scans and undocumented external consumers still need evidence from the relevant environment. No claim of exhaustive payload combinations or formal accessibility certification is made.
