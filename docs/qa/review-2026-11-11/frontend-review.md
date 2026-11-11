# Frontend repair evidence — 11 November 2026

This implementation uses the current local review branch. No production writes, messages or live provider checks were performed for these regressions. The browser regression suite below mounts the real frontend and intercepts API responses with synthetic fixtures. It verifies client behavior and contracts, not provider connectivity or database enforcement. Native PostgreSQL/HTTP finance enforcement and the existing browser suites are recorded separately by the main review.

## Confirmed findings and repairs

| Finding | Repair | Verification |
| --- | --- | --- |
| FinanceMovements, EntitlementsPanel and StudentCommunication called unmounted `GET /documents` and discarded errors | Shared `StudentEvidencePicker` calls `documentAPI.list(studentId)` → `/documents/student/:studentId`. Loading, empty, failed and retry states are separate; inactive versions cannot be selected. Selection changes discard old evidence; identity/student keys hide prior data. FinanceMovements evidence upload also sends the correct multipart Content-Type. | Each real component exercised in a Vite fixture, desktop/mobile: loading →503 →retry →empty →successful scoped evidence. |
| Competing `/settings` and `/restore` routes excluded SUPER_ADMIN | A single common route group declares Settings for all four roles and Restore for administrators. Unauthorized staff/agent routes stop at the guard before loading Restore. | Every role: direct Settings navigation, reload and sidebar click; administrator Restore sidebar+reload; staff/agent Restore denial. |
| Login401 attempted refresh and hid the original error | Public auth/registration calls never trigger refresh. Authenticated expired calls retain single-flight refresh; queued retries are marked before queuing; late401s reuse an already-refreshed token; account changes cannot receive an earlier refresh. | Invalid sign-in original message, zero refresh calls; three simultaneous authenticated401s share one refresh and retry once; failed refresh clears persisted auth and returns to sign-in. |
| Diagnostics initial failure stayed behind loading | `useScopedQuery` gives diagnostics independent error/loading/data states, explicit Retry diagnostics, and preserves successful checks during refresh. Tenant/account changes remount local editable/preview state. Email-preview failure also surfaces a message. | Initial503 is visible with no loading overlay; retry loads diagnostics. |
| Finance results raced across currency/date/application/tenant and old numbers received new labels | Shared scoped-query hook cancels superseded requests, sequence-checks completions, and exposes data only for its exact key. Report key includes all filters; workspace key includes identity. Same-selection refresh keeps figures. Changed selections show an em dash until their own result arrives. Identity remount also isolates pending operations/forms. | Slow BDT response cannot overwrite newer MYR; changed selection hides old number immediately; same-filter refresh preserves then replaces figure; tenant switch hides old company data. |
| Finance lacked current actionable claim/approval controls in its overview | Ready-to-claim queue uses server-calculated remaining earned/unbilled amounts, reason, university/application link and preselected claim action. Operating profit, revenue, expenses, cash and selected period/currency stay together. Cards open dimension-scoped journal lines; balance cards include earlier postings; forecast opens its remaining contract records. | Queue fixture checks amount/reason/application link/preselected component. Backend supplies journal lines, balance journals and forecast components. |
| New server controls needed usable client workflows | Exact rejected action can be submitted for second approval with a new idempotency key. Revision-preserving review/edit, amount/currency thresholds, explicit staff action grants, period lock/unlock, linked reversal and the pending approval queue use canonical finance actions. Overdue badges use the actual obligation due date; no invented review SLA. | Threshold409 submits exactly the intended expense action without repeating its direct POST; approval carries current revision; policy serializes each currency threshold and explicit null. Overdue obligation test executes in both browser sizes. |
| Staff finance visibility did not distinguish personal earnings from delegated company work | `/finance/ledger/permissions` exposes company tabs only with explicit READ; individual action buttons use the corresponding grant. Personal earnings remain available. READ grants do not imply write grants. Student/payment/invoice administration remains administrator-only. | Delegated READ-only staff can inspect company figures and return to personal earnings but cannot add contracts. |
| Source payment, entitlement and legacy revenue flows could be blocked by the second-approval policy without a usable review path | Shared `FinanceApprovalRequest` submits explicit source-aware requests for payment verification/reversal, entitlement changes, legacy movements, revenue recognition and revenue adjustment. It preserves the original reviewed payload, records pending status separately from source success, and reconciles uncertain responses with the same idempotency key. Legacy movement entry now includes the required active cash/bank account. Approval review displays nested proposed inputs and allocations. | Both payment source types preserve their source status while pending. Reviewed SECTION allocations, entitlement identity, cash account and revenue inputs reach the correct approval action. Lost-response reconciliation checks the committed operation without submitting twice. |
| Client claim selection incorrectly rejected later installments and cancelled draft replacements | The claim checklist now uses the server's `readyToClaim` result; changing currency or university discards selected component IDs. | An existing approved installment and cancelled claim do not hide an eligible remaining amount; currency changes clear selected components. |

