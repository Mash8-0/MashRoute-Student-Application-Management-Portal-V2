# Acceptance results — 3 November 2026

This report records checks executed against the modified V2 checkout. It is local/synthetic evidence, not a production deployment, live provider test, accounting approval or validation of the current server. The older `/Users/macminim2/MashRoute` reference was not modified.

## Runtime and checks

Node v24.14.1; PostgreSQL 16 in the disposable loopback-only `mashroute-local-db` container. Integration fixtures are guarded to `127.0.0.1:55439/mashroute_test`. Outbound messaging, notification workers and real providers remained disabled. Existing unit/static regression checks were retained; added finance/provider checks execute business behavior against PostgreSQL and provider doubles.

| Check | Newly observed result |
| --- | --- |
| Backend suite, including platform and six-step-profile database integration | **125 passed, 0 failed, 0 skipped** |
| Frontend ESLint | Passed, zero warnings |
| Frontend production build | Passed; existing large-chunk and third-party annotation warnings remain |
| Prisma schema and migration status | Schema valid; 24 migrations applied, database up to date |
| Backend/script JavaScript syntax | 153 files checked, no syntax failures |
| Finance browser suite, desktop + mobile | **6 passed** |
| Loading/navigation experience suite, desktop + mobile | **12 passed** |
| Focused application flow/admin correction/I Want To suite, desktop + mobile | **6 passed** |
| Local `/ready` after server restart | Database reachable; private storage readable/writable |
| Synthetic A4 PDF | Five pages, total MYR 4,490.00 after a MYR 10.00 line discount; no DRAFT watermark |
| PDF visual inspection | Long descriptions, Bangla glyphs, table headers, page numbers and final total reviewed |
| Upgrade/backfill/restore rehearsal | Passed on a newly created synthetic old-schema database; details below |
| Source ZIP | 386 source files, approximately 4.2 MB; manifest verified, forbidden paths absent, configured private secrets absent |
| Extracted ZIP installation | Fresh `npm ci` in both packages, Prisma generation and frontend lint/build passed |
| Extracted ZIP unit suite | 84 passed, 0 failed; 5 database/provider suites intentionally skipped without integration flags |

Commands, run from the indicated directory:

```sh
# backend; DATABASE_URL points only at the guarded disposable cluster
MASHROUTE_INTEGRATION=1 MASHROUTE_PROFILE_INTEGRATION=1 \
  OUTBOUND_MESSAGING_ENABLED=false NOTIFICATION_WORKER_ENABLED=false \
  USE_LOCAL_STORAGE=true npm test -- --test-concurrency=1

# frontend, with the local API and Vite servers running
npm run lint
npm run build
npx playwright test --config playwright.finance.config.js
npx playwright test --config playwright.experience.config.js
npx playwright test --config playwright.applications.config.js \
  --grep 'I Want To|admin changes can return|submit, admin acceptance'

# repository root; synthetic PDF only
node backend/scripts/verify-finance-pdfs.js docs/qa/finance-pdf

# backend; guarded disposable cluster only
node scripts/verify-finance-upgrade.js
```

Raw local logs are under `/tmp/mashroute-final-{backend-tests,frontend-build,finance-browser,experience-browser,application-browser,upgrade}.log`; they are excluded from the release. Reviewed browser/PDF artifacts remain in `docs/qa` and are excluded too. Poppler was unavailable on this host; PDF rendering used PyMuPDF 1.26.5 in a temporary virtual environment. Bangla was visually inspected; exact extracted Bangla word order is not asserted because glyph shaping can reorder extraction.

## Financial behavior exercised

The PostgreSQL scenario checks forecast exclusion, fixed/percentage timing independence, atomic recognition retries and conflicting-key rejection; the RM20,000 collection/RM2,000 retention/RM18,000 remittance example; RM3,000 later claim and RM1,000 receipt allocation; RM1,200 direct costs/RM800 operating expenses; MYR 3,000 net profit and MYR 1,000 cash movement; advance liability before earning; partial/full income credits; cash-transfer/capital neutrality; separate BDT; cross-tenant/role denial; and CSV formula escaping.

