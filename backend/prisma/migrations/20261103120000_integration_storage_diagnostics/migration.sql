-- AlterTable
ALTER TABLE "NotificationDelivery" ADD COLUMN     "firstAttemptAt" TIMESTAMP(3),
ADD COLUMN     "senderSnapshot" JSONB,
ADD COLUMN     "statusEventAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "IntegrationDiagnostic" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "category" TEXT,
    "message" TEXT NOT NULL,
    "configurationHash" TEXT NOT NULL,
    "details" JSONB NOT NULL,
    "checkedById" TEXT NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSuccessfulAt" TIMESTAMP(3),

    CONSTRAINT "IntegrationDiagnostic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StorageAsset" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "studentId" TEXT,
    "applicationId" TEXT,
    "originalUrl" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'LOCAL',
    "syncStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "localPath" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "checksum" TEXT NOT NULL,
    "driveFileId" TEXT,
    "driveFolderId" TEXT,
    "category" TEXT NOT NULL,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "syncLeaseUntil" TIMESTAMP(3),
    "syncedAt" TIMESTAMP(3),
    "retentionUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StorageAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StorageFolder" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT,
    "driveFolderId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StorageFolder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailProviderEvent" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "appliedAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailProviderEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StorageAsset_originalUrl_key" ON "StorageAsset"("originalUrl");

-- CreateIndex
CREATE UNIQUE INDEX "StorageAsset_driveFileId_key" ON "StorageAsset"("driveFileId");

-- CreateIndex
CREATE INDEX "StorageAsset_tenantId_syncStatus_idx" ON "StorageAsset"("tenantId", "syncStatus");

-- CreateIndex
CREATE INDEX "StorageAsset_syncStatus_syncLeaseUntil_idx" ON "StorageAsset"("syncStatus", "syncLeaseUntil");

-- CreateIndex
CREATE UNIQUE INDEX "StorageFolder_driveFolderId_key" ON "StorageFolder"("driveFolderId");

-- CreateIndex
CREATE INDEX "StorageFolder_tenantId_studentId_idx" ON "StorageFolder"("tenantId", "studentId");

-- CreateIndex
CREATE INDEX "EmailProviderEvent_providerId_occurredAt_idx" ON "EmailProviderEvent"("providerId", "occurredAt");

