BEGIN;
-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AgentCommissionStatus" ADD VALUE 'ON_HOLD';
ALTER TYPE "AgentCommissionStatus" ADD VALUE 'REVERSED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "EarningStatus" ADD VALUE 'SCHEDULED';
ALTER TYPE "EarningStatus" ADD VALUE 'ON_HOLD';
ALTER TYPE "EarningStatus" ADD VALUE 'REJECTED';
ALTER TYPE "EarningStatus" ADD VALUE 'REVERSED';

-- CreateTable
CREATE TABLE "EntitlementRule" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "programmeId" TEXT,
    "recipientType" TEXT NOT NULL,
    "calculationType" TEXT NOT NULL,
    "basisName" TEXT NOT NULL,
    "rate" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "milestone" TEXT NOT NULL,
    "scopeKey" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "maintainedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EntitlementRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EntitlementRule_tenantId_universityId_idx" ON "EntitlementRule"("tenantId", "universityId");

-- CreateIndex
CREATE UNIQUE INDEX "EntitlementRule_tenantId_scopeKey_version_key" ON "EntitlementRule"("tenantId", "scopeKey", "version");


COMMIT;
