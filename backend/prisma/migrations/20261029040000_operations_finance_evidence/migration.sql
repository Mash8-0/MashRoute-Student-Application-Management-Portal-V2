BEGIN;
-- AlterTable
ALTER TABLE "Application" ADD COLUMN     "emgsSubmission" JSONB,
ADD COLUMN     "registrationRecord" JSONB;

-- CreateTable
CREATE TABLE "FinanceEvidence" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinanceEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FinanceEvidence_tenantId_idx" ON "FinanceEvidence"("tenantId");


COMMIT;
