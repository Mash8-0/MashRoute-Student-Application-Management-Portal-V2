# Finance implementation and evidence — 11 November 2026

This review uses the existing `FinanceJournal` / `FinanceJournalLine` ledger. It does not create a second reporting ledger, change historical migrations, send real communications, access live providers, or claim accounting/tax approval. All database evidence below is from synthetic tenants on native PostgreSQL 16.11 at `127.0.0.1:55439/mashroute_test`.

## Changes and confirmed findings

| Finding | Implemented behavior | Source / regression |
| --- | --- | --- |
| Every journal previously self-approved; no amount policy or closed periods | Tenant policy with separate MYR/BDT thresholds, distinct reviewer, versioned requests, immutable execution result and audit history; canonical `post` enforces thresholds and period locks, including legacy adapters | `backend/src/modules/finance/ledger/controls.js`, `core.js`; HTTP approval/lock integration cases |
| No explicit finance delegation | Separate READ, RECORD, APPROVE, PAY and REVERSE grants for active tenant staff; CONFIGURE remains administrator-only. Grants are rechecked inside the financial transaction and on approval execution. Agents retain their personal-earnings scope | `controls.js`, `ledger.routes.js`, `finance.routes.js`; role/cross-tenant/private-evidence tests |
| An approval referencing a mutable expense could review stale amounts | Pending requests snapshot referenced records. Material edits bump revision; a changed referenced record or stale revision cannot execute. A posted action is corrected with a linked reversal, not an edit | `controls.js`; altered expense amount and stale-review tests |
| A global unique component ID prevented reclaiming cancelled drafts and claiming later earned installments | New compound `(claimId, componentId)` uniqueness preserves cancelled and submitted history. Only one active draft may reserve a component; credits and settlements use the individual claim’s journal balance | Migration `20261111130000_commission_claim_installments`, `commands.js`; concurrent drafts, cancelled draft, two installments, credit and settlement tests |
| Repeated allocation lines failed at database uniqueness instead of validation | Reject duplicate claim lines with HTTP 400 before posting | `commands.js`; duplicate allocation test |
| Missing record IDs could make Prisma select the first tenant record | Require nonempty scalar IDs for all canonical owned-record lookups; reject inherited object property names as finance commands | `core.js`, `commands.js`; malformed payment ID/action HTTP regression |
| Advances could be recorded after all commission was earned | An advance cannot exceed unearned contracted commission, including existing advances, or target a cancelled component | `commands.js`; over-advance regression |
| Concurrent source payment verification could return an unretried PostgreSQL serialization error | Acquire tenant financial lock before source rows; bounded retries for P2034; duplicate verifies return the existing single receipt/allocation. EMGS reversal checks an existing reversal before filtering verified status | `ledger/transaction.js`, student/EMGS payment services; concurrent proof verification test |
| Third-party reversal generated a false missing-journal exception | Reverse the student obligation while retaining THIRD_PARTY mapping and zero agency journal/cash | `ledger/adapters.js`; direct-university correction test |
| An intake filter overwrote an application filter | Intersect both filters instead of substituting one | `ledger/reports.js`; mismatching intake/application test |
| Report drilldowns lacked source lines and prior-period balances | Return selected-period journals with lines, all-period balance journals through the selected end, forecast components, and journal-net cash-flow days in Kuala Lumpur time | `ledger/reports.js`; line reconciliation, prior-period opening, CSV and transfer-neutrality tests |
| Readiness required client inference | Return a server-computed ready-to-claim queue with university/application/currency, actual unbilled amount, contract claim condition and next action; cancelled drafts no longer hide eligible funds | `ledger/reports.js`; readiness and cancelled-draft regression |
| Impossible dates silently rolled into another accounting period | Reject impossible calendar days; report date-only bounds include the complete Kuala Lumpur day | `core.js`; `tests/finance-period.test.js` |
| University receipt reversals remained in the commission-cash summary | Follow linked reversal cash lines, including periods containing only the reversal; CSV uses the corrected same figures | `reports.js`; all-time and reversal-only cash/CSV regression |
| Thresholds could strand existing source workflows without a second-review path | Source-aware actions execute student/EMGS verification and reversal, agent/staff entitlement changes, legacy movements and revenue recording/adjustment inside the reviewed transaction | `commands.js`, source payment/finance/revenue services; source-by-source HTTP integration cases |
| An advance could silently replace the selected application with the component’s application | Reject application/component mismatches before recording a receipt | `commands.js`; same-university different-application regression |
| Backdated settlements could precede the source obligation or reuse funds settled later | Expense payments follow incurred date; allocations follow receipt/claim dates; reversals follow original posting; credits follow existing component activity; remittances/refunds/retention check both current and as-of available balances | `commands.js`, `core.js`, `adapters.js`; chronological settlement and later-settled deposit regression |

## Policy semantics and limits

