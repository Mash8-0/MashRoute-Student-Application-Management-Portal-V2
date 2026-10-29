BEGIN;
-- AlterTable
ALTER TABLE "FinanceMovement" ADD COLUMN     "reversesMovementId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "FinanceMovement_reversesMovementId_key" ON "FinanceMovement"("reversesMovementId");


COMMIT;
