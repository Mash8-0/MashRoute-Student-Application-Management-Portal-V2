BEGIN;
-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "paymentSectionId" TEXT;

-- CreateTable
CREATE TABLE "FinancialProofClaim" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "referenceKey" TEXT,
    "transactionId" TEXT NOT NULL,
    "ledger" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinancialProofClaim_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FinancialProofClaim_referenceKey_key" ON "FinancialProofClaim"("referenceKey");

-- CreateIndex
CREATE UNIQUE INDEX "FinancialProofClaim_transactionId_key" ON "FinancialProofClaim"("transactionId");


COMMIT;
