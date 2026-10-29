# MashRoute platform upgrade — 29 October 2026

Starting point: `871f4df`, branch `feature/emgs-payment-workflow` (one local commit ahead). Preserve unrelated `.claude/settings.local.json`. No AGENTS.md found in workspace or parent paths. Named improvement/flowchart/audit files were absent; `AUDIT_REPORT.md` exists but claims fixes missing in this branch and is not authoritative.

## Implementation sequence

1. Verify and repair object access, user administration, sockets, private notes and file access.
2. Secure legacy financial routes; serialize ledger changes; establish a reproducible migration baseline and recovery instructions.
3. Extend the student workspace and resumable guided profile with concurrency protection.
4. Add repeatable qualifications/English records, versioned requirements and readiness.
5. Add explicit admissions review, immutable submission versions and application-specific document review.
6. Extend existing operational tasks and expose authorized work queues.
7. Harden EMGS/arrival notifications, consent, webhook verification and worker ownership.
8. Reconcile company finance and personal earnings without duplicating the existing ledger.
9. Run behavioural tests, migration rehearsal, frontend build/lint and local journey checks; document release configuration and limitations.

## Assessment

Reusable: React/Vite/Tailwind components; Express/Prisma/PostgreSQL; source-agent/staff relations; intake catalogue; EMGS and student payment transaction/allocation/receipt models; revenue ledger; offer-letter renderer/access tokens; MDAC eligibility. Education remains fixed columns. No generalized requirements/submission snapshot/workspace exists. Legacy financial and document paths bypass newer invariants. Migration history starts with ALTER statements and needs an empty-database baseline.

Confirmed defects: tenant user update/reset/delete by unscoped ID; client-selected unauthenticated socket rooms; document status route allows verification bypass; destructive document replacement; public static uploads and Drive anyone links; assignment treated as university ownership; search OR overwrites staff ownership scope; application notes embedded without privacy filter; multiple payment summaries only tenant-scoped.

## Safety and continuation

No production database operations, deployment or outbound messages are authorized. Use disposable databases and test doubles. Keep existing IDs, legacy fields and records; do not infer historical consent, submission evidence or entitlements. Append verification results and remaining work here as implementation proceeds.

## Implemented and verified

All nine implementation slices above now have repository changes. Access control and private storage were repaired first; the existing financial ledgers and task model were extended instead of replaced. Student profiles, education, application requirements/review/submission versions, case work, finance/earnings, operations and consent-aware communication have connected API/UI implementations. See `UPGRADE_RELEASE.md` for the detailed scope and operational limits.

Seven transactional upgrade migrations and an explicitly guarded empty-database baseline were applied on disposable PostgreSQL. Final Prisma comparison reports no schema drift. Monetary preflight guards reject silent rounding. Education and case-follow-up backfills were exercised twice against synthetic legacy data; original fields/IDs remain and no duplicate records are created.

Validation: default backend suite 80 passed / 1 integration entry skipped; explicit PostgreSQL/HTTP/socket/webhook integration suite 19 passed; frontend lint and production build passed; both dependency audits show zero vulnerabilities; 129 backend/script/test JavaScript files passed syntax checks; git whitespace check passed. Large existing chart/PDF bundle warnings remain. The invoice was rendered and visually inspected across three pages under `docs/qa`.

A test caught HTTP Decimal values being flattened by the private-note response filter; the filter now preserves Prisma Decimal instances. Behavioural checks also cover consent changes after queuing, malformed event retry bounds, cross-ledger proof conflicts and invoice publication before an EMGS workflow change.

## Continuation / release handoff

Working preview: `http://127.0.0.1:5177`; synthetic login details and restart instructions are in `UPGRADE_RELEASE.md`. All three roles passed actual login and authorized HTTP journey checks through Vite. Browser automation was unavailable (`agent.browsers.list()` returned no connected browsers), so interactive/mobile/browser E2E remains a release acceptance item rather than a claimed pass.

No production data migration, deployment, live storage permission change or real outbound message was performed. Provider credentials, approved Meta template, consent/sharing settings, historical reconciliation, a reviewed backup/restore rehearsal and browser acceptance are the next operator steps. External sending is disabled in the preview. No production action is authorized by this progress record.

The backend preview runs on 3307, Vite on 5177 and isolated PostgreSQL on 55439. They are local session processes. Temporary validation tooling is outside the repository. Unrelated `.claude/settings.local.json` work remains untouched. No commit was created.
