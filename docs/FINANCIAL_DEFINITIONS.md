# Canonical company finance

Amounts use decimal database columns and integer minor-unit arithmetic. MYR and BDT have two decimal places; percentage calculations round half up once to the minor unit. There is no automatic currency conversion. Business date inputs use Asia/Kuala_Lumpur; timestamps are stored in UTC.

`FinanceJournal` / `FinanceJournalLine` are the company reporting source. Every journal balances, and a deferred PostgreSQL constraint verifies line balance and tenant consistency. Tenant-scoped operation IDs retain a normalized payload hash; repeated identical operations return the original result, while conflicting content is rejected. Source keys map verified legacy records to one journal. Reversals append entries. The API does not delete posted journals.

| Business event | Debit | Credit | Profit effect |
| --- | --- | --- | --- |
| Student funds received by company | Cash | University remittance payable / student credit | None |
| Direct university payment | No company journal; verified fee allocation only | — | None |
| Earn commission | Unbilled/conditional commission asset | Commission income | Income |
| Authorized earned retention | University remittance payable | Unbilled commission asset | None |
| Submit claim | Commission receivable | Unbilled commission asset | None |
| University receipt | Cash, bank charge cost, withholding recoverable | Unallocated receipt | Bank charge only |
| Allocate university receipt | Unallocated receipt | Commission receivable | None |
| Commission advance | Cash | Deferred commission | None |
| Earn prepaid commission | Deferred commission | Commission income | Income |
| Approve incurred expense | Direct cost / operating expense | Expense/agent/staff payable | Expense once |
| Pay approved expense | Payable | Cash | None |
| Company income credit | Income | Unpaid receivable or refund/clawback liability | Reduces income |
| Student funds refund | Relevant funds liability | Cash | None |
| Capital / loan | Cash | Capital / loan | None |
| Transfer | Receiving cash account | Sending cash account | None |

Forecast is expected, unearned commission, not income. Earning, claim eligibility, claim status, approval, settlement and cash remain independent. Contract versions and application components freeze named percentage bases, terms, expected amount, currency and attribution. Fixed calculation can be claimable; percentage calculation can be retained. Recognition is an explicit authorized decision with evidence, not an automatic application-status effect. Partial approval preserves the original claim. Rejection alone does not silently erase earned income: credit/clawback is a separate decision.

Company revenue is commission plus earned company fees, less revenue credits. Gross profit is company revenue less direct costs. Net operating profit further deducts operating expenses. Agent/staff earnings are direct costs when approved; payout does not deduct them again. Cash includes pass-through funds, capital and loans and is not profit. Reports separate receivables, conditional/unbilled balances, remittance liability, student credits/deposits, deferred income and unpaid expenses.

Legacy `grossRevenue` was a margin after direct costs. Its storage field remains for compatibility; canonical company reports use distinct revenue/direct-cost/gross-profit fields. Legacy source edits that conflict with prior attribution are rejected. Pending legacy revenue remains forecast. Existing retained income can be linked to a retention component by a balanced fee-to-commission reclassification using the original effective date. It creates neither extra company income nor cash, and the recognition form blocks a new retention recognition while that legacy income remains unlinked. Historical cash, recognition and payouts without complete evidence require reconciliation and are not invented from status labels.

## Acceptance example

Contract: RM2,000 retention plus RM3,000 later claim. Receive RM20,000 student funds, recognize/offset RM2,000, remit RM18,000, recognize/claim RM3,000, then receive/allocate RM1,000. Commission income is RM5,000; offset RM2,000; university cash RM1,000; receivable RM2,000. Incur/pay RM1,200 direct cost plus RM800 operating expense: net profit RM3,000 and isolated cash movement RM1,000. Executable local database coverage is in `backend/tests/company-finance.integration.test.js`.

Invoices request payment; receipts reference verified cash; folios show the student's fee account without company profit or payout details. Claim invoices reuse the existing Invoice model with UNIVERSITY bill-to and no fabricated Payment. Issuance reserves a unique number and freezes the snapshot before PDF rendering. Failed generation retains the number and snapshot for retry. A claim becoming invoiced does not re-earn income. The source fee allocation ledger remains authoritative for student obligations; linked legacy Payment IDs are not an extra collectible fee.

No blanket tax rate or statutory e-Invoice integration is introduced. The business/accounting owner must approve recognition terms, tax treatment, expense classification and opening balances before production posting. [IFRS 15](https://www.ifrs.org/issued-standards/list-of-standards/ifrs-15-revenue-from-contracts-with-customers/) is conceptual background, not a determination of this company's applicable reporting framework.
