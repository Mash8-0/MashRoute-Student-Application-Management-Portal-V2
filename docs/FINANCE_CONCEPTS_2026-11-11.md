# Finance concept previews — 11 November 2026

Two working Finance concepts, built on `review/portal-audit-2026-11-11` after the dashboard redesign (`3734bff`). **Nothing in the portal's routes, API callers or ledger changed**; this is a dev-only preview waiting for a choice between A and B. All records are synthetic.

## Open it

With the dev server running (`cd frontend && npm run dev`):

| What | URL |
|---|---|
| Review page: both concepts, desktop + phone, light/dark, Normal/Slow/Empty/Error data, reduced motion | <http://127.0.0.1:5173/design-preview/finance-concepts.html> |
| Concept A at full size | `…/finance-concepts.html?frame=a` |
| Concept B at full size | `…/finance-concepts.html?frame=b` |

Frame options: `theme=light|dark`, `state=normal|slow|empty|error`, `motion=system|reduced`. State lives in the hash and is deep-linkable, e.g. `?frame=b#/finance?period=last-month&x=c-06&g=u-bhuc` (`x` = open commissions, `g` = open universities; `currency=BDT` switches currency).

If a freshly added preview looks unstyled, Tailwind has not rescanned: restart Vite or `touch frontend/src/index.css`.

## The two concepts

| | A — Profit first | B — Claims first |
|---|---|---|
| Opens with | Navy summary: net operating profit, earned revenue, recognized expenses, currency, period | The claim queue, grouped by university |
| Then | Balances (cash in · earned-awaiting-claim · owed by universities), *Ready to claim* and *Needs attention* side by side | Compact navy summary in a right rail (above the queue on phones, collapsed to one line), follow-ups, cash chart |
| Next action | Per row: Create claim · Details · Open application | Per university: *Create claim for N*; per row the same actions, plus why it is ready, always visible |
| Follow-ups | Inline accordion | Signals on each university (overdue, draft, partly received, unallocated receipt) and a drawer |
| Suits | The admin who opens Finance asking “how are we doing?” | The admin who works the claim queue every day |

Shared: Segmented period control (This month · Last month · Quarter · YTD · Custom) mapped to the existing `from`/`to` report parameters; currency (MYR/BDT); the queue follows currency, never the period; cash in solid / cash out dashed with legend, exact values by keyboard, touch or pointer and a table twin; one primary action (*Create claim*, opens a preview-only drawer); a records drawer behind profit, revenue and expenses that adds up to the figure; expandable commission with route (Earned → Claimed → Received), balances and dated history; round trip to an application that restores period, currency, open rows, scroll and focus.

## Data dependencies the real implementation must settle

1. **Student name on ready rows** — not in `workspace.readyToClaim`. The preview shows it from the fixture; without it a row falls back to application reference + programme.
2. **B's “Partly received” / “Awaiting university” signals** need claim outstanding and receipt allocations, which the workspace payload does not carry (it has `overdueClaims`, claims with lines, receipts without allocations). Ready, Draft, Overdue and Unallocated-receipt signals work from today's payload. Grouping by university is fully supported; grouping by claim status is only partly.
3. `readyToClaim` already returns `program` and `intake`; the live page does not show them yet.
4. Same-selection refresh without a flash and a clean return from an application need a cache in front of `useScopedQuery` (the preview's `useCachedQuery` shows the contract: newest selection wins, data never crosses selections).
5. Inter has no Bengali glyphs: Bangla names use the OS fallback font (looked right on this machine; not checked on other platforms).
6. The portal token `--muted-foreground` on `--muted` is 4.3:1 (small text). The preview darkens secondary text inside chips; the shared token itself is unchanged.
7. The live page's eight section tabs clip at desktop width; the preview uses a scrollable strip with an edge fade.

## Checks run (all pass)

| Check | Result |
|---|---|
| `npm run lint` (whole frontend, `--max-warnings 0`) | clean |
| `node --test tests/*.test.js` | 15 passed (6 existing + 9 ledger/fixture tests in `finance-concepts.test.js`) |
| `node tests/finance-concepts-verify.mjs` | 32 / 32 browser checks |
| `node tests/finance-concepts-contrast.mjs` | no text below WCAG AA in 8 states (2 concepts × 2 themes × desktop/phone, panel open) |
| `vite build` (scratch output dir) | succeeds; 0 preview strings in the bundle; only `index.html` emitted |
| dataviz palette validator on the two cash lines | contrast, normal-vision (17–21 ΔE) and colour-blind separation pass; “chroma floor” flags the slate line as gray by design (neutral series, told apart by dash and marker shape) |

The browser checks cover: first view answers both admin questions; period and currency switching; newest selection wins while a request is slow; cached refresh with a quiet indicator; loading, error + retry, empty and genuine-zero states; partial-commission history in date order; the phone and desktop round trip including the browser Back button; keyboard, drawer focus return and chart arrows; motion and reduced motion; no horizontal overflow at 360–1920 px in both themes with BDT balances and Bangla names; no writes to the portal's session or theme storage; the review page.

Not verified: Safari/Firefox/real devices (Chromium only), a screen reader (roles, names and keyboard paths only), real API wiring (by design), and any role other than tenant admin.

## Evidence

[`qa/finance-concepts-2026-11-11/`](qa/finance-concepts-2026-11-11): desktop and phone captures of each concept in both themes, expanded partial commission, drawers, error/empty/BDT states, the review page, and a phone recording of expand → open application → Back for each concept.

## Files

New: `frontend/design-preview/finance-concepts.html`, `frontend/src/design-preview/**`, `frontend/tests/finance-concepts.test.js`, `frontend/tests/finance-concepts-verify.mjs`, `frontend/tests/finance-concepts-contrast.mjs`.
Changed: `frontend/tailwind.config.js` (one line: production builds skip `src/design-preview`; without it the preview's utilities add 7.1 KB / 1.3 KB gzip to the stylesheet).

The preview never imports the portal's auth, theme or API modules and never writes `localStorage` or `sessionStorage`. To remove it: delete the four paths above and the `tailwind.config.js` exclusion.
