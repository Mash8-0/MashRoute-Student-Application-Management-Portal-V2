-- Revenue & Earnings layer. Purely additive: two new tables plus one new
-- defaulted column on Agent. No existing table is altered destructively and
-- no historical data is backfilled by this migration.
ALTER TABLE "Agent" ADD COLUMN "agentCategory" TEXT NOT NULL DEFAULT 'STANDARD';

CREATE TYPE "RevenueSourceType" AS ENUM ('PAYMENT', 'EMGS_TRANSACTION', 'SECTION_TRANSACTION');
CREATE TYPE "RevenuePaymentCategory" AS ENUM ('EMGS', 'REGISTRATION', 'ADMINISTRATION', 'SECURITY_BOND', 'TUITION', 'SST', 'ACCOMMODATION', 'AIRPORT_PICKUP', 'VISA_PROCESSING', 'SERVICE_CHARGE', 'OTHER');
CREATE TYPE "CompanyRevenueCategory" AS ENUM ('UNIVERSITY_COMMISSION', 'SERVICE_CHARGE', 'PROCESSING_FEE', 'APPLICATION_FEE', 'CONSULTATION_FEE', 'ACCOMMODATION_MARGIN', 'AIRPORT_PICKUP_MARGIN', 'OTHER_INCOME');
CREATE TYPE "RevenueStatus" AS ENUM ('PENDING', 'CONFIRMED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'ADJUSTED', 'REFUNDED', 'CANCELLED');
CREATE TYPE "EarningStatus" AS ENUM ('PENDING', 'ELIGIBLE', 'APPROVED', 'PAID', 'CANCELLED');

CREATE TABLE "RevenueEntry" (
  "id" TEXT NOT NULL, "tenantId" TEXT NOT NULL, "studentId" TEXT NOT NULL, "applicationId" TEXT, "universityId" TEXT,
  "sourceType" "RevenueSourceType" NOT NULL, "sourceId" TEXT NOT NULL,
  "paymentCategory" "RevenuePaymentCategory" NOT NULL DEFAULT 'OTHER',
  "companyRevenueCategory" "CompanyRevenueCategory" NOT NULL DEFAULT 'OTHER_INCOME',
  "description" TEXT, "currency" TEXT NOT NULL DEFAULT 'MYR',
  "amountReceived" DECIMAL(12,2) NOT NULL, "universityPayable" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "directCost" DECIMAL(12,2) NOT NULL DEFAULT 0, "grossRevenue" DECIMAL(12,2) NOT NULL,
  "agentId" TEXT, "agentCommission" DECIMAL(12,2) NOT NULL DEFAULT 0, "agentCommissionId" TEXT,
  "staffId" TEXT, "staffIncentive" DECIMAL(12,2) NOT NULL DEFAULT 0, "staffIncentiveId" TEXT,
  "otherExpense" DECIMAL(12,2) NOT NULL DEFAULT 0, "refundAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "netRevenue" DECIMAL(12,2) NOT NULL, "status" "RevenueStatus" NOT NULL DEFAULT 'CONFIRMED',
  "paymentDate" TIMESTAMP(3) NOT NULL, "revenueDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdByUserId" TEXT NOT NULL, "updatedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RevenueEntry_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RevenueEntry_sourceType_sourceId_key" ON "RevenueEntry"("sourceType", "sourceId");
CREATE UNIQUE INDEX "RevenueEntry_agentCommissionId_key" ON "RevenueEntry"("agentCommissionId");
CREATE UNIQUE INDEX "RevenueEntry_staffIncentiveId_key" ON "RevenueEntry"("staffIncentiveId");
CREATE INDEX "RevenueEntry_tenantId_revenueDate_idx" ON "RevenueEntry"("tenantId", "revenueDate");
CREATE INDEX "RevenueEntry_tenantId_universityId_idx" ON "RevenueEntry"("tenantId", "universityId");
CREATE INDEX "RevenueEntry_tenantId_agentId_idx" ON "RevenueEntry"("tenantId", "agentId");
CREATE INDEX "RevenueEntry_tenantId_staffId_idx" ON "RevenueEntry"("tenantId", "staffId");
CREATE INDEX "RevenueEntry_tenantId_status_idx" ON "RevenueEntry"("tenantId", "status");
CREATE INDEX "RevenueEntry_tenantId_studentId_idx" ON "RevenueEntry"("tenantId", "studentId");
CREATE INDEX "RevenueEntry_applicationId_idx" ON "RevenueEntry"("applicationId");

CREATE TABLE "StaffIncentive" (
  "id" TEXT NOT NULL, "tenantId" TEXT NOT NULL, "staffUserId" TEXT NOT NULL, "studentId" TEXT NOT NULL,
  "applicationId" TEXT, "universityId" TEXT, "revenueEntryId" TEXT,
  "currency" TEXT NOT NULL DEFAULT 'MYR', "incentiveAmount" DECIMAL(12,2) NOT NULL,
  "status" "EarningStatus" NOT NULL DEFAULT 'PENDING', "eligibilityMilestone" TEXT,
  "approvedByUserId" TEXT, "paidAt" TIMESTAMP(3), "paymentReference" TEXT, "internalNotes" TEXT,
  "createdByUserId" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StaffIncentive_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StaffIncentive_revenueEntryId_key" ON "StaffIncentive"("revenueEntryId");
CREATE INDEX "StaffIncentive_tenantId_staffUserId_status_idx" ON "StaffIncentive"("tenantId", "staffUserId", "status");
CREATE INDEX "StaffIncentive_tenantId_status_idx" ON "StaffIncentive"("tenantId", "status");
CREATE INDEX "StaffIncentive_applicationId_idx" ON "StaffIncentive"("applicationId");
