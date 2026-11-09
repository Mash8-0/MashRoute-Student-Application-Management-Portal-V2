# Cleanup evidence — 3 November 2026

The old `/Users/macminim2/MashRoute` directory remains read-only. No private uploads, secrets, migrations, database records or audit history were deleted. The pre-change source checkpoint is recorded in `docs/IMPLEMENTATION_BASELINE.json`.

| Candidate | Evidence | Action and compatibility |
| --- | --- | --- |
| `node_modules`, uploads, logs, cached tests, duplicate worktrees | Runtime/install/generated material, absent from explicit package allowlist | Excluded from release ZIP; retained locally. Install exact lockfiles and attach persistent uploads at deployment. |
| Old Payments/Commission imports in App.jsx | Routes redirect to `/finance`; imports had no render consumer | Removed unused imports. Retained historical page/component files for compatibility review; no unsafe recursive deletion. |
| `routes/driveAuth.routes.js` | Not mounted; displayed refresh token without authenticated state | Removed. Protected operator CLI now uses state, PKCE, exact loopback redirect, secure token file. |
| Cloudinary config/package | `rg` found no active import | Removed unused config and npm dependency; lockfile updated. Authorized historical Cloudinary URL read adapter retained in `security/privateFiles.js`. No remote data changed. |
| SMTP and future LLM environment placeholders | Active notification provider is Resend; extraction remains local OCR | Removed unsupported placeholders, kept actual environment files untouched. |
| `recordRevenue` unreachable update | Early existing-record return made branch unreachable | Removed branch; conflicting content now rejected; explicit audited adjustments post deltas. Legacy grossRevenue remains a compatibility margin field; canonical reports separate income/costs. |
| `invoice-requests` route module | No mounted route/import/consumer in current source | Removed unused route file. Retained schema/model/migration history. |
| Deployment guides | Old guides referenced unmounted OAuth endpoints and migration-before-build | Consolidated upgrade instructions into `docs/UPGRADE_RELEASE.md`; old guides now link there. |
| Historical QA images | Useful local evidence, not runtime assets | Retained under docs/qa; excluded from clean packaging. |
| Finance API compatibility | Still-mounted routes and existing invoice/fee links remain active | Retained adapters; no financial records removed. Unresolvable history is surfaced as reconciliation exceptions. |

Run `python3 scripts/package-release.py /absolute/path/mashroute-v2-source.zip`. The archive contains `SOURCE_MANIFEST.json`, SHA-256 hashes, lockfiles, source and immutable migrations. It excludes `.env` files except configuration examples. Verify the companion ZIP checksum, then `python3 scripts/verify-release.py` inside the extracted release. Local development copies are not a release artifact.
