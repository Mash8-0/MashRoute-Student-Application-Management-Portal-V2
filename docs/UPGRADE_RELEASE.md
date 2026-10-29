# MashRoute platform upgrade — release and verification record

Prepared 29 October 2026 on `feature/emgs-payment-workflow`, starting from `871f4df`. These changes are in the working tree. No production database was connected, no deployment was run, and no real email or WhatsApp message was sent. The pre-existing `.claude/settings.local.json` changes were preserved.

## Implemented workflows

| Area | Result |
| --- | --- |
| Access | Central tenant and case ownership checks protect students, applications, documents, OCR, notes, exports, LOE and payments. Tenant admins cannot grant SUPER_ADMIN or administer foreign users. Assigned shared universities remain read-only to tenant administrators. |
| Files | Public `/uploads` access is disabled in Express and the supplied Nginx configuration. New Drive uploads do not grant `anyone` access. Authenticated downloads check the student/application relationship. Content signatures, size limits and safe local paths are enforced. Replacement documents retain earlier versions and bytes. |
| Student workspace | Overview, profile, repeatable education/English, applications, documents, payments, communication and activity; source agent, assigned staff and creator remain separate. Six-step draft/save/resume profile, required-document completion gate, duplicate-review warning, passport renewal history and optimistic revision checks. See [the revised profile release](STUDENT_PROFILE_RELEASE.md). |
| Admissions | Versioned university/campus/programme/intake requirements, profile/document/academic/English checks, conditional pathways, fee timing and admissions assessment. Internal review, corrections, approval, actual university submission and university decisions are separate actions. |
| Submission | Actual reference, channel, declaration, date and application-specific evidence are required. Immutable versions retain profile, education, checklist, review and document versions. Current and historical ZIP exports include actual private files. No university submission API is simulated. |
| Documents | Reusable student files and application evidence are distinct. Application acceptance/rejection records reviewer, time and reason. Rejection creates an owned correction task; replacement alone cannot complete it. |
| Work queues | Existing payment workflow tasks now cover students and cases, with owners, due dates, priority, evidence, history and revision checks. My Work, Due Soon, Overdue, Unassigned and Team views are scoped on the server. Status events create deterministic follow-up tasks. |
| Payments | Existing EMGS and payment-section transactions/allocations remain authoritative. Serializable verification, receipts, partial balances, cross-ledger proof/reference claims, reversals, audit and exceptions after actual submission. Legacy mark-paid shortcuts and destructive financial changes are blocked. |
| Invoices | Draft creation, line edits/tax, PDF issue, revisions, cancellation, private download and payment links. Draft revisions do not change the issued obligation. Posted allocations require separate adjustments. EMGS drafts publish through the same PDF service and follow their fee balance. |
| Finance | Separate per-currency collections, direct university payments, student balances, earned revenue, income receipts, university liabilities, entitlement payables, refunds, expenses and net earnings. Company receipts do not recognize earned revenue a second time; payouts do not expense an entitlement twice. |
| Earnings | Versioned fixed/percentage/manual rules, named calculation basis, bonuses, eligibility, approval, scheduling, evidenced payout, holds/rejection/reversal. Recipient attribution is retained. Agent/staff personal totals cover all rows regardless of the page, without exposing reassigned case details. |
| EMGS and arrival | Actual EMGS confirmation reference/evidence is distinct from invoice issue; official percentages retain evidence/source/actor audit. Post-eVAL stages remain separate. Application-pinned fee policy governs EMGS submission/arrival and tuition. Flight planning does not assert arrival. Registration requires confirmed arrival and university evidence. |
| Communication | Transactional outbox, portal delivery, durable external delivery claims, consent/opt-out and sharing checks at send time, bounded retry, WhatsApp signature verification/deduplication/monotonic statuses and separately consented email fallback. Provider acceptance is distinct from delivery. The approved offer email includes the authorized PDF and exact approved wording. |
| Workers | Server starts the central worker when enabled. PostgreSQL advisory locks coordinate event, intake and MDAC work; delivery rows are claimed before provider I/O. Legacy scheduler entry points delegate to it. Malformed outbox events have bounded retry and do not block healthy events. |

The React/Express/Prisma/PostgreSQL stack and existing UI components remain. Dependency updates removed currently reported audit vulnerabilities, including the required Vite, router and form resolver upgrades. Use Node **20.19+ within 20.x, or 22.12+** as declared in both packages; prefer an actively supported Node release.

