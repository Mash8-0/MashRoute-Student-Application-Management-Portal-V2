# Hostinger release and rollback — reviewed commands, 11 November 2026

These are commands for the existing Node/PM2/Nginx release flow. **No Hostinger server was accessed.** Local rehearsal uses disposable PostgreSQL and temporary release/shared directories. The actual hostname, domain, API process, OS ownership and Nginx configuration must be established on an authorized staging server before production. Production deployment and real messages need a separate instruction.

## Source and migration order

Review branch: `review/portal-audit-2026-11-11`, based on `bef7207988e688d46a9c6dce0c18f96514bf1d2c`. Package only the reviewed commit; preserve the SHA-256 companion and `SOURCE_MANIFEST.json`.

Retain `docs/qa/review-2026-11-11/` and the final acceptance record alongside the reviewed source as separate handover evidence. The source ZIP intentionally excludes generated QA artifacts, so the reports' relative evidence links resolve in the repository rather than in the extracted release alone.

```sh
python3 scripts/package-release.py /approved/output/mashroute-review.zip
cd /approved/output
shasum -a 256 -c mashroute-review.zip.sha256
```

Existing databases use `prisma migrate deploy`. Do not alter applied migration history, reset a populated database, run `db push`, seed it or execute the empty-database bootstrap. The two new migrations follow the existing 24:

1. `20261111120000_finance_controls` — policy, grants, versioned approval requests, period locks and tenant/user references.
2. `20261111130000_commission_claim_installments` — compound claim/component uniqueness; preserves cancelled and prior installment lines.

Only a verified empty database uses `MASHROUTE_EMPTY_DATABASE_BOOTSTRAP=1 node scripts/bootstrap-empty-database.js`; the historical chain starts with ALTERs, so the documented baseline is required. Generate Prisma before starting the new process.

## Staging model and preserved data

The commands below use an explicit model layout. Substitute verified staging/production values before use; these paths are not a claim about the current Hostinger server:

- `/srv/mashroute/releases/RELEASE_ID`: immutable extracted source.
- `/srv/mashroute/current`: current release symlink.
- `/srv/mashroute/shared/backend.env`, `uploads/`, `backups/`: persistent private environment and business data outside releases.
- PM2 process `mashroute-api`; Nginx document root `/srv/mashroute/current/frontend/dist`; API upstream `127.0.0.1:3001`.

Preserve actual JWT secrets, encryption key, provider credentials, Drive IDs, refresh-token file, private uploads, issued PDFs and audit history. Never replace a deployed `.env` with a test/example file. Capture `node --version`, `npm --version`, `pm2 describe mashroute-api`, current symlink target, Nginx root/upstream, database migration history and storage permissions without printing secret values.

Using the existing operator database credentials (a protected `.pgpass` or environment, not an inline logged password):

```sh
pg_dump --format=custom --no-owner --file=/srv/mashroute/shared/backups/pre-review.dump "$PGDATABASE"
tar -cpf /srv/mashroute/shared/backups/pre-review-uploads.tar -C /srv/mashroute/shared uploads
shasum -a 256 /srv/mashroute/shared/backups/pre-review.dump /srv/mashroute/shared/backups/pre-review-uploads.tar
# Restore to a separate authorized staging database and private directory.
createdb mashroute_review_restore
pg_restore --exit-on-error --no-owner --dbname=mashroute_review_restore /srv/mashroute/shared/backups/pre-review.dump
```

Compare per-tenant and currency counts and balances using `node backend/scripts/audit-data-integrity.js` and `backend/scripts/audit-finance-readonly.sql`, retaining before/after outputs outside the public web root. Verify representative authenticated private downloads against checksums. Real historical checks are pending; [final local synthetic restore evidence](qa/review-2026-11-11/final-upgrade-restore.txt) includes preservation of all 26 migration names and checksums. PostgreSQL's documented dump/restore process is described in [SQL dump documentation](https://www.postgresql.org/docs/16/backup-dump.html).

The initial synthetic raw-schema restore lacked migration history and activation correctly stopped with `P3005`. The rehearsal was corrected to record its known executed migrations before backup. If a real populated database lacks `_prisma_migrations` history, stop and establish its exact schema/history; do not mark migrations applied just to bypass the error.