- Thresholds are inclusive (`posted debit total >= threshold`), configured separately per currency. `null` means disabled; `0` requires two people for every positive posting. Existing tenants start with no threshold and no closed periods; no arbitrary business threshold is imposed.
- Creating a draft expense/claim does not post revenue, cash or expense. The recognition/submission/payment action is checked when it posts. A second reviewer executes the original action in the same transaction, with the original requester and actual approver stored separately on the journal.
- Every canonical journal observes closed periods. Existing student-proof verification supplies the second-person review when submitter and authorized verifier differ; self-submitted proofs above threshold require another authorized verifier. Third-party tuition verification has no agency journal and therefore no agency posting threshold.
- Legacy discretionary posting adapters cannot bypass a threshold. Existing source screens can submit `VERIFY_STUDENT_PAYMENT`, `REVERSE_STUDENT_PAYMENT`, `CHANGE_ENTITLEMENT`, `POST_LEGACY_MOVEMENT`, `RECORD_LEGACY_REVENUE` or `ADJUST_LEGACY_REVENUE` for second review. Execution reuses the original service validation and commits source, journal and audit changes together. Identical pending requests with unchanged source snapshots reuse the same review. Source-action requesters remain administrators; this does not widen student/invoice permissions.
- Delegated company-finance access requires READ plus each granted mutation capability. Student/application document scope is not widened, invoice issuing remains administrator-only, and ordinary staff/agents gain no implicit company-finance access.
- Requested payloads and referenced finance records are stored for review; business validation and current balances are rechecked at execution. A request can consequently be rejected at execution if balances/permissions/periods changed.
- Calendar-date settlement inputs are compared against the full Kuala Lumpur accounting day, so a same-day bank proof with a timestamp remains usable. Explicit timestamp inputs retain exact ordering. This preserves date-based forms while preventing settlement in an earlier accounting day.
- Report cash by application includes journal lines actually attributed to that application. A university receipt recorded without an application remains university-level cash; the UI must not infer an application-level bank balance from the subsequent non-cash allocation.
- Readiness uses the existing explicit evidence-backed eligibility decision. This change does not invent a university contract’s earning milestone or automatically approve eligibility from an admissions status.

## Executed finance checks

```sh
# backend; disposable native database, messaging disabled
DATABASE_URL=postgresql://mashroute@127.0.0.1:55439/mashroute_test \
  MASHROUTE_INTEGRATION=1 OUTBOUND_MESSAGING_ENABLED=false \
  NOTIFICATION_WORKER_ENABLED=false USE_LOCAL_STORAGE=true \
  UPLOADS_ROOT=/tmp/mashroute-native-pg/uploads \
  node --test --test-concurrency=1 tests/finance-controls.integration.test.js tests/company-finance.integration.test.js tests/revenue-earnings.test.js
# 40 passed, 0 failed, 0 skipped (includes the enclosing test)

node --test tests/finance-period.test.js
# 2 passed, 0 failed, 0 skipped

DATABASE_URL=postgresql://mashroute@127.0.0.1:55439/mashroute_test npx prisma validate
DATABASE_URL=postgresql://mashroute@127.0.0.1:55439/mashroute_test npx prisma migrate deploy
DATABASE_URL=postgresql://mashroute@127.0.0.1:55439/mashroute_test npx prisma generate
# Valid schema; 26 migrations applied; Prisma Client 5.22.0 generated
```

Logs: `finance-controls-tests.txt`, `finance-period-tests.txt`. Expected denied HTTP requests produce redacted “Request failed” log lines; their 400/403/404/409 responses are asserted. An earlier simultaneous two-suite run exposed a P2034 source verification conflict; the source transaction retry/lock fix was added before the passing final run. No invoice/font code was changed to hide a failure: the complete checkout includes the bundled Latin and Bengali fonts, and the retained invoice integration passes.

The isolated zero-opening MYR case proves: RM1,000 received before earning produces **zero revenue and RM1,000 deferred commission**. Earning RM3,000 releases that advance and leaves RM2,000 to claim. Collecting it, recognizing RM500 operating expense and paying RM200 produces **RM3,000 revenue, RM500 expense, RM2,500 operating profit, RM2,800 cash, RM300 supplier payable and zero remaining commission**. API summary, CSV, journal lines, forecast and cash-flow data agree. Concurrent extra settlements cannot overpay the remaining liability. The separate RM10,000 direct university tuition case clears the verified obligation with **zero agency cash and income**; a correction reopens the obligation without an agency journal.

## Migration and historical-data handoff

Apply existing migrations in their original order, then `20261111120000_finance_controls`, then `20261111130000_commission_claim_installments`, and regenerate Prisma before starting the new API. The first migration adds four tenant-scoped control tables and tenant/user foreign keys. The second adds the new safe compound index before dropping the old global component index. Neither rewrites a historical financial record or drops a business table.

`backend/scripts/audit-finance-readonly.sql` provides read-only journal/currency totals, unbalanced/tenant-mismatched journal checks, orphan dimensions, active-draft candidates, receipt allocation mismatches and source-mapping exception counts. Run and retain its output before and after an authorized staging upgrade. Historical/production data was unavailable to this agent, so those counts are **unverified**, not zero. Do not merge duplicate candidates automatically: determine the signed source, preserve its audit/reversal chain, repair links only from an approved plan and retain the restored backup.

The exact release/restore rehearsal and global test/browser evidence are recorded by the root review report. A production-clone migration, existing tenant policy choices, actual provider access and a live Hostinger activation remain separate operator checks.
