# Finance dashboard browser review — 11 November 2026

This evidence belongs to the finance dashboard redesign. Earlier audit screenshots and reports under `docs/qa/review-2026-11-11` are preserved. The new suite uses Chromium at 1440 × 1050, 768 × 1024 and 390 × 844, each in light and dark themes. It runs nine scenarios in each project, for 54 cases.

## Coverage

| Scenario | Verification |
| --- | --- |
| Real local API | Authenticated Finance heading, tenant-admin role, all four summary values matched to the report response, selected reporting period, cash chart and attention panel. Ready count matches the actual workspace response. The preview administrator is intentionally a settled case with no ready commission; the empty queue is legitimate. |
| Long and negative amounts | Exact grouped decimal strings beyond JavaScript's safe integer range, negative profit, readable 4/2/1 summary layout, no page overflow, and no invented percentage when the prior period is zero. Cash totals and solid/dashed series are verified. |
| Zero activity | Four genuine zeros, zero cash totals, explicit empty chart, and no Infinity/NaN/false percentage. |
| Motion | Once amounts load, computed opacity of the amount and every ancestor is 1 under normal and reduced-motion preferences. Layout assertions await actual finite animations rather than sleeping. |
| Keyboard navigation | All four summary cards open records with Enter; Escape closes and restores focus. Ready queue expands from five to seven records, collapses, and exposes a chronological history with advances, earnings, the included advance breakdown and cancelled non-posting draft. Claim creation keeps the selected component and returns focus. |
| Needs attention | All categories open by keyboard. Moving from a category to an action keeps focus in the new dialog and preserves the claim/receipt identifier. Read-only delegated staff cannot allocate or reconcile. |
| Request races | Date and currency changes hide old figures; a delayed obsolete result cannot replace the current selection; same-selection refresh retains and then updates the successful amount. |
| Ordinary roles | Real staff and agent accounts retain personal earnings and do not request company reports. |

The real-API scenarios use the isolated local review database and synthetic accounts. Provider sends remain disabled. Long-value, zero-activity, race and populated-queue scenarios intercept API responses with explicit synthetic fixtures. Those fixtures verify presentation and client contracts; backend financial semantics and authorization have separate native tests.

## Reproduction

```sh
cd frontend
npx playwright test --config playwright.finance-dashboard.config.js
node tests/finance-dashboard-capture.mjs
```

The final machine-readable report is `browser-results.json`; console output is `browser-tests.txt`. Screenshots are under `browser-artifacts`, grouped by scenario and viewport/theme. The existing finance and selected review regressions are recorded in `compatibility-tests.txt`, with new screenshots under `legacy-regressions`; all 16 compatibility cases passed.

The separate capture script creates the human-readable `finance-overview-{desktop,tablet,phone}-{light,dark}.png` files in this directory. The portal scrolls its main region, so an ordinary full-page screenshot captures only that region's viewport. This script temporarily extends viewport height while retaining CSS widths of 1440/768/390, captures the full content with the heading, reporting period and all four cards together, then restores the original height. These artifact captures use heights of 1498/2363/2799 respectively; functional tests still use the original 1050/1024/844 heights. `full-content-captures.txt` records the capture dimensions.

## Findings addressed during review

- Summary and ready-row action dialogs initially failed to return keyboard focus. Explicit trigger capture and return-focus handling corrected that behavior.
- Rapid transitions between attention dialogs and action dialogs could swallow Escape. The finance dialogs now close from their focused content and avoid retaining a closing dismissable layer.
- Unmatched payment actions initially used `id`, while the API returns `receiptId`. The action now retains the correct receipt identifier.
- The first real-data test assumed a populated queue on the settled administrator account. The assertion was corrected to compare against the actual workspace response; synthetic seven-row fixtures test populated expansion and history.
- Initial layout checks sampled the small entry translation and required exact equal pixel positions. They now await the actual animations and allow subpixel rounding without weakening the 4/2/1 layout checks.

Final validation: **54 passed, 0 failed, 0 skipped** in the dashboard matrix, **16 passed** in the compatibility selection, and all six full-content captures completed. Targeted ESLint and `git diff --check` passed. The first matrix's six failures were the corrected real-data queue assumption; its diagnostic logs are preserved as `browser-first-matrix.*`. Superseded screenshots and traces remain locally at `/tmp/mashroute-finance-dashboard-first-matrix-artifacts` and are excluded from the handover. Final screenshot review confirmed readable exact long amounts on phone, complete desktop dark cards, and all four cards plus the reporting period in the full-content phone capture.

The separate populated-fixture review adds eight passing real-API capture checks with no API mocks. Its screenshots and fixture metadata are recorded as `populated-*.png`, `populated-captures.json` and `populated-fixture.json`.
