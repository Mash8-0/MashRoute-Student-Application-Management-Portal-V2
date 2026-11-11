# API contract review — 11 November 2026

The executable inventory is `backend/scripts/audit-api-contracts.js`. Run it after `npm ci` in both packages, then run `backend/tests/api-entry-boundaries.integration.test.js` against the guarded disposable database. The [CSV](qa/review-2026-11-11/api-coverage.csv) covers every explicit mounted method/path; the [JSON](qa/review-2026-11-11/api-inventory.json) also preserves frontend call expressions, wrapper definitions, implementation file candidates and unmatched dynamic expressions. It loads Express routers without starting workers or querying data. Counts are current-source counts and are not proof of runtime behavior.

The immutable main baseline reproduced the prompt's 253 versioned method/path pairs and 255 Axios calls. The captured review inventory reports 254 versioned method/path pairs, 257 Axios calls, 83 Prisma models and 26 migrations. The review adds the delegated-finance permission read; canonical finance commands share the existing `/finance/ledger/actions/:kind` endpoint and do not create a second ledger/API family. Aliases remain supported. HTTP entry tests cover missing/malformed authentication on every enumerated API route; business tests separately cover valid synthetic workflows, cross-tenant IDs, assignment rules and invalid payloads. Unexercised combinations are not certified.

## End-to-end contract groups

| Caller → router/handler | Validation/query/auth | Response and verification |
|---|---|---|
| `authAPI` → auth routes/service | Email/password validation, token cookie refresh, active/tenant status checks; unique user query | `{success,message,data}`; 422 field validation, 401 bad credentials, 403 blocked tenant. Login error never triggers refresh. Expired authenticated calls share one refresh and retry once. Recovery provider delivery unverified |
| Signup form → registration routes/service | Multipart logo/verificationDoc, matching client/server password policy, explicit review-step submit, tenant+owner transaction, same-name slug collision retry, unique email conflict | 201 pending tenant; 400 invalid inputs/file/multipart; 413 oversized file; 409 duplicate; temporary and new unbound failed uploads cleaned. Pending login allowed only into pending screen; protected tenant data 401 |
| Shared student/application wrappers → routes/controllers/services/access | `tenantContext`, active role, assigned staff or linked agent, relation guards, admission optimistic version | Paginated lists use top-level `pagination`; nested lifecycle replies use `data`. Cross-tenant/mismatched records 404 or 403. Stale updates 409. Real browser + HTTP synthetic checks |
| `documentAPI.listByStudent/listByApplication` → document router/controller/service | Canonical `/documents/student/:studentId` or `/application/:applicationId`; parent ownership; upload MIME/signature/size; document history | Arrays under `data`; loading/empty/retry distinguish failure. There is no GET `/documents`. Upload 201; status/review guards; authenticated download bytes with private no-store |
| PrivateFile/file preview → `/files?url=` | First resolve a business reference under actor/tenant scope, then check private asset owner; local-root containment, Drive adapter, restricted legacy Cloudinary host | Binary attachment, MIME sniff for PDF, 25 MB download bound, external download 15 s timeout. Uploaded LOE and logo branches now retain tenant identity. Raw `/uploads` denied 401 |
| Payment setup → EMGS/student-payment handlers | Explicit destination/currency, encrypted account details, private proof, exact decimals, fee-line allocations; verify/reverse admin controls and tenant financial lock | Source payment/receipt view reconciles verified allocation; invalid relation 400/404, duplicate/replayed request resolves existing operation. Direct university destination has zero company cash/income |
| CompanyFinance → canonical ledger command/report | `Idempotency-Key`, canonical decimal strings, strict dates/Kuala Lumpur boundaries, tenant/action grants, serializable posting, evidence, policy threshold, current review revision and period lock | 201 canonical action result; 409 reused key with altered payload, insufficient balance, stale approval or closed period; server-derived queue/drilldown/CSV share journal source. UI response cancellation never cancels a committed server mutation; operation lookup reconciles lost response |
| Invoice wrappers → invoice service/companyDocuments/folio | Tenant/application permission, draft versus issued status, persisted issuer/bill-to/line snapshot, sequence and verified allocations | Immutable issued PDF snapshot, private stream, folio decimals/CSV. 45-line English/Bangla render examined; company document does not fabricate a student payment |
| Analytics → analytics routes | Role/tenant filters and Prisma counts | Admissions/count/status/time-series shapes; no assumed `overview.totalRevenue`. Paid invoices count is shown; financial profit/revenue remain canonical finance |
| Settings/integration wrappers → integration service | Admin/operator distinction, tenant policy, idempotent selected synthetic test, secrets omitted from diagnostics | Loading failure retry; accepted is distinct from delivered. Real provider checks require explicit authorization and were not run |
| Communications/workers → events/services/providers | Consent/category, disabled-channel guard, tenant/user recipient scope, database leases, bounded attempts | Portal event records, provider acceptance, delivery callbacks, failure/backoff. Fixtures cover duplicate events/transient or malformed work; no real send |
| Resend/Meta external callback → signature handlers | Raw-body signatures/timestamps and dedupe receipt/provider IDs; no student inference from incoming phone | Provider HTTP acknowledgment; invalid signatures rejected. Actual configured webhook subscription/delivery unverified |

General response helper: `backend/src/utils/apiResponse.js`; request validation/error wrapper: `middleware/{validate,error}.middleware.js`; private scope: `security/access.js`. Decimal amounts in authoritative finance remain strings/Prisma Decimal and integer minor units, not chart-position floats. Runtime tests are listed in the acceptance report; static implementation candidates are deliberately not labelled proven Prisma traces for every possible branch.

## Dynamic caller resolution

These six expressions require control-flow interpretation beyond a literal Axios regex and are not missing routes:

| Expression | Resolved consumer |
|---|---|
| Axios refresh with `${VITE_API_URL || '/api/v1'}` | POST `/api/v1/auth/refresh` |
| `PaymentInstructions` supplied `url` | GET `/emgs-payments/fees/:id/instructions`; GET `/student-payments/sections/:sectionId/instructions` |
| IntegrationSettings `run(provider,path)` | POST `/integrations/check/:provider`, `/integrations/test-email` |
| CompanyFinance selected command path | POST `/invoices/company` or `/finance/ledger/actions/:kind` |
| `report.${ext}` | GET `/finance/ledger/report.csv` and `.pdf` |
| Finance role-selected overview | GET `/finance/overview` for admin; `/finance/mine` for personal earnings |

Generated private evidence/download links, submission ZIP packages, tokenized offer-letter HTML/files and backend-generated document links can be consumed by the browser without an explicit frontend Axios literal. Worker/CLI use of a service function does not itself establish an HTTP consumer. Socket.IO is authenticated in `security/socket.js` and scoped by user rooms and administrator-only tenant rooms; it is not a REST method row. `/health` and `/ready` are operations probes; `/uploads` is an intentional deny handler.

## Consumer confirmation still required

No compatibility route was removed solely for lacking a literal frontend match. In particular confirm external/legacy callers of `/register`, `/api/admin/test-email`, invoice mark-paid/unpaid/due compatibility mutations, account reveal, extraction logs, the individual journal read and integration synthetic-check. Existing legacy `/revenue` reporting/callers were retained; it does not replace canonical company journal reporting. The generated table also marks wrapper-only definitions whose runtime caller was not established. Signed public offer-letter links and provider callbacks have documented source producers but their production registration remains unverified.
