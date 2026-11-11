# Finance dashboard redesign — 11 November 2026

Implemented on the existing `/finance` overview, on `review/portal-audit-2026-11-11`, following audit commit `88e53dd`. The same company ledger, permissions, posting actions and shared portal components remain authoritative. No schema migration or new endpoint is required.

## Result

- Four summary cards: featured net operating profit, earned revenue, recognized expenses and outstanding university commissions. The featured card uses navy/indigo with the exact cyan → blue → violet wordmark accent. Other cards have distinct light/dark theme tints.
- The first three cards are totals for the selected period. Outstanding claims and earned amounts awaiting a claim are balances through the selected end date. Overdue amounts follow Kuala Lumpur calendar days. Every summary opens the journal records contributing to it.
- Recognized expenses combine direct costs and operating expenses exactly. Currency amounts use decimal strings and integer minor units, including large/negative values. Percentage changes appear only with a comparable previous report and a positive, nonzero baseline.
- Cash in/out shares the portal chart colors, uses solid/dashed series, and has exact totals and daily values. Empty periods show an explicit zero-activity state.
- Needs attention opens current overdue claims, pending approvals and unmatched university receipts, with permission-checked next actions. Unmatched allocation and bank reconciliation are separate concepts. Source approvals use the currency in their reviewed record when the command itself contains only an ID.
- Ready to claim shows university, application, commission type, eligible amount and next action. It initially shows five rows with an explicit full-list control. Each row expands a chronological history of advances, earnings, claim drafts/submission and settlements. An applied advance is clearly an included breakdown, not additional revenue or cash. Cancelled drafts remain visible without an invented cancellation date or financial posting.
- Large screens show four cards, tablets two, narrow phones one. Financial figures never fade in; only a short translation is used. Reduced motion, keyboard focus/return, Escape, long labels, empty states and filter races are covered.

Current work queues are explicitly independent of historical reporting dates. Ordinary staff and agents retain their personal earnings page. Company-finance access and each posting action still require the existing server permissions.

## Files changed

| File | Purpose |
|---|---|
| `frontend/src/components/workspace/FinanceOverview.jsx` | Four cards, current attention dialogs, ready queue and expandable history |
| `frontend/src/components/workspace/CompanyFinance.jsx` | Integrates the new overview, reporting-period header, expense drill-down and deterministic dialog focus |
| `frontend/src/components/workspace/CashFlowChart.jsx` | Compact chart, exact legend/table, zero state and shared colors |
| `frontend/src/lib/financeDashboard.js` | Exact amount formatting, expense composition, comparison gating, currency matching and Kuala Lumpur dates |
| `frontend/src/index.css` | Scoped light/dark card tokens, wordmark accent, long-value wrapping, motion and print styles |
| `frontend/src/pages/shared/Finance.jsx` | Finance header and immediate rendering; personal earnings retained |
| `frontend/src/layouts/AppLayout.jsx` | Removes the parent opacity entrance specifically on `/finance` |
| `backend/src/modules/finance/ledger/reports.js` | Additive totals, overdue amounts, current attention queues, labelled history and explicit time basis in existing APIs |
| `backend/tests/finance-dashboard.integration.test.js` | Native ledger tests for amounts, history, as-of aging, dimensions, tenant access and permissions |
| `frontend/tests/finance-dashboard.spec.js` | Nine scenarios across six viewport/theme combinations |
| `frontend/tests/finance-dashboard.test.js` | Exact decimal, negative, comparison, date and source-currency unit checks |
| `frontend/tests/finance.spec.js`, `frontend/tests/review-regressions.spec.js` | Existing finance assertions updated for the new labels and interactions |
| `frontend/playwright.finance-dashboard.config.js` | Isolated Chromium matrix and evidence output |
| `frontend/tests/finance-dashboard-capture.mjs` | Full-content captures at desktop, tablet and phone widths |

## Checks completed

Local runtime: Node `v24.12.0`, npm `11.6.2`, disposable native PostgreSQL `16.11`, API `127.0.0.1:3001`, Vite `127.0.0.1:5173`. Existing lockfiles were retained. Synthetic accounts/data only; outbound communication and storage workers remain disabled.

