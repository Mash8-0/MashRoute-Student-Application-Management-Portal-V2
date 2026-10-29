BEGIN;
-- Refuse unreviewed rounding/overflow of legacy floating-point commissions.
DO $$
DECLARE field_name text; unsafe boolean;
BEGIN
  FOREACH field_name IN ARRAY ARRAY['grossCommission','agentCommission','tenantCommission','bonusAmount'] LOOP
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM "AgentCommission" WHERE %1$I::text IN (''NaN'',''Infinity'',''-Infinity'') OR abs(%1$I) >= 10000000000 OR abs(%1$I::numeric - round(%1$I::numeric,2)) > 0.000001)',field_name) INTO unsafe;
    IF unsafe THEN RAISE EXCEPTION 'Reconcile AgentCommission.% before decimal conversion',field_name; END IF;
  END LOOP;
END $$;

-- AlterTable
ALTER TABLE "Student" ADD COLUMN     "passportHistory" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "profile" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "AgentCommission" ADD COLUMN     "attributionSnapshot" JSONB,
ADD COLUMN     "calculationSnapshot" JSONB,
ADD COLUMN     "payoutMovementId" TEXT,
ALTER COLUMN "grossCommission" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "agentCommission" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "tenantCommission" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "bonusAmount" SET DATA TYPE DECIMAL(12,2);

-- AlterTable
ALTER TABLE "Application" ADD COLUMN     "admissionStage" TEXT NOT NULL DEFAULT 'DRAFT',
ADD COLUMN     "admissionVersion" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "englishAttemptIds" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "offerConditions" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "qualificationIds" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "requirementVersionId" TEXT;

-- AlterTable
ALTER TABLE "Document" ADD COLUMN     "previousDocumentId" TEXT,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "PaymentWorkflowTask" ADD COLUMN     "description" TEXT,
ADD COLUMN     "dueAt" TIMESTAMP(3),
ADD COLUMN     "evidence" TEXT,
ADD COLUMN     "history" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "ownerId" TEXT,
ADD COLUMN     "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "studentId" TEXT,
ALTER COLUMN "applicationId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "StaffIncentive" ADD COLUMN     "attributionSnapshot" JSONB,
ADD COLUMN     "calculationSnapshot" JSONB,
ADD COLUMN     "payoutMovementId" TEXT;

-- CreateTable
CREATE TABLE "Qualification" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "legacyKey" TEXT,
    "level" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "institution" TEXT,
    "awardingBody" TEXT,
    "country" TEXT,
    "fieldOfStudy" TEXT,
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "completionYear" INTEGER,
    "resultType" TEXT,
    "result" TEXT,
    "gradingScale" TEXT,
    "status" TEXT NOT NULL DEFAULT 'COMPLETED',
    "documentIds" JSONB NOT NULL DEFAULT '[]',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Qualification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EnglishAttempt" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "legacyKey" TEXT,
    "testType" TEXT NOT NULL,
    "reference" TEXT,
    "testedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "overallScore" TEXT,
    "componentScores" JSONB,
    "status" TEXT NOT NULL DEFAULT 'COMPLETED',
    "documentIds" JSONB NOT NULL DEFAULT '[]',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EnglishAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequirementVersion" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "campusId" TEXT,
    "programmeId" TEXT,
    "intakeId" TEXT,
    "version" INTEGER NOT NULL,
    "scopeKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "rules" JSONB NOT NULL,
    "maintainedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RequirementVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubmissionVersion" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "declaration" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "evidenceDocumentId" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL,
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubmissionVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicationDocumentReview" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'UNDER_REVIEW',
    "reason" TEXT,
    "reviewerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApplicationDocumentReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "applicationId" TEXT,
    "eventKey" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationDelivery" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "providerId" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebhookReceipt" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebhookReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkerLease" (
    "id" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkerLease_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunicationConsent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "recipientType" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "categories" JSONB NOT NULL,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "source" TEXT NOT NULL,
    "recordedById" TEXT NOT NULL,
    "optedOutAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommunicationConsent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinanceMovement" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "applicationId" TEXT,
    "entitlementId" TEXT,
    "kind" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "evidenceDocumentId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "verifiedById" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinanceMovement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Qualification_legacyKey_key" ON "Qualification"("legacyKey");

-- CreateIndex
CREATE INDEX "Qualification_tenantId_studentId_idx" ON "Qualification"("tenantId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "EnglishAttempt_legacyKey_key" ON "EnglishAttempt"("legacyKey");

-- CreateIndex
CREATE INDEX "EnglishAttempt_tenantId_studentId_idx" ON "EnglishAttempt"("tenantId", "studentId");

-- CreateIndex
CREATE INDEX "RequirementVersion_tenantId_universityId_idx" ON "RequirementVersion"("tenantId", "universityId");

-- CreateIndex
CREATE UNIQUE INDEX "RequirementVersion_tenantId_scopeKey_version_key" ON "RequirementVersion"("tenantId", "scopeKey", "version");

-- CreateIndex
CREATE INDEX "SubmissionVersion_tenantId_applicationId_idx" ON "SubmissionVersion"("tenantId", "applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "SubmissionVersion_applicationId_version_key" ON "SubmissionVersion"("applicationId", "version");

-- CreateIndex
CREATE INDEX "ApplicationDocumentReview_tenantId_applicationId_documentId_idx" ON "ApplicationDocumentReview"("tenantId", "applicationId", "documentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationEvent_eventKey_key" ON "NotificationEvent"("eventKey");

-- CreateIndex
CREATE INDEX "NotificationEvent_status_availableAt_idx" ON "NotificationEvent"("status", "availableAt");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationDelivery_providerId_key" ON "NotificationDelivery"("providerId");

-- CreateIndex
CREATE INDEX "NotificationDelivery_tenantId_recipientId_idx" ON "NotificationDelivery"("tenantId", "recipientId");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationDelivery_eventId_recipientId_channel_key" ON "NotificationDelivery"("eventId", "recipientId", "channel");

-- CreateIndex
CREATE UNIQUE INDEX "CommunicationConsent_tenantId_recipientId_channel_key" ON "CommunicationConsent"("tenantId", "recipientId", "channel");

-- CreateIndex
CREATE INDEX "FinanceMovement_tenantId_currency_kind_idx" ON "FinanceMovement"("tenantId", "currency", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "FinanceMovement_tenantId_kind_reference_key" ON "FinanceMovement"("tenantId", "kind", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "Document_previousDocumentId_key" ON "Document"("previousDocumentId");

-- AddForeignKey
ALTER TABLE "Qualification" ADD CONSTRAINT "Qualification_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnglishAttempt" ADD CONSTRAINT "EnglishAttempt_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubmissionVersion" ADD CONSTRAINT "SubmissionVersion_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationDocumentReview" ADD CONSTRAINT "ApplicationDocumentReview_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationDocumentReview" ADD CONSTRAINT "ApplicationDocumentReview_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


COMMIT;
