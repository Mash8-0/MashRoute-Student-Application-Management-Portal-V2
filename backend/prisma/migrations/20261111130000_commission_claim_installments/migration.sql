-- Retain cancelled drafts and permit later claims for subsequently earned amounts.
-- Existing global uniqueness guarantees the new compound index is safe to add.
CREATE UNIQUE INDEX "CompanyCommissionClaimLine_claimId_componentId_key" ON "CompanyCommissionClaimLine"("claimId", "componentId");
CREATE INDEX "CompanyCommissionClaimLine_tenantId_componentId_idx" ON "CompanyCommissionClaimLine"("tenantId", "componentId");
DROP INDEX "CompanyCommissionClaimLine_componentId_key";