## Prepare and activate

Extract into a new release directory. The environment symlink is created by `prepare`; `UPLOADS_ROOT` must resolve to persistent private storage. Disable outbound messaging, notification workers and storage-sync workers during reconciliation. The exact runtime must match the rehearsed value; this local review used Node `v24.12.0`, not an assertion that Hostinger already does.

```sh
cd /srv/mashroute/releases/RELEASE_ID
export MASHROUTE_SHARED_DIR=/srv/mashroute/shared
export MASHROUTE_RELEASE_ID=RELEASE_ID
export MASHROUTE_TESTED_NODE=v24.12.0
bash deploy/deploy.sh prepare
```

`prepare` verifies source hashes, links the preserved shared environment, performs both lockfile installs, Prisma generation, backend unit tests and frontend lint/build. It does not migrate or reload. Run flagged integration and browser suites only against a disposable database, never the production target. Inspect the report and capture the actual Finance heading/role/data in both themes and viewports.

After backup/restore evidence exists, pause application writes and workers through the verified operating procedure, drain pending financial requests and save their operation IDs:

```sh
export MASHROUTE_WRITES_PAUSED=true
export MASHROUTE_BACKUP_EVIDENCE=/srv/mashroute/shared/backups/verified-restore-report.txt
bash deploy/deploy.sh activate
```

`activate` preflights retained settings and applies migrations, then stops before traffic switching. It intentionally leaves reconciliation and switching to the operator. The environment variable is an assertion that writes have already been paused; it does not itself block requests.

Run dry-run finance backfills only if historical reconciliation shows they are needed. Review exceptions before any `--apply`. The legacy file migration is also dry run by default:

```sh
cd backend
npm run backfill:finance -- --tenant-id TENANT_ID
node scripts/migrate-to-drive.js --tenant-id TENANT_ID --limit 100
# Separately authorized, reviewed bounded apply:
node scripts/migrate-to-drive.js --tenant-id TENANT_ID --operator-id ADMIN_ID --limit 100 --apply
```

File registration preserves business URLs and existing remote IDs. Ambiguous owners, remote identities, invalid files and missing bytes stop automatic migration for those records. Drive sync is a separate explicitly authorized operation; registering local metadata does not verify a live Drive connection.

Start the new API on a staging port first; require `/ready` to return JSON with database reachable and private storage readable/writable. Verify authentication, roles, invoices, claims, period locks, private documents and totals. Before resuming writes, explicitly review/configure each tenant's currency approval thresholds, action grants and closed accounting periods. Existing tenants start with no configured thresholds or locks; migration alone does not establish an approval policy. Review Nginx against the actual domain/TLS; its `/ready` location must proxy to Node. Then, in the authorized switching window:

```sh
cd /srv/mashroute
ln -s /srv/mashroute/releases/RELEASE_ID current.next
mv -Tf current.next current
cd /srv/mashroute/current
pm2 startOrReload deploy/ecosystem.config.js --update-env
nginx -t
systemctl reload nginx
curl --fail https://VERIFIED_HOSTNAME/ready
```

`mv -Tf` and `systemctl` above target the Linux Hostinger model, not this Mac. Verify PM2's actual cwd points to the new release after reload; do not assume a symlink alone changed a running process. Test through the public hostname before resuming writes. Real Resend/Drive/WhatsApp checks remain separately authorized; acceptance is not confirmed delivery.

## Rollback

Before new business writes, keep writes/workers paused, restore the previous symlink, run the previous reviewed PM2 configuration, validate Nginx and repeat readiness/private-file smoke checks. Do not delete the failed release or its logs.

After any new financial writes, **do not perform an app-only rollback**. The old app does not understand new approval/claim semantics. Keep writes paused; export every post-cutover journal/approval/operation/invoice/allocation/file/notification; reconcile the affected records; prefer a forward fix. If a matched database/file restore is approved, restore into a separate database and private directory first, verify counts/totals/checksums, then atomically select that matched application/database/storage set. Retain the post-cutover export and original database for recovery. Do not silently discard new records, overwrite the only backup or rewrite migration history.

The local rehearsal proves scripts, package installation, synthetic migrations and native restore. Actual Linux PM2/Nginx activation, real provider access and a restored production dataset remain **unverified**.
