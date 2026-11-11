-- Additive controls; existing journals and applied migrations remain unchanged.
CREATE TABLE "FinancePolicy" (
  "tenantId" TEXT NOT NULL,
  "thresholds" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "updatedById" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FinancePolicy_pkey" PRIMARY KEY ("tenantId"),
  CONSTRAINT "FinancePolicy_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE "FinancePermission" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "grantedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinancePermission_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FinancePermission_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "FinancePermission_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "FinancePermission_action_check" CHECK ("action" IN ('READ','RECORD','APPROVE','PAY','REVERSE'))
);
CREATE UNIQUE INDEX "FinancePermission_tenantId_userId_action_key" ON "FinancePermission"("tenantId", "userId", "action");
CREATE TABLE "FinanceApproval" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "payloadHash" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "requestedById" TEXT NOT NULL,
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reason" TEXT,
  "result" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FinanceApproval_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FinanceApproval_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "FinanceApproval_status_check" CHECK ("status" IN ('PENDING','EXECUTED','REJECTED'))
);
CREATE INDEX "FinanceApproval_tenantId_status_createdAt_idx" ON "FinanceApproval"("tenantId", "status", "createdAt");
CREATE TABLE "FinancePeriodLock" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "currency" TEXT NOT NULL,
  "lockedThrough" TIMESTAMP(3) NOT NULL,
  "lockedById" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinancePeriodLock_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FinancePeriodLock_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "FinancePeriodLock_currency_check" CHECK ("currency" IN ('MYR','BDT'))
);
CREATE UNIQUE INDEX "FinancePeriodLock_tenantId_currency_key" ON "FinancePeriodLock"("tenantId", "currency");
