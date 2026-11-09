# MashRoute V2 implementation checklist

The 3 November 2026 implementation request is the specification. V2 stays the base; `/Users/macminim2/MashRoute` is read-only. No production deployment or real-recipient messaging is authorized.

- [x] 1. Source checkpoint, old/V2 comparison, runtime and migration inventory (`IMPLEMENTATION_BASELINE.json`).
- [x] 1. Baseline checks and canonical financial mapping.
- [x] 2. Protected integration diagnostics/OAuth, private storage sync, sender policy and signed email callbacks.
- [x] 3. Balanced postings, commission schedules/claims/settlements, expenses, accounts, earnings and reconciliation.
- [x] 4. Snapshot invoices, receipts, credit notes, statements and folios.
- [x] 5. Finance UI, integration settings and rocket loading feedback.
- [x] 6. Evidence-based cleanup and explicit clean release packaging.
- [x] 7. Business, tenant, concurrency, migration, PDF and browser verification.
- [x] 8. Upgrade runbook, reconciliation report and handover.

## Data flow

```mermaid
flowchart LR
  P[Verified student payment] --> C[Canonical source identity]
  R[Recognition or expense decision] --> C
  S[Settlement or refund or transfer] --> C
  C --> J[Atomic balanced journal]
  J --> F[Company reports and audit]
  P --> O[Verified obligation allocations]
  O --> D[Student invoice balances and folios]
  U[Versioned university contract] --> E[Application commission components]
  E --> R
  E --> Q[Claim and invoice]
  Q --> S
  M[Application event] --> X[Outbox and recipient policy]
  X --> N[Provider acceptance]
  W[Signed provider callback] --> N
```

## Acceptance matrix

| Area | Executable evidence | Operator verification |
| --- | --- | --- |
| Revenue | Pending excludes income; recognition once; partial/full credit preserves history | Approved recognition policy |
| Funds | RM20,000 receipt, RM2,000 offset, RM18,000 remittance; direct payments excluded from company cash | Opening liabilities |
| Claims | Snapshots, installments, partial approval/settlement, advance liability, idempotency | University agreements |
| Costs/accounts | Expense once, partial payouts, transfer/capital neutrality, separate MYR/BDT | Accounts and openings |
| Documents | RM1,000 less RM400 equals RM600; Unicode/multipage; immutable issue; folio balance | Legal issuer and tax details |
| Access | Tenant isolation across reads, writes, exports, downloads; staff/agent profitability denial | Production role checks |
| Resend | Suppression/sender policy, raw signature, duplicate/order handling, ambiguous dispatch | Verified domain and controlled delivery |
| Drive | Missing secret, one-use OAuth, failure categories, durable local fallback and idempotent sync | Credential/folder rights and test-folder diagnostic |
| UX | Fast/slow/failure/overlap/reduced motion, actual upload progress and duplicate prevention | Production network check |
| Upgrade | Dry-run/resume/repeated reconciliation, manifest packaging and local backup restore | Sanitized production clone and file restore |

**Local implementation and verification are complete for the checklist above.** Live configuration, production-clone reconciliation and operational cutover remain pending as detailed in [ACCEPTANCE_RESULTS.md](ACCEPTANCE_RESULTS.md). Company-document email delivery and auth/onboarding emails are explicitly outside the implemented send paths.

Only newly run checks count. Mocked/synthetic, local database, staging and live-provider evidence are distinguished. Production configuration, business approvals and real provider tests remain pending until actually verified.
