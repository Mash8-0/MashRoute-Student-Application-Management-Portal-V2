-- DropForeignKey
ALTER TABLE "Invoice" DROP CONSTRAINT "Invoice_paymentId_fkey";

-- DropForeignKey
ALTER TABLE "Invoice" DROP CONSTRAINT "Invoice_studentId_fkey";

-- DropForeignKey
ALTER TABLE "Invoice" DROP CONSTRAINT "Invoice_tenantId_fkey";

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "billToSnapshot" JSONB,
ADD COLUMN     "billToType" TEXT NOT NULL DEFAULT 'STUDENT',
ADD COLUMN     "claimId" TEXT,
ADD COLUMN     "financialSnapshot" JSONB,
ADD COLUMN     "generationError" TEXT,
ADD COLUMN     "generationStatus" TEXT NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "issuerSnapshot" JSONB,
ADD COLUMN     "sourceJournalId" TEXT,
ALTER COLUMN "studentId" DROP NOT NULL,
ALTER COLUMN "paymentId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "FinanceOperation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinanceOperation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinanceJournal" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "effectiveAt" TIMESTAMP(3) NOT NULL,
    "postedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" TEXT NOT NULL,
    "approvedById" TEXT NOT NULL,
    "evidenceId" TEXT,
    "reference" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "reversalOfId" TEXT,

    CONSTRAINT "FinanceJournal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinanceJournalLine" (
    "id" TEXT NOT NULL,
    "journalId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "account" TEXT NOT NULL,
    "debit" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "credit" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "applicationId" TEXT,
    "universityId" TEXT,
    "componentId" TEXT,
    "claimId" TEXT,
    "expenseId" TEXT,
    "receiptId" TEXT,

    CONSTRAINT "FinanceJournalLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyCashAccount" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "destinationAccountId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyCashAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyCommissionContract" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "programme" TEXT,
    "intake" TEXT,
    "category" TEXT,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "effectiveTo" TIMESTAMP(3),
    "currency" TEXT NOT NULL,
    "terms" JSONB NOT NULL,
    "evidenceId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "approvedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyCommissionContract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyCommissionComponent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "componentKey" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "expectedAmount" DECIMAL(16,2) NOT NULL,
    "snapshot" JSONB NOT NULL,
    "claimEligible" BOOLEAN NOT NULL DEFAULT false,
    "recognitionState" TEXT NOT NULL DEFAULT 'FORECAST',
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyCommissionComponent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyCommissionClaim" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "issueDate" TIMESTAMP(3) NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "reason" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyCommissionClaim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyCommissionClaimLine" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "claimId" TEXT NOT NULL,
    "componentId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "approvedAmount" DECIMAL(16,2),
    "snapshot" JSONB NOT NULL,

    CONSTRAINT "CompanyCommissionClaimLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyReceipt" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "universityId" TEXT,
    "applicationId" TEXT,
    "currency" TEXT NOT NULL,
    "grossAmount" DECIMAL(16,2) NOT NULL,
    "bankCharges" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "withholding" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "accountId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "evidenceId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "reconciledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyReceiptAllocation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "receiptId" TEXT NOT NULL,
    "claimId" TEXT NOT NULL,
    "claimLineId" TEXT NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "operationKey" TEXT NOT NULL,

    CONSTRAINT "CompanyReceiptAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyExpense" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "applicationId" TEXT,
    "universityId" TEXT,
    "currency" TEXT NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "classification" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "payee" TEXT NOT NULL,
    "incurredAt" TIMESTAMP(3) NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "evidenceId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "sourceKey" TEXT,
    "policySnapshot" JSONB,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyExpense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyExpenseTemplate" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "cadence" TEXT NOT NULL,
    "template" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,

    CONSTRAINT "CompanyExpenseTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinanceLegacyMapping" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "sourceHash" TEXT NOT NULL,
    "journalId" TEXT,
    "status" TEXT NOT NULL,
    "explanation" TEXT NOT NULL,
    "reviewedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinanceLegacyMapping_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FinanceOperation_tenantId_key_key" ON "FinanceOperation"("tenantId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "FinanceJournal_reversalOfId_key" ON "FinanceJournal"("reversalOfId");

-- CreateIndex
CREATE INDEX "FinanceJournal_tenantId_currency_effectiveAt_idx" ON "FinanceJournal"("tenantId", "currency", "effectiveAt");

-- CreateIndex
CREATE UNIQUE INDEX "FinanceJournal_tenantId_sourceKey_key" ON "FinanceJournal"("tenantId", "sourceKey");

-- CreateIndex
CREATE INDEX "FinanceJournalLine_tenantId_account_idx" ON "FinanceJournalLine"("tenantId", "account");

-- CreateIndex
CREATE INDEX "FinanceJournalLine_tenantId_applicationId_idx" ON "FinanceJournalLine"("tenantId", "applicationId");

-- CreateIndex
CREATE INDEX "FinanceJournalLine_componentId_idx" ON "FinanceJournalLine"("componentId");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyCashAccount_destinationAccountId_key" ON "CompanyCashAccount"("destinationAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyCashAccount_tenantId_name_currency_key" ON "CompanyCashAccount"("tenantId", "name", "currency");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyCommissionContract_tenantId_universityId_name_versio_key" ON "CompanyCommissionContract"("tenantId", "universityId", "name", "version");

-- CreateIndex
CREATE INDEX "CompanyCommissionComponent_tenantId_universityId_idx" ON "CompanyCommissionComponent"("tenantId", "universityId");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyCommissionComponent_tenantId_applicationId_contractI_key" ON "CompanyCommissionComponent"("tenantId", "applicationId", "contractId", "componentKey");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyCommissionClaim_tenantId_reference_key" ON "CompanyCommissionClaim"("tenantId", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyCommissionClaimLine_componentId_key" ON "CompanyCommissionClaimLine"("componentId");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyReceipt_tenantId_accountId_reference_key" ON "CompanyReceipt"("tenantId", "accountId", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyReceiptAllocation_receiptId_claimLineId_operationKey_key" ON "CompanyReceiptAllocation"("receiptId", "claimLineId", "operationKey");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyExpense_sourceKey_key" ON "CompanyExpense"("sourceKey");

-- CreateIndex
CREATE UNIQUE INDEX "FinanceLegacyMapping_tenantId_sourceType_sourceId_key" ON "FinanceLegacyMapping"("tenantId", "sourceType", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_claimId_key" ON "Invoice"("claimId");

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinanceJournalLine" ADD CONSTRAINT "FinanceJournalLine_journalId_fkey" FOREIGN KEY ("journalId") REFERENCES "FinanceJournal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyCommissionClaimLine" ADD CONSTRAINT "CompanyCommissionClaimLine_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "CompanyCommissionClaim"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyReceiptAllocation" ADD CONSTRAINT "CompanyReceiptAllocation_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "CompanyReceipt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "FinanceJournalLine" ADD CONSTRAINT "positive_single_side" CHECK (("debit" > 0 AND "credit" = 0) OR ("credit" > 0 AND "debit" = 0));
ALTER TABLE "FinanceJournal" ADD CONSTRAINT "supported_journal_currency" CHECK ("currency" IN ('MYR','BDT'));
CREATE FUNCTION mashroute_check_journal_balance() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE journal_id text; journal_tenant text; total numeric; line_count integer;
BEGIN
  journal_id := COALESCE(NEW."journalId", OLD."journalId");
  SELECT "tenantId" INTO journal_tenant FROM "FinanceJournal" WHERE id = journal_id;
  IF journal_tenant IS NULL THEN RETURN NULL; END IF;
  SELECT COALESCE(SUM(debit-credit),0),count(*) INTO total,line_count FROM "FinanceJournalLine" WHERE "journalId"=journal_id;
  IF total <> 0 OR line_count < 2 OR EXISTS (SELECT 1 FROM "FinanceJournalLine" WHERE "journalId"=journal_id AND "tenantId"<>journal_tenant) THEN RAISE EXCEPTION 'Unbalanced or cross-tenant finance journal'; END IF;
  RETURN NULL;
END; $$;
CREATE CONSTRAINT TRIGGER "finance_journal_balance" AFTER INSERT OR UPDATE OR DELETE ON "FinanceJournalLine" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION mashroute_check_journal_balance();