## Changed files

- `frontend/src/hooks/useScopedQuery.js`: shared selection/identity isolation and cancellation.
- `frontend/src/components/common/StudentEvidencePicker.jsx`, `frontend/src/api/endpoints.js`, and the three workspace document consumers.
- `frontend/src/api/axios.js`: auth refresh boundary and single-flight handling.
- `frontend/src/App.jsx`: unambiguous common role routes (page lazy loading added separately by the main review).
- `frontend/src/components/settings/IntegrationSettings.jsx`: recoverable diagnostics and tenant isolation.
- `frontend/src/pages/shared/Finance.jsx`: explicit delegated company access plus personal earnings.
- `frontend/src/components/workspace/CompanyFinance.jsx`, `FinanceControls.jsx`: scoped reporting, ready queue, drilldowns, approvals, configuration and reversals. `CashFlowChart.jsx` is provided by the design pass and integrated here.
- `frontend/src/components/workspace/FinanceApprovalRequest.jsx`, `EntitlementsPanel.jsx`, `FinanceMovements.jsx`, `EmgsPaymentCard.jsx`, `ApplicationPaymentSections.jsx`, `PaymentRevenueBreakdownModal.jsx`, and `RevenueTransactionDrawer.jsx`: source-aware pending review workflows, reviewed payload preservation and uncertain-response reconciliation.
- `frontend/playwright.review.config.js`, `frontend/tests/review-regressions.spec.js`: behavioral regressions. The fixture HTML is intercepted only within tests and is not shipped as an application route.

## Observed validation

```sh
cd frontend
npm run lint
npx playwright test --config playwright.review.config.js
```

ESLint passed with zero warnings. Before the signup and private-logo follow-ups below, the standalone regression run completed **46 passed, 0 failed, 0 skipped** across desktop and mobile; see `frontend-regressions.txt` and `frontend-regressions.json`. An earlier run had two test-locator failures because a toast also has a screen-reader announcement; the exact-text locator was corrected and that run passed. Test-only fixture issues encountered during development were corrected before the recorded 46-case run. It includes every source-review and claim-selection regression; earlier focused runs are retained in `frontend-source-approvals.txt` (8 passed) and `frontend-source-verification.txt` (6 passed). The current review specification contains 50 cases; the main review's final combined suite contains 138 cases, including the separate real-API signup specification. Final combined results are recorded by the main review after restarting the updated backend.

A subsequent focused obligation-deadline check uses:

```sh
npx playwright test --config playwright.review.config.js --grep 'finance approvals' --reporter=list
```

See `frontend-approval-deadline.txt` for that additional result. The main review owns final build sizes, real API browser flows, screenshot review, migration checks and release preparation.

## Independent finance review follow-up

