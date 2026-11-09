# MashRoute V2 authoritative upgrade runbook

Prepared 3 November 2026. This is a reviewed local implementation, **not a production deployment**. The reference archive is not evidence of the current server. Actual VPS runtime, domain/DNS, production schema/data, secrets, business policies and real provider delivery remain unverified.

## 1. Establish the target and preserve recovery material

The operator must first record the actual server hostname, OS, Node/npm/PM2 versions, process working directory, Nginx upstream/current symlink, database host/name and current migration history. Do not include secret values in the report. Local testing used Node **v24.14.1** and PostgreSQL 16. Rehearse the exact production runtime; package engines require `^20.19.0 || >=22.12.0`. A compatible version string alone is not proof of a supported/verified production runtime.

Create a verified database backup and a checksum-verified backup of private uploads outside the release. Restore both to an isolated target and test representative authenticated downloads. Preserve DATABASE_URL, JWT secrets, Google external IDs, the refresh credential file and **PAYMENT_ACCOUNT_ENCRYPTION_KEY exactly**. Never replace the production environment with the development `.env`. Record counts and balances by tenant/currency, outstanding fee allocations, invoice numbers and provider backlog before changing anything.

Keep the source checkpoint recorded in `IMPLEMENTATION_BASELINE.json`. Package with `python3 scripts/package-release.py /approved/output/mashroute-v2-source.zip`, verify its SHA-256 companion, extract into a new versioned release directory, and verify `SOURCE_MANIFEST.json`. Dependencies, secrets, uploads and cached QA are intentionally absent. The old checkout remains available read-only.

## 2. Rehearse schema and financial reconciliation

Restore a sanitized production snapshot to staging. Review only the additive migrations `20261103120000_integration_storage_diagnostics` , `20261103130000_company_finance_subledger` and `20261103140000_invoice_line_discounts`, plus any earlier V2 migrations missing on the actual server. Never rewrite applied migrations, run `migrate reset`, use `db push`, or seed a populated database.

Historical migration history begins with alterations. `prisma/bootstrap/20260816-baseline.sql` and `npm run bootstrap:empty` are **only for a verified empty database**; do not execute them against the existing portal. Baseline an old populated installation only after comparing actual objects to the expected migration result. Do not blindly mark all migrations applied.

Dry-run `npm run backfill:finance -- --tenant-id TENANT_ID`. Review the exception list. Apply a bounded reviewed batch with `--apply --operator-id AUTHORIZED_ADMIN_ID`; `--after CURSOR --limit N` supports resume. For legacy recognition, provide `--reviewed-plan /secure/review.json`, an array of `{sourceType:"RevenueEntry",sourceId,recognitionDate,reason}` approved from historical evidence. Missing history becomes an exception, not an invented cash/recognition date. Run twice and compare mapping/journal counts and balances. Reconcile legacy Payment/Invoice links to fee sections/EMGS obligations; never count both.

Run existing education/profile/workspace backfills where applicable, also dry-run first. Reconcile every tenant, MYR and BDT separately. Compare receivables, unbilled/conditional balances, pass-through liabilities, deferred advances, cash, expenses and personal payables against approved openings. Have the business/accounting owner approve policies, contracts, tax treatment, attribution and opening balances before production posting. No statutory e-Invoice claim is made.

## 3. Prepare before the write pause

Use operator-managed persistent directories such as `/srv/mashroute/shared/uploads` and `/srv/mashroute/shared/backend.env`; paths are examples, not verified server facts. `UPLOADS_ROOT` must point outside replaceable releases. Set ownership for the API OS user and private permissions. Multi-host deployments require shared durable storage.

`deploy/deploy.sh prepare` requires explicit `MASHROUTE_SHARED_DIR`, `MASHROUTE_RELEASE_ID` matching the directory name and `MASHROUTE_TESTED_NODE` matching `node --version`. It verifies source hashes, links the preserved shared environment, installs lockfiles, generates Prisma, runs backend unit checks and frontend lint/build **before changing production schema**. Integration suites must be run separately on the disposable/rehearsal database, never by enabling test fixtures on production. Preserve `backend/assets/fonts` and licenses in the release.

Review `deploy/ecosystem.config.js` and Nginx paths against the actual server before reloading. Ensure logs and uploads survive release switches. The prepare step intentionally does not fetch Git, replace secrets, migrate or reload services.

## 4. Controlled activation

Pause writes and workers; drain in-flight financial mutations and save pending operation IDs. Keep notification worker and outbound flags disabled while reviewing the backlog. Set `MASHROUTE_WRITES_PAUSED=true` and `MASHROUTE_BACKUP_EVIDENCE` to the verified restore report. `deploy/deploy.sh activate` performs protected preflight (including presence of the preserved payment encryption key and JWT secrets) and `prisma migrate deploy` only after a prepared release exists. It stops before traffic switching so reconciliation can finish first.

Run the reviewed per-tenant backfills, compare counts/balances and sample source-to-journal links, then start the new API on a staging port. Check `/ready` (database and private-storage access), authentication, tenant boundaries, student documents, legacy storage adapters, invoices/folios, claims, partial settlements and reports. `/health` remains liveness; provider connectivity is a separate admin diagnostic.

After those checks pass, the operator may atomically switch the reviewed current symlink, reload PM2 with the updated environment and validate/reload Nginx using the actual configured paths. Do not execute a generic reload against an unknown process name or incompatible working directory. Repeat readiness and role/file/finance smoke checks through the public hostname before resuming writes.

## 5. Provider and notification cutover

Follow `INTEGRATIONS.md`. Preserve valid existing Drive refresh credentials; reconnect only when configuration is absent/revoked/invalid. Use the protected loopback CLI with state/PKCE, never the removed token-displaying route. Only change Google redirect/webhook URLs when actual deployed endpoints change. Verify root/shared-drive permissions and the authorized synthetic test folder.

For Resend, verify configured sender domains, webhook signature verification, sender/Reply-To branding, tenant channel mode, consent and document sharing. Review queued/SENDING/NEEDS_REVIEW events before enabling workers. Suppress or explicitly reconcile stale/ambiguous notifications rather than blindly retrying them. An operator-selected synthetic test address is the first controlled send. Acceptance remains separate from delivery. Development tests must never message real students.

## 6. Rollback / forward fix

Keep the old release, database backup, private files and key material until reconciliation is signed off. These migrations are additive but the old app does not understand the new journal and company invoices; do not restore it blindly after new financial writes. Prefer forward fixes while writes are paused. If rollback is unavoidable, export and reconcile every post-cutover journal, operation, invoice, allocation, file and notification before restoring a matched database/file snapshot. Never silently discard posted financial records or restore only the app against incompatible data.

## Evidence and remaining operator checks

`ACCEPTANCE_RESULTS.md` records newly executed local tests, browser checks, PDF review and the synthetic old-schema/backup rehearsal. The local rehearsal is not a production-clone validation. Production runtime/configuration, sanitized production migration, accounting/tax approval, provider credentials/DNS, actual email delivery, actual Drive access, shared-storage topology and operational cutover remain **pending** until the operator verifies them.
