-- Run only on an authorized staging/restored database. No mutations or repairs.
-- psql "$STAGING_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f scripts/audit-finance-readonly.sql
BEGIN READ ONLY;
SET LOCAL statement_timeout = '60s';

-- Canonical opening/closing comparison material, grouped without currency mixing.
SELECT j."tenantId", j.currency, l.account,
       COUNT(*) AS lines, SUM(l.debit) AS debits, SUM(l.credit) AS credits,
       SUM(l.debit-l.credit) AS signed_balance
FROM "FinanceJournal" j JOIN "FinanceJournalLine" l ON l."journalId"=j.id
GROUP BY j."tenantId", j.currency, l.account
ORDER BY j."tenantId", j.currency, l.account;

-- Every journal must balance and every line must share the journal tenant.
SELECT j.id, j."tenantId", j.currency,
       COUNT(l.id) AS line_count, COALESCE(SUM(l.debit-l.credit),0) AS imbalance,
       COUNT(l.id) FILTER (WHERE l."tenantId" <> j."tenantId") AS wrong_tenant_lines
FROM "FinanceJournal" j LEFT JOIN "FinanceJournalLine" l ON l."journalId"=j.id
GROUP BY j.id HAVING COUNT(l.id)<2 OR COALESCE(SUM(l.debit-l.credit),0)<>0
   OR COUNT(l.id) FILTER (WHERE l."tenantId" <> j."tenantId")>0;

-- Historical journal dimensions are intentionally retained. Review missing links;
-- a deleted/archived application is not authorization to remove its finance history.
SELECT l.id, l."tenantId", l."journalId", l."applicationId", l."componentId"
FROM "FinanceJournalLine" l
LEFT JOIN "Application" a ON a.id=l."applicationId"
LEFT JOIN "CompanyCommissionComponent" c ON c.id=l."componentId"
LEFT JOIN "Tenant" t ON t.id=l."tenantId"
WHERE t.id IS NULL
   OR (l."applicationId" IS NOT NULL AND (a.id IS NULL OR a."tenantId"<>l."tenantId"))
   OR (l."componentId" IS NOT NULL AND (c.id IS NULL OR c."tenantId"<>l."tenantId"));

-- More than one active draft for one component needs review; cancelled and
-- submitted installments are valid history and must not be merged automatically.
SELECT l."tenantId", l."componentId", COUNT(*) AS active_drafts,
       ARRAY_AGG(l."claimId" ORDER BY c."createdAt") AS candidate_claim_ids
FROM "CompanyCommissionClaimLine" l JOIN "CompanyCommissionClaim" c ON c.id=l."claimId"
WHERE c.status='DRAFT'
GROUP BY l."tenantId", l."componentId" HAVING COUNT(*)>1;

-- Detect allocation/source tenant mismatches and net over-allocation after reversals.
SELECT a.id, a."tenantId", a."receiptId", a."claimId", a."claimLineId"
FROM "CompanyReceiptAllocation" a
LEFT JOIN "CompanyReceipt" r ON r.id=a."receiptId"
LEFT JOIN "CompanyCommissionClaim" c ON c.id=a."claimId"
LEFT JOIN "CompanyCommissionClaimLine" l ON l.id=a."claimLineId"
WHERE r.id IS NULL OR c.id IS NULL OR l.id IS NULL
   OR r."tenantId"<>a."tenantId" OR c."tenantId"<>a."tenantId" OR l."tenantId"<>a."tenantId"
   OR l."claimId"<>a."claimId" OR c.currency<>r.currency OR c."universityId"<>r."universityId";

SELECT l."tenantId", l.id, l.amount, l."approvedAmount", SUM(a.amount) AS allocated
FROM "CompanyCommissionClaimLine" l JOIN "CompanyReceiptAllocation" a ON a."claimLineId"=l.id
GROUP BY l.id HAVING SUM(a.amount)<0 OR SUM(a.amount)>COALESCE(l."approvedAmount",0);

-- Proposed cleanup has no automatic survivor: original signed source and its
-- explicit reversal are the evidence. Preserve these candidates for investigation.
SELECT "tenantId", "sourceType", status, COUNT(*) AS records
FROM "FinanceLegacyMapping" GROUP BY "tenantId", "sourceType", status
ORDER BY "tenantId", "sourceType", status;

-- Posting after a lock does not by itself prove an unauthorized bypass: inspect
-- the corresponding lock/unlock audit sequence and exact historical lock timestamp.
SELECT j.id, j."tenantId", j.currency, j."effectiveAt", j."postedAt", p."lockedThrough"
FROM "FinanceJournal" j JOIN "FinancePeriodLock" p ON p."tenantId"=j."tenantId" AND p.currency=j.currency
WHERE j."effectiveAt"<=p."lockedThrough" AND j."postedAt">p."createdAt";

COMMIT;