Static review identified reversal-only-period cash metrics that omitted receipt reversals, legacy/source actions stranded by second-approval policy, an advance allocation that could accept a component from a different application, and missing chronology checks for settlement/allocation/reversal dates. These findings were sent directly to the backend implementation owner, who reported the server fixes, pending-request deduplication and 40 passing focused backend tests before final integration validation. The source review bridges and UI workflows described above address the client side; the backend evidence remains authoritative for source-plus-ledger atomicity, chronology and accounting results. No additional central period-lock bypass was found in this inspection.

## Signup follow-up after Multer 2.5.0

The prior browser suites did not exercise public signup uploads. `tests/signup.spec.js` now adds two tests per viewport: all required password character classes are validated before review, and the real local API accepts both a synthetic PDF verification document and PNG logo and returns a pending tenant. The request is passed through unchanged; the test observes file metadata before transmission because Chromium omits file-backed multipart bodies from `postDataBuffer`. These are real local HTTP writes with synthetic `.example.invalid` identities, with outbound messaging disabled by the review environment.

The browser test also exposed premature submission: React reused the Next button as the submit button during the password-to-review transition, allowing the same click to submit. Distinct button keys and a review-step submission guard now preserve explicit final confirmation. The password schema and visible guidance match the server's exact uppercase/lowercase/number/special-character policy.

Focused signup validation completed **4 passed, 0 failed**, and ESLint passed. Evidence is in `signup-browser-tests.txt` and `signup-artifacts/`; the main audit configuration includes the new signup specification. This focused run used the already-running API process; the main review restarts that process and reruns the combined suite to verify newly installed Multer 2.5.0. Read-only storage review separately reported tenant-admin creation and logo temp cleanup gaps, post-transaction ownership binding, and filesystem-error cleanup gaps to the main review for backend remediation.

## Private-logo and upload-policy follow-up

Successful company uploads produce private asset URLs, but Settings and the sidebar's CompanyBrand previously placed those URLs directly in image elements. Both now use authenticated private-file retrieval and blob images. The shared hook isolates cached blobs by tenant, user, role and source; cancelled requests cannot create late leaked blobs, and cleanup revokes completed blobs. Settings also resets local drafts on account changes and ignores a prior tenant's upload completion. Public image paths and existing data/blob previews remain direct.

Settings, company signup and tenant creation now advertise and accept JPEG/PNG/WEBP consistently with server validation. Create-company password validation and guidance enforce the existing twelve-character server minimum; tenant editing does not require an unchanged initial password.

Focused regressions completed **4 passed, 0 failed** across desktop/mobile; see `logo-browser-tests.txt`. They verify the Authorization header on private-file requests, valid image bytes displayed via blob URLs, hiding the prior tenant's image during a delayed new request, public/data/blob compatibility, and rejecting blank/eleven-character admin passwords before submission. These two new cases per viewport bring `review-regressions.spec.js` to 50 cases for the main review's final combined run. ESLint and `git diff --check` passed. Independent re-execution of `backend/tests/multipart-upload.test.js` also passed all 12 cases; static inspection found no successful-file deletion or additional cleanup race in the wrapper/error mapping or the revised tenant ownership transaction.

## Scope limits

The fixture tests intentionally do not authorize or contact real email/Drive providers, or prove backend tenant isolation. Server-side authorization, threshold policy, material edits, concurrent posting and locks require the separate PostgreSQL/HTTP tests. Role routing tests use synthetic identities and intercepted API responses; they do not imply every backend endpoint is allowed for those roles. Staff invoice issuance remains outside delegated company-ledger grants. The application still contains legacy UI/flows outside the specific repairs above; the coverage inventory distinguishes verified paths from static inspection.

## Final combined verification

The restarted API with Multer 2.5.0 passed the combined **138/138 browser tests**, with zero failures, skips or flaky cases. This includes all 50 frontend regressions and four real signup cases. The final acceptance record owns the aggregate logs, package and runtime evidence.
