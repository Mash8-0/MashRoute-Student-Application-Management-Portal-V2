BEGIN;
-- Reuse the review ledger for master-profile reviews. NULL applicationId never
-- satisfies the separate per-application acceptance gate.
ALTER TABLE "ApplicationDocumentReview" ALTER COLUMN "applicationId" DROP NOT NULL;
COMMIT;
