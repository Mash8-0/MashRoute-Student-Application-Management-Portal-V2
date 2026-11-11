# Portal design and browser evidence — 11 November 2026

These checks use the disposable native PostgreSQL preview, loopback API and Vite. Outbound messaging stays disabled. Screenshots and financial records are synthetic; they do not describe production.

## Implemented design

| Area | Change | Main files |
| --- | --- | --- |
| Shared theme | Preserved Inter, primary indigo, spacing/radii. One exact 135-degree cyan → blue at 55% → violet gradient variable; semantic success/warning/destructive surfaces in light and dark modes. | `frontend/src/index.css`, `frontend/tailwind.config.js` |
| Portal shell | Shared heading accent, wrapping action groups, visible current role, labelled collapsed navigation, keyboard skip link and print rules that remove the shell and release scroll constraints. Removed the header's nonfunctional search input; working student search remains in Students. | `PageHeader.jsx`, `Sidebar.jsx`, `Navbar.jsx`, `AppLayout.jsx` |
| Dashboards | Solid KPI surfaces and immediate values, tenant admin next actions and platform administrator actions; persistent retryable errors. | `KPICard.jsx`, `DashboardWidgets.jsx`, tenant `Dashboard.jsx`, `SuperDashboard.jsx` |
| Analytics | Replaced the absent `overview.totalRevenue` field with the actual paid-invoice count and a link to canonical Finance. Dashboard and Analytics statuses now share semantic colors independent of array order. | `Analytics.jsx`, `frontend/src/lib/chartTheme.js` |
| Student/application | Profile and application colors now alias the central theme instead of maintaining different indigos, surfaces and greens. Application and Finance section navigation have a short sliding primary indicator that respects reduced motion. | `student-profile.css`, `applications.css`, `SlidingTabIndicator.jsx`, `ApplicationDetail.jsx`, `Finance.jsx` |
| Cash reporting | Solid primary cash-in and dashed slate cash-out with exact totals, exact daily table and precise tooltips. Only graph positions use JavaScript numeric conversion; displayed totals sum decimal minor units with BigInt. Source is the backend's selected-period canonical journal cash flow, netted per journal so internal transfers cancel. | `CashFlowChart.jsx`, backend `ledger/reports.js`, `CompanyFinance.jsx` |
| Payment dialogs | Tuition/EMGS setup, amendments, university-fee setup, payment-allocation review and proof preview use the shared accessible dialog, with focus trapping, Escape, focus return and a close button that remains visible while scrolling. | `PaymentDialog.jsx`, payment component files, `ui/dialog.jsx` |
| Payment account selection | Loading, empty and retry states are separate. Currency, destination, actor and tenant changes discard earlier responses; forms cannot submit a stale selected account. | `usePaymentAccounts.js`, `PaymentAccountState.jsx` |
| Private proof | EMGS proof preview now obtains the private file through the authenticated `/files` adapter, instead of embedding an unauthenticated local or Drive URL. | `EmgsPaymentCard.jsx`, existing `PrivateFile.jsx` |

Tenant branding in issued documents/messages was not replaced by portal branding. No visual asset or business record was deleted.

## Executed browser checks

From `frontend`:

```sh
npx playwright test --config playwright.design.config.js
npx playwright test --config playwright.finance.config.js
npx playwright test --config playwright.applications.config.js --grep 'application sections preserve'
```

The design suite covers both desktop and mobile: **16 cases**. It checks retry after a failed Analytics response, equal dashboard/Analytics status colors, immediate KPI visibility, print layout, payment-dialog keyboard containment/Escape/focus return, account retries and stale currency responses, authenticated private proof requests, and real tenant-admin/staff/agent/super-admin views. Public/login and light/dark screenshots are included. The full run is recorded in `design-browser.txt` (16 passed, 0 failed). `design-results.json` and `native-controls-results.json` contain the later two-case native-control visual recheck (2 passed).

The finance suite covers both desktop and mobile: **6 cases**. It asserts actual screen headings, current role and loaded data before capture. It compares summary amounts to the actual report response, opens the revenue posting drill-down, and compares the actual CSV export to the same report values. Existing lost-response/idempotency reconciliation and reduced-motion checks remain. The full run is recorded in `finance-browser.txt` (6 passed, 0 failed). `finance-visual-recheck.txt` and `finance-visual-results.json` record the later two-case visual/export recheck after native dark-control styling (2 passed).

The focused application navigation recheck covers both viewport sizes after the shared profile theme and sliding indicator change. See `application-design-recheck.txt` (2 passed, 0 failed).

An intermediate finance run had two test-selector failures after the summary labels changed (`Operating profit`, `Operating expenses`, `Recorded cash`); four behavioral cases passed. Selectors were corrected and the complete six-case suite rerun. Visual review also caught KPI entrance opacity hiding figures in an early screenshot and a scrolling modal close button; both were fixed and screenshots regenerated. These findings were not backend financial failures.

## Actual API finance fixture

From the repository root, against the already isolated preview API:

```sh
MASHROUTE_REVIEW_FIXTURE=1 node backend/scripts/seed-finance-review.js
# Capture the actual ready-to-claim queue, then:
MASHROUTE_REVIEW_FIXTURE=1 node backend/scripts/seed-finance-review.js settle
```

The guarded script authenticates only the synthetic preview administrator, checks the preview tenant slug and zero opening balances, posts through the canonical HTTP handlers, and retains stable idempotency keys for safe resume. `finance-fixture.json` records operation IDs and three real report snapshots without credentials or tokens.

| Stage | Observed MYR figures |
| --- | --- |
| Advance received | Revenue 0.00; deferred commission 1,000.00; cash 1,000.00 |
| Commission earned and eligible | Revenue 3,000.00; earned unbilled 2,000.00; cash 1,000.00; ready queue identifies Preview International University, PREVIEW-2026-001, registration condition and Create university claim action |
| Claim collected and expense partly paid | Revenue 3,000.00; operating expense 500.00; operating profit 2,500.00; recorded cash 2,800.00; supplier payable 300.00; receivable, unbilled and deferred commission all 0.00 |

No extra earned commission was added merely to populate the queue. `finance-ready-*` captures preserve the intermediate stage; the final `finance-overview-*` images show the settled acceptance figures. Recorded cash-in totals 3,000.00 and cash-out 200.00 in the final chart.

## Representative images

- `finance-overview-desktop-light.png`, `finance-overview-desktop-dark.png`, corresponding mobile files: actual settled Finance.
- `finance-ready-overview-desktop-light.png`: real MYR 2,000 ready-to-claim queue before submission/collection.
- `finance-commissions-*-light.png`, `finance-commissions-*-dark.png`: actual commission schedule.
- `finance-cash-*.png`: cash chart and exact legend, including mobile dark.
- `finance-revenue-records-*-dark.png`: actual revenue journal drill-down.
- `settings-integrations-*-dark.png`: diagnostics, correctly named Settings rather than Finance.
- `dashboard-*`, `analytics-*`, `superadmin-platform-*`, `staff-*`, `agent-*`: role views in the shared theme.
- `payment-setup-*`, `private-proof-dialog-*`, `public-landing-*`, `auth-login-*`: responsive forms and public/auth views.

Representative desktop and mobile images in both themes were opened and visually inspected. The one-pixel private-proof fixture verifies the authenticated file route and dialog behavior; it is not a realistic proof-document visual assessment. The chart has one day of real synthetic postings, so its series are single points and its legend carries the solid/dashed distinction.

Full route/API/database/deployment coverage and remaining production/provider prerequisites are maintained in the root audit handover; this design report does not claim those were verified by screenshots.
