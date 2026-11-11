const prisma = require('../../config/database');
const { toCents, fromCents, nonNegative } = require('./revenue.money');
const emgsPaymentService = require('../payments/emgsPayment.service');
const studentPaymentService = require('../payments/studentPayment.service');
const paymentService = require('../payments/payment.service');

const PAYMENT_CATEGORIES = ['EMGS', 'REGISTRATION', 'ADMINISTRATION', 'SECURITY_BOND', 'TUITION', 'SST', 'ACCOMMODATION', 'AIRPORT_PICKUP', 'VISA_PROCESSING', 'SERVICE_CHARGE', 'OTHER'];
const COMPANY_REVENUE_CATEGORIES = ['UNIVERSITY_COMMISSION', 'SERVICE_CHARGE', 'PROCESSING_FEE', 'APPLICATION_FEE', 'CONSULTATION_FEE', 'ACCOMMODATION_MARGIN', 'AIRPORT_PICKUP_MARGIN', 'OTHER_INCOME'];
const REVENUE_STATUSES = ['PENDING', 'CONFIRMED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'ADJUSTED', 'REFUNDED', 'CANCELLED'];
const FEE_CODE_TO_CATEGORY = {
  REGISTRATION_FEE: 'REGISTRATION', ADMINISTRATION_FEE: 'ADMINISTRATION', SECURITY_BOND: 'SECURITY_BOND', TUITION_FEE: 'TUITION',
  ACCOMMODATION: 'ACCOMMODATION', AIR_TICKET: 'AIRPORT_PICKUP', AIRPORT_PICKUP: 'AIRPORT_PICKUP',
  MEDICAL_INSURANCE: 'OTHER', VISA_EVISA: 'VISA_PROCESSING', CUSTOM_OTHER: 'OTHER',
};

function roundDivide(numerator, denominator) {
  return (numerator + denominator / 2n) / denominator;
}

function percentToBasisPoints(percent) {
  return nonNegative(toCents(percent, 'percentage'), 'percentage');
}

function computeEarningFromRate(rate, grossRevenueCents) {
  if (!rate) return 0n;
  if (rate.type === 'PERCENTAGE') return roundDivide(grossRevenueCents * percentToBasisPoints(rate.amount), 10000n);
  return toCents(rate.amount, 'commission rate');
}

// Pure formula (no DB access) — the one place gross/net revenue is computed.
// Gross Revenue = Amount Received - University Payable - Direct Cost
// Net Revenue   = Gross Revenue - Agent Commission - Staff Incentive - Other Expense - Refund
function computeBreakdown({ amountReceived, universityPayable = 0, directCost = 0, agentCommission = 0, staffIncentive = 0, otherExpense = 0, refundAmount = 0, acknowledgeLoss = false }) {
  const amountReceivedCents = nonNegative(toCents(amountReceived, 'amount received'), 'amount received');
  const universityPayableCents = nonNegative(toCents(universityPayable, 'university payable'), 'university payable');
  const directCostCents = nonNegative(toCents(directCost, 'direct cost'), 'direct cost');
  const agentCommissionCents = nonNegative(toCents(agentCommission, 'agent commission'), 'agent commission');
  const staffIncentiveCents = nonNegative(toCents(staffIncentive, 'staff incentive'), 'staff incentive');
  const otherExpenseCents = nonNegative(toCents(otherExpense, 'other expenses'), 'other expenses');
  const refundCents = nonNegative(toCents(refundAmount, 'refund amount'), 'refund amount');

  const grossRevenueCents = amountReceivedCents - universityPayableCents - directCostCents;
  if (grossRevenueCents < 0n && !acknowledgeLoss) throw { statusCode: 400, message: 'University payable + direct cost cannot exceed amount received unless explicitly acknowledged as a loss (acknowledgeLoss)' };

  const netRevenueCents = grossRevenueCents - agentCommissionCents - staffIncentiveCents - otherExpenseCents - refundCents;
  if (netRevenueCents < 0n && !acknowledgeLoss) throw { statusCode: 400, message: 'Commission, incentive, expenses and refunds exceed gross revenue unless explicitly acknowledged as a loss (acknowledgeLoss)' };

  return {
    amountReceived: fromCents(amountReceivedCents), universityPayable: fromCents(universityPayableCents), directCost: fromCents(directCostCents),
    companyRevenue: fromCents(amountReceivedCents-universityPayableCents), grossProfit: fromCents(grossRevenueCents),
    grossRevenue: fromCents(grossRevenueCents), agentCommission: fromCents(agentCommissionCents), staffIncentive: fromCents(staffIncentiveCents),
    otherExpense: fromCents(otherExpenseCents), refundAmount: fromCents(refundCents), netRevenue: fromCents(netRevenueCents),
    isLoss: grossRevenueCents < 0n || netRevenueCents < 0n,
    cents: { amountReceivedCents, universityPayableCents, directCostCents, grossRevenueCents, agentCommissionCents, staffIncentiveCents, otherExpenseCents, refundCents, netRevenueCents },
  };
}

async function audit(tx, data) {
  return tx.financialAuditLog.create({ data });
}

function sanitizeForAudit(entry) {
  if (!entry) return entry;
  const { id, tenantId, sourceType, sourceId, amountReceived, universityPayable, directCost, grossRevenue, agentCommission, staffIncentive, otherExpense, refundAmount, netRevenue, status } = entry;
  return { id, tenantId, sourceType, sourceId, amountReceived: String(amountReceived), universityPayable: String(universityPayable), directCost: String(directCost), grossRevenue: String(grossRevenue), agentCommission: String(agentCommission), staffIncentive: String(staffIncentive), otherExpense: String(otherExpense), refundAmount: String(refundAmount), netRevenue: String(netRevenue), status };
}

// ─── Source resolution ───────────────────────────────────────────────────────
// Normalizes a verified/paid record from any of the three existing payment
// systems into the shape recordRevenue() needs. This is the only place that
// needs to know about all three systems.
async function resolveSource(tenantId, sourceType, sourceId, requireFinalStatus = true, db = prisma) {
  if (typeof sourceId !== 'string' || !sourceId.trim()) throw { statusCode: 400, message: 'A revenue source ID is required' };
  if (sourceType === 'PAYMENT') {
    const row = await db.payment.findFirst({ where: { id: sourceId, tenantId } });
    if (!row) throw { statusCode: 404, message: 'Payment not found' };
    if (requireFinalStatus && row.status !== 'PAID') throw { statusCode: 409, message: 'Payment must be marked paid before recording revenue' };
    const application = row.applicationId ? await db.application.findFirst({ where: { id: row.applicationId, tenantId } }) : null;
    return { studentId: row.studentId, applicationId: row.applicationId, universityId: application?.universityId || null, destinationType: row.destinationType, currency: row.currency, amountReceived: String(row.amount), paymentDate: row.paidAt || new Date(), description: row.description || null, defaultCategory: 'OTHER', program: application?.program || null };
  }
  if (sourceType === 'EMGS_TRANSACTION') {
    const row = await db.emgsPaymentTransaction.findFirst({ where: { id: sourceId, tenantId } });
    if (!row) throw { statusCode: 404, message: 'EMGS payment transaction not found' };
    if (requireFinalStatus && row.status !== 'VERIFIED') throw { statusCode: 409, message: 'Transaction must be verified before recording revenue' };
    const application = await db.application.findFirst({ where: { id: row.applicationId, tenantId } });
    return { studentId: row.studentId, applicationId: row.applicationId, universityId: application?.universityId || null, destinationType: row.destinationType, currency: row.currency, amountReceived: String(row.amount), paymentDate: row.paymentDate, description: 'EMGS Fee', defaultCategory: 'EMGS', program: application?.program || null };
  }
  if (sourceType === 'SECTION_TRANSACTION') {
    const row = await db.paymentSectionTransaction.findFirst({ where: { id: sourceId, tenantId } });
    if (!row) throw { statusCode: 404, message: 'Payment transaction not found' };
    if (requireFinalStatus && row.status !== 'VERIFIED') throw { statusCode: 409, message: 'Transaction must be verified before recording revenue' };
    const [section, application, allocations] = await Promise.all([
      db.paymentFeeSection.findFirst({ where: { id: row.sectionId, tenantId } }),
      db.application.findFirst({ where: { id: row.applicationId, tenantId } }),
      db.paymentSectionAllocation.findMany({ where: { transactionId: row.id } }),
    ]);
    let guessCategory = 'OTHER';
    if (allocations.length) {
      const lines = await db.paymentFeeLine.findMany({ where: { id: { in: allocations.map((a) => a.feeLineId) } } });
      const byCode = {};
      for (const allocation of allocations) {
        const line = lines.find((l) => l.id === allocation.feeLineId);
        if (!line) continue;
        byCode[line.feeCode] = (byCode[line.feeCode] || 0n) + toCents(allocation.amount);
      }
      const top = Object.entries(byCode).sort((a, b) => (b[1] > a[1] ? 1 : -1))[0];
      guessCategory = FEE_CODE_TO_CATEGORY[top?.[0]] || 'OTHER';
    }
    return { studentId: row.studentId, applicationId: row.applicationId, universityId: application?.universityId || null, destinationType: row.destinationType, currency: row.currency, amountReceived: String(row.amount), paymentDate: row.paymentDate, description: section?.customLabel || section?.category || section?.sectionType || null, defaultCategory: guessCategory, program: application?.program || null };
  }
  throw { statusCode: 400, message: 'Invalid revenue source type' };
}

// ─── Commission rate lookup (reuses the existing UniversityCommission table) ─
async function lookupRate(tenantId, universityId, course, category, db = prisma) {
  if (!universityId || !category) return null;
  const [specific, fallback] = await Promise.all([
    course ? db.universityCommission.findFirst({ where: { tenantId, universityId, course, category } }) : null,
    db.universityCommission.findFirst({ where: { tenantId, universityId, course: '', category } }),
  ]);
  const row = (specific && Number(specific.amount) > 0) ? specific : fallback;
  return row && Number(row.amount) > 0 ? row : null;
}

async function syncAgentCommission(tx, tenantId, actorId, entry, rateUsed) {
  if (entry.agentCommissionId) {
    await tx.agentCommission.update({ where: { id: entry.agentCommissionId }, data: { grossCommission: String(entry.grossRevenue), agentCommission: String(entry.agentCommission), currency: entry.currency } });
    return entry;
  }
  const row = await tx.agentCommission.create({ data: {
    tenantId, studentId: entry.studentId, agentId: entry.agentId, universityId: entry.universityId, applicationId: entry.applicationId,
    commissionType: rateUsed?.settlementTiming === 'UPFRONT' ? 'UPFRONT' : 'CLAIMABLE', currency: entry.currency,
    grossCommission: String(entry.grossRevenue), agentCommission: String(entry.agentCommission), tenantCommission: 0,
    status: 'PENDING', createdByUserId: actorId,
  } });
  await audit(tx, { tenantId, actorId, entityType: 'AGENT_COMMISSION', entityId: row.id, action: 'AUTO_CREATED_FROM_REVENUE', newValue: { revenueEntryId: entry.id, amount: String(row.agentCommission) } });
  return tx.revenueEntry.update({ where: { id: entry.id }, data: { agentCommissionId: row.id } });
}

async function syncStaffIncentive(tx, tenantId, actorId, entry) {
  if (entry.staffIncentiveId) {
    await tx.staffIncentive.update({ where: { id: entry.staffIncentiveId }, data: { incentiveAmount: entry.staffIncentive, currency: entry.currency } });
    return entry;
  }
  const row = await tx.staffIncentive.create({ data: {
    tenantId, staffUserId: entry.staffId, studentId: entry.studentId, applicationId: entry.applicationId, universityId: entry.universityId,
    revenueEntryId: entry.id, currency: entry.currency, incentiveAmount: entry.staffIncentive, status: 'PENDING', createdByUserId: actorId,
  } });
  await audit(tx, { tenantId, actorId, entityType: 'STAFF_INCENTIVE', entityId: row.id, action: 'AUTO_CREATED_FROM_REVENUE', newValue: { revenueEntryId: entry.id, amount: String(row.incentiveAmount) } });
  return tx.revenueEntry.update({ where: { id: entry.id }, data: { staffIncentiveId: row.id } });
}

// ─── Core: record (or amend) the revenue breakdown for a verified payment ───
async function recordRevenue({ tenantId, actorId, actorRole, sourceType, sourceId, input = {} }, options = {}) {
  if (!options.tx) return require('../finance/ledger/transaction')(prisma, tenantId, tx => recordRevenue({ tenantId, actorId, actorRole, sourceType, sourceId, input }, { ...options, tx }));
  const db = options.tx;
  if (!['TENANT_ADMIN', 'SUPER_ADMIN'].includes(actorRole)) throw { statusCode: 403, message: 'Only Tenant Admin can record or edit revenue breakdowns' };
  const source = await resolveSource(tenantId, sourceType, sourceId, true, db);

  if (source.destinationType && source.destinationType !== 'TENANT_ACCOUNT') throw { statusCode: 409, message: 'Direct university or EMGS payments are not company collections. Record commission income separately.' };
  if (input.amountReceived != null && toCents(input.amountReceived) !== toCents(source.amountReceived)) throw { statusCode: 400, message: 'Revenue collections must match the verified source amount' };
  if (input.currency && input.currency !== source.currency) throw { statusCode: 400, message: 'Revenue currency must match the verified source' };
  if (input.universityPayable == null) throw { statusCode: 400, message: 'Explicit university liability allocation is required, including zero when appropriate' };
  const currency = String(input.currency || source.currency || 'MYR').toUpperCase();
  const paymentCategory = PAYMENT_CATEGORIES.includes(input.paymentCategory) ? input.paymentCategory : source.defaultCategory;
  const companyRevenueCategory = COMPANY_REVENUE_CATEGORIES.includes(input.companyRevenueCategory) ? input.companyRevenueCategory : 'OTHER_INCOME';

  // Gross revenue must be known before agent/staff percentage rates can be applied,
  // so compute it once up front (loss-guard deferred to the final computeBreakdown call).
  const provisionalGrossCents = nonNegative(toCents(input.amountReceived ?? source.amountReceived, 'amount received'), 'amount received')
    - nonNegative(toCents(input.universityPayable ?? 0, 'university payable'), 'university payable')
    - nonNegative(toCents(input.directCost ?? 0, 'direct cost'), 'direct cost');

  let agentId = input.agentId || null;
  let agentCommission = input.agentCommission;
  let agentRateUsed = null;
  if (agentId) {
    const agent = await db.agent.findFirst({ where: { id: agentId, tenantId } });
    if (!agent) throw { statusCode: 400, message: 'Selected agent does not belong to this tenant' };
    if (agentCommission == null && source.universityId) { agentRateUsed = await lookupRate(tenantId, source.universityId, source.program, agent.agentCategory, db); agentCommission = fromCents(computeEarningFromRate(agentRateUsed, provisionalGrossCents)); }
  }

  let staffId = input.staffId || null;
  let staffIncentive = input.staffIncentive;
  if (staffId) {
    const staff = await db.user.findFirst({ where: { id: staffId, tenantId, role: { in: ['STAFF', 'TENANT_ADMIN'] } } });
    if (!staff) throw { statusCode: 400, message: 'Selected staff member does not belong to this tenant' };
    if (staffIncentive == null && source.universityId) { const rate = await lookupRate(tenantId, source.universityId, source.program, staff.agentCategory || 'STANDARD', db); staffIncentive = fromCents(computeEarningFromRate(rate, provisionalGrossCents)); }
  }

  const breakdown = computeBreakdown({
    amountReceived: input.amountReceived ?? source.amountReceived, universityPayable: input.universityPayable ?? 0, directCost: input.directCost ?? 0,
    agentCommission: agentCommission ?? 0, staffIncentive: staffIncentive ?? 0, otherExpense: input.otherExpense ?? 0, refundAmount: input.refundAmount ?? 0,
    acknowledgeLoss: !!input.acknowledgeLoss,
  });

  const work = async (tx) => {
    const existing = await tx.revenueEntry.findUnique({ where: { sourceType_sourceId: { sourceType, sourceId } } });
    if (existing) {
      const equal = ['amountReceived','universityPayable','directCost','agentCommission','staffIncentive','otherExpense','refundAmount'].every(key => toCents(existing[key]) === toCents(breakdown[key]));
      if (!equal || existing.currency !== currency || existing.agentId !== agentId || existing.staffId !== staffId) throw {statusCode:409,message:'Source already recorded with different content. Use an audited adjustment.'};
      return existing;
    }
    const data = {
      tenantId, studentId: source.studentId, applicationId: source.applicationId, universityId: source.universityId,
      sourceType, sourceId, paymentCategory, companyRevenueCategory, description: input.description ?? source.description,
      currency, amountReceived: breakdown.amountReceived, universityPayable: breakdown.universityPayable,
      directCost: breakdown.directCost, grossRevenue: breakdown.grossRevenue,
      agentId, agentCommission: breakdown.agentCommission, staffId, staffIncentive: breakdown.staffIncentive,
      otherExpense: breakdown.otherExpense, refundAmount: breakdown.refundAmount, netRevenue: breakdown.netRevenue,
      status: REVENUE_STATUSES.includes(input.status) ? input.status : 'CONFIRMED',
      paymentDate: input.paymentDate ? new Date(input.paymentDate) : source.paymentDate,
      updatedByUserId: actorId,
    };

    let entry = await tx.revenueEntry.create({ data: { ...data, createdByUserId: actorId } });
    await audit(tx, { tenantId, actorId, entityType: 'REVENUE_ENTRY', entityId: entry.id, action: 'REVENUE_RECORDED', newValue: sanitizeForAudit(entry) });
    await require('../finance/ledger/adapters').revenue(tx,entry,actorId,undefined,options.reviewContext);
    if (agentId && breakdown.cents.agentCommissionCents > 0n) entry = await syncAgentCommission(tx, tenantId, actorId, entry, agentRateUsed);
    if (staffId && breakdown.cents.staffIncentiveCents > 0n) entry = await syncStaffIncentive(tx, tenantId, actorId, entry);
    return entry;
  };
  return work(db);
}

// ─── Combined confirm-and-record orchestrators ───────────────────────────────
// These call the EXISTING, unmodified verify()/markAsPaid() methods on the
// three payment services, then record the revenue breakdown. If revenue
// recording fails after the underlying payment is already verified, the
// transaction remains correctly marked paid — it just shows up in the Revenue
// tab as "needs breakdown" until retried via recordRevenueForSource below.
async function confirmPayment(tenantId, actorId, actorRole, paymentId, input) {
  await paymentService.markAsPaid(paymentId, tenantId, input.receiptUrl);
  return recordRevenue({ tenantId, actorId, actorRole, sourceType: 'PAYMENT', sourceId: paymentId, input });
}

async function confirmEmgsTransaction(tenantId, actorId, actorRole, transactionId, input) {
  await emgsPaymentService.verify(transactionId, tenantId, actorId, { amount: input.verifiedAmount });
  return recordRevenue({ tenantId, actorId, actorRole, sourceType: 'EMGS_TRANSACTION', sourceId: transactionId, input });
}

async function confirmSectionTransaction(tenantId, actorId, actorRole, transactionId, input) {
  await studentPaymentService.verify(transactionId, tenantId, actorId, { allocations: input.allocations });
  return recordRevenue({ tenantId, actorId, actorRole, sourceType: 'SECTION_TRANSACTION', sourceId: transactionId, input });
}

async function recordRevenueForSource(tenantId, actorId, actorRole, sourceType, sourceId, input) {
  return recordRevenue({ tenantId, actorId, actorRole, sourceType, sourceId, input });
}

async function previewRevenue(tenantId, sourceType, sourceId, input = {}) {
  // Preview must work BEFORE the underlying record is marked paid/verified —
  // that's the whole point of showing live numbers while the admin fills in
  // the breakdown as part of the Mark Paid / Verify action itself.
  const source = await resolveSource(tenantId, sourceType, sourceId, false);
  const provisionalGrossCents = toCents(input.amountReceived ?? source.amountReceived, 'amount received') - toCents(input.universityPayable ?? 0, 'university payable') - toCents(input.directCost ?? 0, 'direct cost');
  let agentCommission = input.agentCommission;
  if (input.agentId && agentCommission == null) {
    const agent = await prisma.agent.findFirst({ where: { id: input.agentId, tenantId } });
    if (agent) { const rate = await lookupRate(tenantId, source.universityId, source.program, agent.agentCategory); agentCommission = fromCents(computeEarningFromRate(rate, provisionalGrossCents)); }
  }
  let staffIncentive = input.staffIncentive;
  if (input.staffId && staffIncentive == null) {
    const staff = await prisma.user.findFirst({ where: { id: input.staffId, tenantId } });
    if (staff) { const rate = await lookupRate(tenantId, source.universityId, source.program, staff.agentCategory || 'STANDARD'); staffIncentive = fromCents(computeEarningFromRate(rate, provisionalGrossCents)); }
  }
  const { cents, ...breakdown } = computeBreakdown({
    amountReceived: input.amountReceived ?? source.amountReceived, universityPayable: input.universityPayable ?? 0, directCost: input.directCost ?? 0,
    agentCommission: agentCommission ?? 0, staffIncentive: staffIncentive ?? 0, otherExpense: input.otherExpense ?? 0, refundAmount: input.refundAmount ?? 0,
    acknowledgeLoss: true,
  });
  return { source, ...breakdown };
}

// ─── Adjustment (refund / write-off) on an already-recorded entry ────────────
async function adjustEntry(tenantId, actorId, actorRole, id, patch = {}, options = {}) {
  if (!['TENANT_ADMIN', 'SUPER_ADMIN'].includes(actorRole)) throw { statusCode: 403, message: 'Only Tenant Admin can adjust revenue' };
  const work = async (tx) => {
    const current = await tx.revenueEntry.findFirst({ where: { id, tenantId } });
    if (!current) throw { statusCode: 404, message: 'Revenue entry not found' };
    const refundCents = patch.refundAmount != null ? nonNegative(toCents(patch.refundAmount, 'refund amount'), 'refund amount') : toCents(current.refundAmount);
    const otherExpenseCents = patch.otherExpense != null ? nonNegative(toCents(patch.otherExpense, 'other expenses'), 'other expenses') : toCents(current.otherExpense);
    const grossCents = toCents(current.grossRevenue);
    const netCents = grossCents - toCents(current.agentCommission) - toCents(current.staffIncentive) - otherExpenseCents - refundCents;
    if (netCents < 0n && !patch.acknowledgeLoss) throw { statusCode: 400, message: 'Adjustment would make net revenue negative unless explicitly acknowledged as a loss (acknowledgeLoss)' };
    const status = patch.status && REVENUE_STATUSES.includes(patch.status) ? patch.status : (refundCents >= grossCents && refundCents > 0n ? 'REFUNDED' : 'ADJUSTED');
    if (refundCents > toCents(current.amountReceived)-toCents(current.universityPayable)) throw {statusCode:400,message:'Company income credit exceeds earned fees. Refund student funds separately.'};
    if (!String(patch.reason || '').trim()) throw {statusCode:400,message:'Adjustment reason required'};
    const updated = await tx.revenueEntry.update({ where: { id }, data: { refundAmount: fromCents(refundCents), otherExpense: fromCents(otherExpenseCents), netRevenue: fromCents(netCents), status, updatedByUserId: actorId } });
    await require('../finance/ledger/adapters').revenue(tx,updated,actorId,current,options.reviewContext);
    await audit(tx, { tenantId, actorId, entityType: 'REVENUE_ENTRY', entityId: id, action: refundCents > toCents(current.refundAmount) ? 'REFUND_ADDED' : 'REVENUE_ADJUSTED', oldValue: sanitizeForAudit(current), newValue: sanitizeForAudit(updated), reason: patch.reason || null });
    return updated;
  };
  return options.tx ? work(options.tx) : require('../finance/ledger/transaction')(prisma, tenantId, work);
}

module.exports = {
  PAYMENT_CATEGORIES, COMPANY_REVENUE_CATEGORIES, REVENUE_STATUSES,
  resolveSource, lookupRate, recordRevenue, confirmPayment, confirmEmgsTransaction, confirmSectionTransaction,
  recordRevenueForSource, previewRevenue, adjustEntry,
  computeBreakdown, computeEarningFromRate, percentToBasisPoints,
};
