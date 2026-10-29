# Six-step student profile update — 29 October 2026

This specification supersedes the earlier seven-step student form. Existing upgrade work and unrelated `.claude/settings.local.json` changes are retained. No applicable AGENTS.md was found.

Plan:
1. Extend the existing Student, Qualification, EnglishAttempt and Document models with optional identity/relationship fields, structured linked addresses, result metadata and evidence associations. Preserve old columns and snapshots.
2. Add shared server validation, location lookup, record idempotency/archive and a distinct profile-completion gate. Reuse current tenant/case permissions and private storage.
3. Replace the form with exactly six steps, synchronized canonical contacts, country/region/city controls, repeatable record cards, conditional uploads and actionable final review.
4. Apply migrations/backfills only to disposable PostgreSQL. Test HTTP/persistence/permissions, desktop/mobile UI, lint/build and private document history.
5. Record migration instructions, dataset attribution, preview and verification evidence.

Assessment: current form uses seven steps; legacy profile addresses are unstructured; qualifications and English attempts are repeatable but lack the requested validation/idempotency/archive controls. Existing private file routes, role/ownership checks, document replacement history, optimistic student revisions and immutable submission snapshots will be reused.

In-app Browser discovery returned no connected browsers. Isolated local Playwright testing will use synthetic preview accounts; it will not access personal browser profiles or external services. Production migration/deployment and real outbound messages remain unauthorized.

Completed: all five implementation stages. The exact six-step flow, server validation/address resolution, academic/English records, conditional private uploads, review/completion, additive migrations and idempotent preservation backfill are implemented. Existing form data, submitted snapshots and document versions remain retained.

Validation: 114 backend tests with HTTP integrations; desktop/mobile Chromium flows; lint/build; populated pre-migration rehearsal with no schema drift and zero changes on repeat backfill. Browser testing found and resolved mobile sidebar sizing, stale load/focus responses and temporary-file cleanup of local uploads. Review reasons now persist in the existing private review ledger.

Delivery: [completion report, migration instructions, evidence and preview](STUDENT_PROFILE_RELEASE.md). Production changes were not run.
