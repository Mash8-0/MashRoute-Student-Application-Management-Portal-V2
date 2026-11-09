# Hostinger / VPS deployment

Use the authoritative [V2 upgrade runbook](docs/UPGRADE_RELEASE.md). Verify the actual server/runtime, backups, persistent uploads, reviewed release and migration history before activation. The old public `/drive-auth` setup has been removed; use the protected operator setup documented in [Integrations](docs/INTEGRATIONS.md).

Do not copy development environment values to production or deploy by an unqualified `git pull`.