## Local preview

While this workspace session is running:

- URL: **http://127.0.0.1:5177**
- Administrator: `admin@mashroute.example`
- Staff: `staff@mashroute.example`
- Registered agent: `agent@mashroute.example`
- All three use the synthetic password: `MashRoutePreview!2026`
- Student workspace: `/students/preview-student`
- Application: `/applications/preview-application-1`

All preview identities, bank instructions and records are synthetic. Outbound delivery and recurring workers are disabled. Do not use these credentials or fixtures in production.

Suggested walkthrough: open the student; edit and save a profile step; add education; open either independent application; select a requirements version; review required evidence; send for internal review; record a real test submission with fixture evidence; export a version. Administrators can inspect Finance, create an invoice, upload/verify proof, create an entitlement and record payout evidence. Staff and agents can inspect their scoped work and personal earnings.

The local API listens on port 3307; Vite proxies `/api` to it. Disposable PostgreSQL listens at `127.0.0.1:55439`. The backend and frontend are foreground development processes and stop when their sessions end.

Recreate the preview on a **new, isolated** PostgreSQL database named `mashroute_test` at that local port, using a test-only user/password:

```sh
cd backend
npm ci
npx prisma generate
# Set DATABASE_URL to the isolated database before every database command.
MASHROUTE_EMPTY_DATABASE_BOOTSTRAP=1 npm run bootstrap:empty
MASHROUTE_PREVIEW_FIXTURES=1 npm run preview:seed
# Configure local JWT/encryption keys, PORT=3307, USE_LOCAL_STORAGE=true,
# OUTBOUND_MESSAGING_ENABLED=false and NOTIFICATION_WORKER_ENABLED=false.
npm start
```

In a second terminal:

```sh
cd frontend
npm ci
VITE_API_URL=/api/v1 VITE_PROXY_TARGET=http://127.0.0.1:3307 VITE_SOCKET_URL=http://127.0.0.1:3307 npm run dev -- --host 127.0.0.1 --port 5177 --strictPort
```

The fixture and integration scripts deliberately reject production and non-disposable database URLs.

## Verification

