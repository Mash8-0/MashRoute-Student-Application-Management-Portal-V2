#!/usr/bin/env node
// Read-only, consistent snapshot. Run against an authorized staging restore; never repairs data.
require('dotenv').config();
const prisma = require('../src/config/database');
const checks = {
  missingTenantLinks: `SELECT 'Student' AS model, s.id FROM "Student" s LEFT JOIN "Tenant" t ON t.id=s."tenantId" WHERE t.id IS NULL UNION ALL SELECT 'Application', a.id FROM "Application" a LEFT JOIN "Tenant" t ON t.id=a."tenantId" WHERE t.id IS NULL`,
  mismatchedAdmissions: `SELECT a.id FROM "Application" a JOIN "Student" s ON s.id=a."studentId" WHERE a."tenantId" <> s."tenantId"`,
  mismatchedDocuments: `SELECT d.id FROM "Document" d JOIN "Student" s ON s.id=d."studentId" LEFT JOIN "Application" a ON a.id=d."applicationId" WHERE d."tenantId"<>s."tenantId" OR (a.id IS NOT NULL AND (a."tenantId"<>d."tenantId" OR a."studentId"<>d."studentId"))`,
  unbalancedJournals: `SELECT j.id,j."tenantId",j.currency,COALESCE(SUM(l.debit-l.credit),0)::text AS difference FROM "FinanceJournal" j LEFT JOIN "FinanceJournalLine" l ON l."journalId"=j.id GROUP BY j.id HAVING COALESCE(SUM(l.debit-l.credit),0)<>0 OR COUNT(l.id)=0`,
  mismatchedJournalTenants: `SELECT l.id FROM "FinanceJournalLine" l JOIN "FinanceJournal" j ON j.id=l."journalId" WHERE l."tenantId"<>j."tenantId"`,
  duplicateAllocationCandidates: `SELECT "tenantId","proofHash",currency,amount::text,COUNT(*)::int AS candidates FROM "PaymentSectionTransaction" WHERE "proofHash" IS NOT NULL AND status='VERIFIED' GROUP BY "tenantId","proofHash",currency,amount HAVING COUNT(*)>1`,
  overallocatedPayments: `SELECT p.id,p.amount::text,COALESCE(SUM(a.amount),0)::text AS allocated FROM "PaymentSectionTransaction" p LEFT JOIN "PaymentSectionAllocation" a ON a."transactionId"=p.id WHERE p.status='VERIFIED' GROUP BY p.id HAVING COALESCE(SUM(a.amount),0)>p.amount`,
  mismatchedAllocations: `SELECT a.id FROM "PaymentSectionAllocation" a JOIN "PaymentSectionTransaction" p ON p.id=a."transactionId" JOIN "PaymentFeeLine" f ON f.id=a."feeLineId" WHERE a."tenantId"<>p."tenantId" OR a."tenantId"<>f."tenantId" OR p."sectionId"<>f."sectionId"`,
  unownedStorage: `SELECT id,"syncStatus" FROM "StorageAsset" WHERE "tenantId" IS NULL`,
  orphanStorageTenants: `SELECT s.id FROM "StorageAsset" s LEFT JOIN "Tenant" t ON t.id=s."tenantId" WHERE s."tenantId" IS NOT NULL AND t.id IS NULL`,
  duplicateLegacyMappings: `SELECT "tenantId","sourceType","sourceId",COUNT(*)::int FROM "FinanceLegacyMapping" GROUP BY "tenantId","sourceType","sourceId" HAVING COUNT(*)>1`,
  accountBalances: `SELECT j."tenantId",j.currency,l.account,SUM(l.debit)::text AS debit,SUM(l.credit)::text AS credit,SUM(l.debit-l.credit)::text AS balance FROM "FinanceJournalLine" l JOIN "FinanceJournal" j ON j.id=l."journalId" GROUP BY j."tenantId",j.currency,l.account ORDER BY j."tenantId",j.currency,l.account`,
  paymentTotals: `SELECT "tenantId",currency,status,"destinationType",COUNT(*)::int AS count,SUM(amount)::text AS amount FROM "PaymentSectionTransaction" GROUP BY "tenantId",currency,status,"destinationType" ORDER BY "tenantId",currency,status,"destinationType"`,
  invoiceTotals: `SELECT "tenantId",currency,status,COUNT(*)::int AS count,SUM("grandTotal")::text AS total FROM "Invoice" GROUP BY "tenantId",currency,status ORDER BY "tenantId",currency,status`,
};
async function snapshot(db = prisma) {
  return db.$transaction(async tx => {
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    const result = { mode:'READ_ONLY',capturedAt:new Date().toISOString(),databaseKind:'Operator must identify synthetic versus authorized staging evidence',checks:{},counts:{} };
    for (const name of ['tenant','user','student','application','document','invoice','financeJournal','financeJournalLine','financeLegacyMapping','storageAsset']) result.counts[name] = await tx[name].count();
    for (const [name,sql] of Object.entries(checks)) result.checks[name] = await tx.$queryRawUnsafe(sql);
    return result;
  },{isolationLevel:'RepeatableRead',timeout:60000});
}
if (require.main === module) {
  if (process.argv.includes('--sql')) { for (const [name,sql] of Object.entries(checks)) console.log(`-- ${name}\n${sql};\n`); }
  else snapshot().then(result => console.log(JSON.stringify(result,null,2))).catch(error => { console.error('Read-only integrity audit failed:',error.message);process.exitCode=1; }).finally(()=>prisma.$disconnect());
}
module.exports={checks,snapshot};