| Check | Result | Evidence |
|---|---|---|
| Backend with both integration flags | **184 passed, 0 failed, 0 skipped** | [Log](qa/finance-dashboard-2026-11-11/backend-tests.txt) |
| Dashboard Chromium matrix | **54 passed, 0 failed, 0 skipped, 0 flaky** | [Log](qa/finance-dashboard-2026-11-11/browser-tests.txt), [JSON](qa/finance-dashboard-2026-11-11/browser-results.json) |
| Existing relevant finance regressions | **16 passed** | [Log](qa/finance-dashboard-2026-11-11/compatibility-tests.txt) |
| Frontend unit tests | **6 passed** | [Log](qa/finance-dashboard-2026-11-11/frontend-unit-tests.txt) |
| ESLint with zero-warning policy | **PASS** | [Log](qa/finance-dashboard-2026-11-11/frontend-lint.txt) |
| Production build | **PASS** | [Log](qa/finance-dashboard-2026-11-11/frontend-build.txt) |

The matrix verifies 1440×1050, 768×1024 and 390×844 in both themes. Some scenarios use explicit intercepted data to reproduce extreme amounts, zero activity, delayed responses, seven ready rows and permission restrictions. Real API cases verify displayed figures against returned ledger values and ordinary staff/agent earnings. [Browser coverage and findings](qa/finance-dashboard-2026-11-11/browser-review.md).

The existing preview administrator is the settled MYR case: revenue 3000, expense 500, profit 2500, outstanding commission 0 and an empty ready queue. It was not altered to manufacture dashboard activity. A separate tenant created by the native integration tests supplies the populated captures: one ready claim of MYR 1000.23, one overdue claim, one pending approval, one unmatched receipt and nine history events. [Synthetic fixture identity](qa/finance-dashboard-2026-11-11/populated-fixture.json), [actual API capture assertions](qa/finance-dashboard-2026-11-11/populated-captures.json). No API responses were mocked for these populated captures.

The build still reports the pre-existing large lazy IIMAT renderer warning. No dependency, provider or deployment change is part of this dashboard work.

## Screenshots

Full-content images retain the tested width and temporarily extend capture height so the Finance heading, selected period and all four cards appear together. Functional responsive checks use the original viewport heights above.

| View | Light | Dark |
|---|---|---|
| Populated desktop overview | [View](qa/finance-dashboard-2026-11-11/populated-desktop-light.png) | [View](qa/finance-dashboard-2026-11-11/populated-desktop-dark.png) |
| Populated mobile overview | [View](qa/finance-dashboard-2026-11-11/populated-mobile-light.png) | [View](qa/finance-dashboard-2026-11-11/populated-mobile-dark.png) |
| Desktop with expanded history | [View](qa/finance-dashboard-2026-11-11/populated-history-desktop-light.png) | [View](qa/finance-dashboard-2026-11-11/populated-history-desktop-dark.png) |
| Mobile with expanded history | [View](qa/finance-dashboard-2026-11-11/populated-history-mobile-light.png) | [View](qa/finance-dashboard-2026-11-11/populated-history-mobile-dark.png) |

Additional real-preview desktop/tablet/phone captures are named `finance-overview-{desktop,tablet,phone}-{light,dark}.png` in the same evidence directory. Edge-case and personal-earnings screenshots are grouped in `browser-artifacts`.

## Reproduce

Use the existing disposable preview environment documented in [the audit acceptance record](REVIEW_ACCEPTANCE_2026-11-11.md), with the API and frontend running. Do not point integration tests or seed scripts at production.

```sh
cd backend
MASHROUTE_INTEGRATION=1 MASHROUTE_PROFILE_INTEGRATION=1 npm test -- --test-concurrency=1
cd ../frontend
npm run lint
npm run build
node --test tests/*.test.js
npx playwright test --config playwright.finance-dashboard.config.js
node tests/finance-dashboard-capture.mjs
```

The local preview is [Finance](http://127.0.0.1:5173/finance). Nothing was deployed to production.
