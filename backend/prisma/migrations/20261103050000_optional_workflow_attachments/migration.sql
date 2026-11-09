-- Status confirmations may be recorded without an extra attachment or reference.
-- Existing submission records and document links are retained.
ALTER TABLE "SubmissionVersion" ALTER COLUMN "reference" DROP NOT NULL;
ALTER TABLE "SubmissionVersion" ALTER COLUMN "evidenceDocumentId" DROP NOT NULL;
