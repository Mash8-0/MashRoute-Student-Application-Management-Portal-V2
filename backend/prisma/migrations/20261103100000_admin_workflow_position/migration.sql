-- Keep the current workflow position separate from historical documents and payments.
ALTER TABLE "Application" ADD COLUMN "workflowStage" TEXT;