It also checks private company invoices without a fabricated student Payment, immutable issued numbers, an RM1,000 student invoice less RM400 verified payment equalling RM600 across invoice/fee/folio views, noncollectible drafts, reuse of an existing fee, concurrent invoice draft idempotency, university statement permissions, previous-period reporting, partial agent payouts and reversal, and linking already-earned retained income without earning or receiving it again.

The browser timeout case lets a real local finance save commit, deliberately loses its HTTP response, and verifies that reconciliation finds that same operation with exactly one POST. Loading checks cover delayed/failed/overlapping/cancelled requests, retained content, reduced motion, keyboard behavior and mobile layout. Application checks verify the requested menu and admin backward/arbitrary stage movement while preserving saved data.

## Integration evidence

Drive tests use a provider double: missing client secret fails readiness; a durable local file remains readable; simultaneous/resumed sync writes one remote object and verifies its checksum; tenant mismatch is denied. Actual Google OAuth, revoked credentials, quota errors, shared-drive rights and synthetic remote diagnostics require operator verification.

Resend tests verify raw-body signatures, invalid signatures, duplicate/out-of-order/early callbacks and nonregression after delivery/bounce. Existing outbox tests cover policy/consent/sharing, retries, ambiguity and concurrency. Student-invoice delivery is explicitly queued, deduplicated and tested with an injected sender; it becomes ACCEPTED, without claiming real delivery. No real recipient was contacted.

## Migration and reconciliation rehearsal

`verify-finance-upgrade.js` creates a fresh database using the preserved pre-finance schema/bootstrap and historical migrations, inserts synthetic tenant/student/application IDs, pending RM3,000 revenue, an RM1,000 fee and a verified RM400 payment, then applies all three new additive migrations.

Dry run makes no mappings or postings. Applying twice leaves **2 mappings, 1 journal and 1 preserved revenue row**. The original payment remains RM400; canonical cash and university-funds liability are each RM400; earned revenue remains zero. Stable IDs are checked. A PostgreSQL custom-format dump is restored into a second fresh database and counts are compared. A synthetic private-file backup is restored byte-for-byte. This is not a sanitized production clone and does not establish that every historical production exception is resolved.

Use `backfill-company-finance.js` per tenant, with bounded batches and saved cursors. Historical entries that lack cash/date/contract evidence remain explicit exceptions. Mapped source changes are flagged for review, not silently reposted. Review and sign off actual production counts, currencies, obligations, allocations and opening balances before enabling company posting.

## Limits and exact operator steps remaining

1. Inventory the real server/runtime/schema and preserve its environment, encryption key, private uploads and external IDs. Obtain and restore a sanitized production clone; the supplied old project is only a source reference.
2. Approve business recognition, commission, tax and opening-balance policies. Reconcile historical exceptions and legacy fee/payment links on that clone, then rerun backfill and compare balances.
3. Configure authorized Drive and Resend credentials, verified sender/domain, webhook and persistent shared storage. Run controlled diagnostics and an operator-selected test email; verify actual delivery separately from acceptance.
4. Review all queued/ambiguous notifications and consent before enabling outbound flags. Company/university documents currently support authenticated downloads; the new explicit email action is for student invoices. Authentication/onboarding email delivery is not implemented.
5. Prepare the reviewed release and build before the write pause. Follow `UPGRADE_RELEASE.md` for backup evidence, additive migrations, reconciliation, readiness checks and operator-controlled traffic switch. No production deployment or reload was executed here.

The runtime Resend key must permit the domain-readiness check; a separate attestation workflow for send-only keys is not implemented. Source lists remain tenant scoped; large production-volume/load testing has not been performed. Build chunk-size warnings remain. Fresh lockfile installs reported 2 moderate backend and 11 moderate frontend audit findings, plus a Multer 1.x deprecation warning. Dependency-security remediation was not bundled into this migration; review the exact advisories before production release. No statutory e-Invoice or accounting/tax compliance claim is made.