- Backend default suite: **80 passed, 1 integration entry skipped**, zero failures. Existing source-structure tests remain; they are supplemented by database/HTTP behaviour tests.
- Explicit integration run: **19 tests passed** (18 scenarios plus the containing test), zero failures. Uses real disposable PostgreSQL, Express HTTP, multipart uploads, Socket.IO clients and signed webhook HTTP requests; provider calls use test doubles.
- Exercised: tenant escalation/foreign-user operations; unrelated and cross-tenant case, upload, OCR, notes and download access; private notes; independent application checklists; approval versus submission; immutable submitted profile and superseded-file export; stale saves; partial/full/reversed balances; concurrent verification; cross-ledger duplicate proof; separate currencies and direct-university collections; invoice edits/revisions/cancellation/EMGS publication; repeated education/task backfills; exact entitlement payouts and reversals; personal earnings pagination/privacy; historical attribution; consent/opt-out/settings changes; approved offer attachment; failed providers; invalid/duplicate/out-of-order webhook events; socket room isolation; worker lease contention; bounded malformed-event retry.
- Frontend lint includes undefined names, invalid/duplicate/unreachable code and Rules of Hooks. Production build passes. Existing large PDF/chart chunks still produce a build-size warning.
- Both npm audits report **0 vulnerabilities** at verification time.
- Empty database baseline plus all seven upgrade migrations applied successfully on disposable PostgreSQL. Prisma schema comparison reports no drift. Backfills were applied twice to synthetic legacy fields and unowned historical cases without duplication.
- Invoice visual QA: a 24-line synthetic invoice renders across three pages with wrapping, repeated table headers, totals and payment instructions. Reviewed images: [page 1](qa/invoice-page-1.png), [page 2](qa/invoice-page-2.png), [page 3](qa/invoice-page-3.png).
- The revised student-profile workflow is now verified in isolated desktop and mobile Chromium, including keyboard/modal checks. See [student-profile verification](STUDENT_PROFILE_RELEASE.md#verification-and-evidence). Those tests do not claim browser coverage of every other platform module.

Commands:

```sh
cd backend
npm test
# DATABASE_URL must target the explicitly isolated localhost mashroute_test database.
MASHROUTE_INTEGRATION=1 node --test tests/platform-integration.test.js
npm audit
cd ../frontend
npm run lint
npm run build
npm audit
```

The later student-profile update adds two migrations (`20261029070000_six_step_student_profile`, `20261029080000_document_review_history`), bringing the total to 19. Its latest combined backend run passes 114 tests with both integration suites enabled. See [the current completion report](STUDENT_PROFILE_RELEASE.md).

## Migration inventory

Original migration history starts with alterations to tables that it does not create. `prisma/bootstrap/20260816-baseline.sql` captures the pre-upgrade schema; it is outside the migration directory so it cannot accidentally run against a populated database.

| Migration | Contents |
| --- | --- |
| `20261029000000_workspace_admissions` | Profile/revision/passport history, repeatable qualifications/English, requirements, submission versions, document reviews/history, expanded tasks, outbox/consent/delivery, finance movements, decimal legacy agent commissions. |
| `20261029010000_proof_claims_invoice_allocations` | Cross-ledger proof/reference claims and invoice-to-payment-section linkage. |
| `20261029020000_delivery_retry_schedule` | Durable delivery retry schedule. |
| `20261029030000_entitlement_rules` | Versioned entitlement rules and lifecycle states. |
| `20261029040000_operations_finance_evidence` | Confirmed EMGS/registration records and company financial evidence. |
| `20261029050000_finance_movement_reversals` | Unique link from an adjustment reversal to its original company movement. |
| `20261029060000_legacy_money_precision` | Decimal legacy university rates, application commission compatibility fields and LOE tuition. |

Money conversions reject non-finite, out-of-range or materially over-precise legacy values before changing schema. Investigate such values rather than rounding them silently. Scholarship percentages remain percentages, not monetary amounts.

Backfills default to a read-only plan:

```sh
npm run backfill:education
npm run backfill:workspace
npm run reconcile:upgrade
# After reviewing the plan on the authorized deployment database:
npm run backfill:education -- --apply
npm run backfill:workspace -- --apply
npm run reconcile:upgrade
```

Education backfill copies SSC/HSC/diploma/bachelor/master and IELTS/PTE/MOI fields using unique legacy keys and preserves the original columns. Workspace backfill creates present-day review tasks with a due date three days after execution; it does not invent past deadlines or university submissions. Both use batches and can resume after interruption. If no active administrator/staff owner exists, the case is counted for owner review.

## Production release procedure — requires explicit authorization

1. **Prepare a reviewed release commit and maintenance window.** This working tree is not deployed. Review security policy changes and configure maintained university requirements and financial policy with the business owner. Stop writes and background workers for migration.
2. **Back up and rehearse restoration.** Capture a PostgreSQL custom-format backup, role/extension requirements, the private `backend/uploads` tree, Drive file/permission inventory, current deployment commit, and encryption/provider secrets in the secret manager. Keep `PAYMENT_ACCOUNT_ENCRYPTION_KEY`; losing it makes bank snapshots unreadable.

   ```sh
   pg_dump --format=custom --file=mashroute-before-upgrade.dump "$DATABASE_URL"
   # Verify by restoring to a separate empty database; never restore over production as a test.
   pg_restore --no-owner --dbname="$RESTORE_DATABASE_URL" mashroute-before-upgrade.dump
   ```

3. **Inspect existing migration history and schema.** Run `npx prisma migrate status`. On a clone, compare the live pre-upgrade schema with the schema at `871f4df` (`git show 871f4df:backend/prisma/schema.prisma > /tmp/mashroute-before-upgrade.prisma`, then `prisma migrate diff`). If the old migrations are already applied, retain their records. If history is absent but all pre-upgrade objects match, individually mark only those verified original migrations as applied using `prisma migrate resolve --applied <name>`. Do not blanket-baseline an unknown database. Resolve drift explicitly before proceeding.
4. **For a genuinely empty installation only**, `MASHROUTE_EMPTY_DATABASE_BOOTSTRAP=1 npm run bootstrap:empty` creates the baseline, records the original migrations, then deploys upgrades. It refuses any existing public tables. Never run it on production data.
5. **Apply the reviewed upgrade** with `npm ci`, `npx prisma generate`, and `npx prisma migrate deploy`. Use the exact release lockfiles. Never use `db push`, `migrate reset` or the development seed as an upgrade strategy.
6. **Run the backfill plans and reconciliation**, apply approved backfills, rerun them, and compare student/application/document counts and per-currency transaction totals with the pre-release snapshot. Inspect archived records too. Monetary history and original IDs must remain intact.
7. **Review historical ambiguities** below. Do not infer approval, payment evidence, old consent or earned commissions from a legacy label.
8. **Private file cutover:** validate authenticated downloads for administrator, staff and registered-agent sample cases first. Audit then remediate direct public Drive permissions per tenant. The supplied Nginx rule returns 401 for `/uploads`; remove any separate public bucket/alias/CDN origin bypass. Existing public Drive links stay public until their underlying permissions are actually removed.
9. **Start the reviewed application** with external delivery disabled. Test the principal journeys and inspect retained financial totals. Use the supplied single-instance PM2 configuration initially. Review Nginx with `nginx -t`; enable TLS and accurate allowed origins.
10. **Enable workers** with `NOTIFICATION_WORKER_ENABLED=true` after migration. Portal processing and reminders start immediately. Enable `OUTBOUND_MESSAGING_ENABLED=true` only after provider, consent, tenant channel and template validation and explicit authorization to contact users. Pending external work can become eligible when this flag is enabled; inspect it first.

`deploy/deploy.sh` now stops on a failed fast-forward pull and runs reviewed migrations instead of `db push`. It is a deployment mechanism, not a substitute for the backup/baseline/reconciliation steps above.

### Recovery

Each upgrade migration uses a transaction. If it fails, stop the rollout, inspect `_prisma_migrations` and the actual schema, fix the underlying inconsistency on the rehearsal copy, and choose a reviewed forward fix. Mark a failed migration rolled back only after confirming its transaction left no partial objects. Do not alter already deployed migration contents/checksums.

After a successful migration, prefer a forward application fix. Do not deploy the old application against the new schema without a compatibility review. If full rollback is required, keep writes/outbound delivery disabled, restore the verified database backup and matching private file snapshot to a new database, validate counts and financial totals, then switch connection/deployment together. Preserve a copy of all post-upgrade writes for reconciliation before reopening writes. Never silently discard posted financial changes. Permission remediation is security-sensitive; do not restore public sharing as an automatic rollback step.

## Private Drive remediation

```sh
cd backend
node scripts/audit-drive-permissions.js TENANT_ID
# After authenticated access and the count report have been reviewed:
node scripts/audit-drive-permissions.js --apply TENANT_ID
```

The tool scans documents, application workflow files, payment proofs, invoice PDFs, LOEs, agent invoices and company evidence; deduplicates file IDs; lists sharing; verifies authenticated byte access before removing a direct `anyone` permission; and reports counts without document identifiers or contents. Inherited public permissions, unrecognized historical storage and inaccessible files require operator review at their parent/storage owner. The script does not recreate public permissions, delete documents or move files. No live Drive audit/remediation was performed during this task.

## Configuration

| Setting | Purpose |
| --- | --- |
| `DATABASE_URL` | Authorized PostgreSQL database with migrations applied. All replicas must share it for worker locks. |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | Unique strong production signing keys; Socket.IO uses the same authenticated user identity. |
| `PAYMENT_ACCOUNT_ENCRYPTION_KEY` | Stable secret for account-number encryption/decryption. Back it up securely; coordinate rotation. |
| `PUBLIC_API_URL`, `PUBLIC_APP_URL`, `FRONTEND_URL`, `ALLOWED_ORIGINS` | Exact HTTPS deployment origins. Historical local absolute file URLs must match the configured API origin. |
| `USE_LOCAL_STORAGE` | `true` for local development; private persistent uploads must be backed up and shared if using multiple hosts. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `GOOGLE_DRIVE_FOLDER_ID` | Authenticated Drive storage. Provision OAuth through an operator-controlled flow with the configured Google project/scopes and a private folder. The old unauthenticated `/drive-auth` helper is disabled. |
| `NOTIFICATION_WORKER_ENABLED` | Enable the outbox, intake and MDAC workers after migration; `false` in preview/tests. |
| `OUTBOUND_MESSAGING_ENABLED` | Global external-send gate, default disabled. Applies to email and WhatsApp, including manual offer resend. |
| `RESEND_API_KEY`, `MAIL_FROM`, `STUDENT_MAIL_ADDRESS` | Authorized Resend account and verified sender domain/address. Existing manual template paths use `STUDENT_MAIL_ADDRESS`. |
| `WHATSAPP_API_VERSION`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN` | Meta Cloud API version supported by the configured account, business phone and system-user token. Verify the configured version before rollout. |
| `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | HMAC validation and subscription challenge verification. Subscribe the HTTPS `/api/webhooks/whatsapp` endpoint for the configured phone. |
| `WHATSAPP_APPLICATION_UPDATE_TEMPLATE`, `WHATSAPP_LANG`, `WHATSAPP_DEFAULT_COUNTRY_CODE` | Approved application-update template, language and explicit number normalization. The template expects the application reference parameter. |
| `OFFER_LETTER_EMAIL_MAX_BYTES` | Default 10 MB attachment cap; an invalid/missing/oversize PDF prevents offer sending. |
| `VITE_API_URL`, `VITE_SOCKET_URL`, `VITE_PROXY_TARGET` | Browser API/socket URL and development proxy target. No server credentials belong in Vite variables. |

Tenant Communications settings choose portal-only/email/WhatsApp/fallback. User preference records their own authenticated consent. Student consent requires a dated source and document evidence; opt-out takes effect before sending. Maintained application requirements may override EMGS payment timing and tuition-before-arrival policy. Existing explicit EMGS `NOT_REQUIRED` decisions remain valid. Offer attachment sharing with an agent requires both `tenant.settings.notifications.offerLetterIssued.agent=true` and `shareDocumentWithAgent=true`; default is disabled. Student/staff are enabled unless explicitly disabled; tenant-admin offer recipients require `tenantAdmin=true`. Changes to this policy require an authorized configuration review.

Official provider references consulted: [Drive authenticated downloads](https://developers.google.com/workspace/drive/api/guides/manage-downloads), [Drive files.get](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/get), [Meta webhook verification/signatures](https://whatsapp.github.io/WhatsApp-Nodejs-SDK/api-reference/webhooks/start/), [Resend idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys). External delivery was tested with doubles, not production accounts.

## Explicit limitations and historical review

- University integrations and student self-service remain future extensions as requested. Actual submissions are exported and recorded with evidence. Programme changes follow the correction/review/submission revision flow; withdrawals/deferrals require reasons.
- Browser interaction, real Drive access/permission changes, Resend domain acceptance, Meta template approval, production webhook subscription and live provider callbacks require configured external accounts or the connected Browser. No claims of successful live delivery are made. Email provider acceptance remains `ACCEPTED`; no email delivered/read webhook is implemented.
- A WhatsApp send with an ambiguous result, or a worker crash after the send claim, is not blindly resent. `NEEDS_REVIEW`/stale `SENDING` records need operator/provider reconciliation. Email retries keep their idempotency key and stay within its provider retention window. Do not reset ambiguous claims in bulk.
- Inbound WhatsApp conversation routing is not implemented; messages are not attached by phone-number matching.
- Legacy admissions labels do not create submission versions automatically. Legacy EMGS 72/74/76 values are retained and flagged; the UI does not present them as official percentages. Review evidence and record the proper official percentage and separate internal stage instead of guessing a mapping.
- Historical paid flags without authoritative transactions, missing payment proof hashes/references, mismatched fee/invoice links, source ownership gaps, unidentified storage origins and over-precise money need reconciliation. New duplicate-proof claims do not retroactively invent hashes for missing files.
- Historical invoices without canonical linkage cannot be silently revised into the new ledger. Issued/posted amounts require reviewed adjustment records. Finance identifies legacy paid records separately from verified collections.
- No automatic student merge is offered. Duplicate contacts/names prompt review; passport renewal keeps the student ID and history.
- No FX conversion is implemented. Totals stay separate by currency. Reports provide the defined management-finance policy; they are not a general ledger or statutory accounting/tax filing system.
- The supplied deployment uses one API instance. Database locks/claims were tested for competing workers; a shared Socket.IO adapter and shared private file storage must be configured before a multi-host rollout. Persisted notifications remain available through authenticated HTTP.
- Large chart/PDF frontend bundles and high-volume finance aggregation were not load-tested. Browser acceptance and production-scale performance checks remain release gates.
