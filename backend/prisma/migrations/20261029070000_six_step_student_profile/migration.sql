BEGIN;
-- CreateEnum
CREATE TYPE "CompanyRelationship" AS ENUM ('STAFF', 'AGENT', 'REFERRAL_PARTNER', 'PARTNER');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DocumentType" ADD VALUE 'HEALTH_DECLARATION';
ALTER TYPE "DocumentType" ADD VALUE 'STATEMENT_OF_PURPOSE';
ALTER TYPE "DocumentType" ADD VALUE 'UNIVERSITY_APPLICATION_FORM';
ALTER TYPE "DocumentType" ADD VALUE 'SIGNED_OFFER_LETTER';
ALTER TYPE "DocumentType" ADD VALUE 'UNIVERSITY_RELEVANT_FORM';

-- AlterTable
ALTER TABLE "Student" ADD COLUMN     "addressLinks" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "addresses" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "companyRelationship" "CompanyRelationship",
ADD COLUMN     "creationKey" TEXT,
ADD COLUMN     "givenName" TEXT,
ADD COLUMN     "guardianContact" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "legacyProfile" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "nationalityCode" TEXT,
ADD COLUMN     "profileCompletedAt" TIMESTAMP(3),
ADD COLUMN     "selectedEnglishAttemptId" TEXT,
ADD COLUMN     "surname" TEXT;
UPDATE "Student" SET "legacyProfile" = jsonb_build_object('dateOfBirthTimestamp', "dateOfBirth") WHERE "dateOfBirth" IS NOT NULL;
ALTER TABLE "Student" ALTER COLUMN "dateOfBirth" SET DATA TYPE DATE USING "dateOfBirth"::date;

-- AlterTable
ALTER TABLE "Document" ADD COLUMN     "englishAttemptId" TEXT,
ADD COLUMN     "qualificationId" TEXT,
ADD COLUMN     "title" TEXT,
ADD COLUMN     "uploadKey" TEXT;

-- AlterTable
ALTER TABLE "Qualification" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "countryCode" TEXT,
ADD COLUMN     "legacyData" JSONB,
ADD COLUMN     "requestKey" TEXT;

-- AlterTable
ALTER TABLE "EnglishAttempt" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "legacyData" JSONB,
ADD COLUMN     "publishedAt" DATE,
ADD COLUMN     "requestKey" TEXT,
ADD COLUMN     "scoreScale" TEXT,
ADD COLUMN     "testMode" TEXT;
UPDATE "EnglishAttempt" SET "legacyData" = jsonb_build_object('expiresAtTimestamp', "expiresAt") WHERE "expiresAt" IS NOT NULL;
ALTER TABLE "EnglishAttempt" ALTER COLUMN "expiresAt" SET DATA TYPE DATE USING "expiresAt"::date;

-- CreateIndex
CREATE UNIQUE INDEX "Student_creationKey_key" ON "Student"("creationKey");

-- CreateIndex
CREATE UNIQUE INDEX "Document_uploadKey_key" ON "Document"("uploadKey");

-- CreateIndex
CREATE UNIQUE INDEX "Qualification_requestKey_key" ON "Qualification"("requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "EnglishAttempt_requestKey_key" ON "EnglishAttempt"("requestKey");

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_qualificationId_fkey" FOREIGN KEY ("qualificationId") REFERENCES "Qualification"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_englishAttemptId_fkey" FOREIGN KEY ("englishAttemptId") REFERENCES "EnglishAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


COMMIT;
