# Portal redesign evidence — 12 November 2026

The write-up is [`../../PORTAL_REDESIGN_2026-11-11.md`](../../PORTAL_REDESIGN_2026-11-11.md). This folder holds what it points at.

| Folder / file | What it is | How it was produced |
|---|---|---|
| `before/` | The six experiences plus the application form and detail, 1440 and 390, light, from the clean baseline worktree | `frontend/tests/redesign-capture.mjs` against the baseline build |
| `after/light`, `after/dark` | The same pages after the redesign at 1440 and 390, plus the open dashboard row, the claim register with rows (synthetic fixture, named in the manifest) and the profile fix link | `THEME=light|dark SIZES=desktop,phone node tests/redesign-capture.mjs <dir>` |
| `after/light-other-widths` | Spot checks at 768 (tablet) and 320 | `SIZES=tablet,narrow node tests/redesign-capture.mjs <dir>` |
| `after/*/manifest.json` | Per frame: route, heading, role, theme, fixture, document overflow, sideways scrolling inside the page shell, controls past the screen edge, page errors, and whether it was verified before the picture was taken | written by the capture script (the measurement is `frontend/tests/fit-check.js`) |
| `after/recordings/` | `home-stage-selector.webm`, `application-saved-update.webm` | `node tests/redesign-recordings.mjs <dir>` |
| `after/contrast.json` | Text contrast on 16 routes × 2 themes × 2 widths (64 page views) | `node tests/redesign-contrast.mjs <file>` |
| `after/touch-targets.json` | Control sizes on a phone for 14 pages | `node tests/redesign-touch-targets.mjs <file>` |
| `api/` | API inventory and coverage table (256 versioned method/path pairs, frontend callers, guards) | `node backend/scripts/audit-api-contracts.js <dir>` |

Fixtures the captures and specs expect in the disposable database: the synthetic Bangla-name student (`node backend/scripts/seed-review-student.js`, with `MASHROUTE_REVIEW_FIXTURE=1`) and the reconciliation A company (`backend/scripts/seed-finance-review.js`). Use `STUDENT_ID`, `APPLICATION_ID` and `ATTENTION_APPLICATION_ID` to point the capture script at them. The reconciliation B spec builds its own data through the portal's HTTP workflow (`frontend/tests/direct-university-fixture.js`: a university payment account, a RM 10,000 tuition section and a staff-submitted proof on `preview-application-2`; set `DIRECT_PAYMENT_APPLICATION_ID` to use another application) and resets an earlier attempt by reversing it, so it can be repeated; it leaves that application's tuition section verified.

Browser specs write their run folders (`browser-artifacts/`, `browser-results.json`) here when run with the default config; those are ignored by git. Run with `--output <scratch directory>` so tracked evidence in other `docs/qa` folders is never cleared.
