const prisma = require("../../config/database");
const access = require("../../security/access");
const { parseMoney, decimal } = require("../payments/studentPayment.service");
const money = (v) => parseMoney(v || "0", "amount", true);
const signed = (v) =>
  String(v || 0).startsWith("-") ? -money(String(v).slice(1)) : money(v);
const active = { notIn: ["CANCELLED", "NOT_REQUIRED", "NOT_CONFIGURED"] };
async function paymentOverview(actor, tenantId) {
  if (!access.admin(actor))
    access.fail("Company finance requires administrator permission", 403);
  if (!tenantId) access.fail("Select a tenant", 400);
  const [
    emgs,
    sections,
    fees,
    lines,
    revenue,
    movements,
    commissions,
    incentives,
    legacy,
  ] = await Promise.all([
    prisma.emgsPaymentTransaction.findMany({ where: { tenantId } }),
    prisma.paymentSectionTransaction.findMany({ where: { tenantId } }),
    prisma.emgsFeeItem.findMany({ where: { tenantId, status: { notIn: ["CANCELLED", "NOT_REQUIRED"] } } }),
    prisma.paymentFeeSection.findMany({
      where: { tenantId, status: active },
      include: { lines: true },
    }),
    prisma.revenueEntry.findMany({
      where: { tenantId, status: { notIn: ["CANCELLED", "PENDING"] } },
    }),
    prisma.financeMovement.findMany({ where: { tenantId } }),
    prisma.agentCommission.findMany({ where: { tenantId } }),
    prisma.staffIncentive.findMany({ where: { tenantId } }),
    prisma.payment.count({
      where: {
        tenantId,
        status: { in: ["PAID", "VERIFIED", "PAYMENT_VERIFIED"] },
      },
    }),
  ]);
  const buckets = {};
  const bucket = (c) =>
    (buckets[c] ||= {
      currency: c,
      companyCollections: 0n,
      directUniversityPayments: 0n,
      outstanding: 0n,
      pendingVerification: 0n,
      earnedRevenue: 0n,
      receivedCompanyIncome: 0n,
      universityPayable: 0n,
      approvedEarningsPayable: 0n,
      refunds: 0n,
      studentFundsRefunds: 0n,
      expenses: 0n,
      netEarnings: 0n,
    });
  const [emgsAllocations, sectionAllocations] = await Promise.all([
    prisma.emgsPaymentAllocation.findMany({
      where: {
        tenantId,
        transactionId: {
          in: emgs.filter((t) => t.status === "VERIFIED").map((t) => t.id),
        },
      },
    }),
    prisma.paymentSectionAllocation.findMany({
      where: { tenantId, transaction: { status: "VERIFIED" } },
    }),
  ]);
  for (const f of fees) {
    const paid = emgsAllocations
      .filter((a) => a.feeItemId === f.id)
      .reduce((n, a) => n + money(a.amount), 0n);
    bucket(f.currency).outstanding +=
      money(f.amount) > paid ? money(f.amount) - paid : 0n;
  }
  for (const s of lines)
    for (const l of s.lines) {
      const paid = sectionAllocations
        .filter((a) => a.feeLineId === l.id)
        .reduce((n, a) => n + money(a.amount), 0n);
      bucket(s.currency).outstanding +=
        money(l.finalAmount) > paid ? money(l.finalAmount) - paid : 0n;
    }
  for (const row of [...emgs, ...sections]) {
    const b = bucket(row.currency);
    if (
      ["PROOF_UPLOADED", "UNDER_REVIEW", "UNDER_VERIFICATION"].includes(
        row.status,
      )
    )
      b.pendingVerification += money(row.amount);
    if (row.status !== "VERIFIED") continue;
    if (row.destinationType === "TENANT_ACCOUNT")
      b.companyCollections += money(row.amount);
    else b.directUniversityPayments += money(row.amount);
  }
  for (const row of revenue) {
    const b = bucket(row.currency);
    b.earnedRevenue += signed(row.grossRevenue);
    b.universityPayable += money(row.universityPayable);
    b.expenses += money(row.otherExpense);
    b.refunds += money(row.refundAmount);
  }
  for (const row of commissions) {
    const b = bucket(row.currency);
    const amount = money(row.agentCommission) + money(row.bonusAmount);
    if (["APPROVED", "SCHEDULED"].includes(row.status))
      b.approvedEarningsPayable += amount;
    if (["APPROVED", "SCHEDULED", "PAID"].includes(row.status))
      b.expenses += amount;
  }
  for (const row of incentives) {
    const b = bucket(row.currency);
    if (["APPROVED", "SCHEDULED"].includes(row.status))
      b.approvedEarningsPayable += money(row.incentiveAmount);
    if (["APPROVED", "SCHEDULED", "PAID"].includes(row.status))
      b.expenses += money(row.incentiveAmount);
  }
  for (const row of movements.filter(
    (m) =>
      m.kind !== "REVERSAL" &&
      !movements.some((r) => r.reversesMovementId === m.id),
  )) {
    const b = bucket(row.currency);
    const amount = money(row.amount);
    if (row.kind === "UNIVERSITY_SETTLEMENT") b.universityPayable -= amount;
    if (row.kind === "COMPANY_INCOME_RECEIPT")
      b.receivedCompanyIncome += amount;
    if (row.kind === "EARNED_UNIVERSITY_COMMISSION") b.earnedRevenue += amount;
    if (row.kind === "STUDENT_FUNDS_REFUND") b.studentFundsRefunds += amount;
    if (row.kind === "EXPENSE") b.expenses += amount;
    if (row.kind === "REFUND") b.refunds += amount;
  }
  return {
    currencies: Object.values(buckets).map((b) => {
      b.netEarnings = b.earnedRevenue - b.expenses - b.refunds;
      b.outstanding = b.outstanding > 0n ? b.outstanding : 0n;
      return Object.fromEntries(
        Object.entries(b).map(([k, v]) => [
          k,
          typeof v === "bigint" ? decimal(v) : v,
        ]),
      );
    }),
    legacyRecordsNeedingReconciliation: legacy,
    policy:
      "Earned revenue less approved entitlement expenses, operating expenses and refunds. Cash settlements and payouts do not recognize revenue or expense twice.",
  };
}
async function earnings(actor, tenantId, query = {}) {
  const agent =
    actor.role === "REGISTERED_AGENT"
      ? await prisma.agent.findFirst({
          where: { tenantId, linkedUserId: actor.id },
        })
      : null;
  if (actor.role === "REGISTERED_AGENT" && !agent)
    access.fail("Agent account unavailable", 403);
  const model = agent ? "agentCommission" : "staffIncentive";
  const where = {
    tenantId,
    ...(agent ? { agentId: agent.id } : { staffUserId: actor.id }),
  };
  const all = await prisma[model].findMany({
    where,
    orderBy: { createdAt: "desc" },
  });
  const amounts = await require('./ledger/earningBalances').balances(tenantId, all, agent ? 'AgentCommission' : 'StaffIncentive');
  const buckets = {};
  for (const row of all) {
    const b = (buckets[row.currency] ||= { currency: row.currency, paid: 0n, pending: 0n });
    b.paid += amounts.get(row.id).paid;
    b.pending += amounts.get(row.id).pending;
  }
  const page = Math.max(1, Number(query.page) || 1),
    limit = 20;
  return {
    currencies: Object.values(buckets).map((b) => ({
      ...b,
      paid: decimal(b.paid),
      pending: decimal(b.pending),
    })),
    total: all.length,
    page,
    rows: all.slice((page - 1) * limit, page * limit).map((row) => ({
      id: row.id,
      status: row.status,
      currency: row.currency,
      amount: String(agent ? row.agentCommission : row.incentiveAmount),
      bonusAmount: agent ? String(row.bonusAmount) : "0.00",
      amountPaid: decimal(amounts.get(row.id).paid),
      outstanding: decimal(amounts.get(row.id).pending),
      eligibilityMilestone: row.eligibilityMilestone,
      paidAt: row.paidAt,
      paymentReference: row.paymentReference,
      createdAt: row.createdAt,
    })),
  };
}
async function movement(actor, tenantId, body, options = {}) {
  if (!access.admin(actor)) access.fail("Finance administrator required", 403);
  access.tenantScope(actor, tenantId);
  if (!options.tx) return require('./ledger/transaction')(prisma, tenantId, tx => movement(actor, tenantId, body, { ...options, tx }));
  const db = options.tx;
  const kinds = [
    "UNIVERSITY_SETTLEMENT",
    "COMPANY_INCOME_RECEIPT",
    "EXPENSE",
    "REFUND",
    "COMMISSION_PAYOUT",
    "INCENTIVE_PAYOUT",
    "COMMISSION_PAYOUT_REVERSAL",
    "INCENTIVE_PAYOUT_REVERSAL",
    "EARNED_UNIVERSITY_COMMISSION",
    "STUDENT_FUNDS_REFUND",
    "REVERSAL",
  ];
  if (
    !kinds.includes(body.kind) ||
    !String(body.reason || "").trim() ||
    !String(body.reference || "").trim()
  )
    access.fail("Kind, reason and unique reference are required", 400);
  if (!/^[A-Z]{3}$/.test(body.currency || ""))
    access.fail("Currency required", 400);
  const financeEvidence = await db.financeEvidence.findFirst({
    where: { id: body.evidenceDocumentId || "", tenantId },
  });
  const doc =
    financeEvidence ||
    (await access.document(actor, tenantId, body.evidenceDocumentId, db));
  if (body.applicationId) {
    const app = await access.application(actor, tenantId, body.applicationId, db);
    if (doc.studentId && doc.studentId !== app.studentId)
      access.fail("Evidence and application do not match", 400);
  }
  const occurredAt = new Date(body.occurredAt);
  if (Number.isNaN(occurredAt.getTime()) || occurredAt > new Date())
    access.fail("Actual transaction date required", 400);
  const work = async (tx) => {
      if (body.kind === "REVERSAL") {
        const original = await tx.financeMovement.findFirst({
          where: { id: body.reversesMovementId || "", tenantId },
        });
        if (
          !original ||
          original.kind === "REVERSAL" ||
          original.kind.includes("PAYOUT")
        )
          access.fail(
            "Choose an original company transaction; payout reversals use the entitlement workflow",
            400,
          );
        if (
          original.currency !== body.currency ||
          money(original.amount) !== money(body.amount)
        )
          access.fail("Reversal must match original amount and currency", 400);
        if (
          await tx.financeMovement.count({
            where: { reversesMovementId: original.id },
          })
        )
          access.fail("Transaction already reversed", 409);
      }
      if (body.kind.includes("PAYOUT")) {
        if (typeof body.entitlementId !== 'string' || !body.entitlementId.trim())
          access.fail('An entitlement ID is required', 400);
        const model = body.kind.startsWith("COMMISSION")
          ? "agentCommission"
          : "staffIncentive";
        const entitlement = await tx[model].findFirst({
          where: {
            id: body.entitlementId,
            tenantId,
            currency: body.currency,
            status: body.kind.endsWith("REVERSAL") ? "PAID" : "SCHEDULED",
          },
        });
        if (!entitlement)
          access.fail(
            "Choose a scheduled entitlement, or a paid entitlement for reversal",
            422,
          );
        if (
          (doc.studentId && entitlement.studentId !== doc.studentId) ||
          body.applicationId !== entitlement.applicationId
        )
          access.fail(
            "Payout evidence and entitlement application must match",
            400,
          );
        const amount =
          model === "agentCommission"
            ? money(entitlement.agentCommission) +
              money(entitlement.bonusAmount)
            : money(entitlement.incentiveAmount);
        if (money(body.amount) !== amount)
          access.fail("Payout must match the entitlement amount", 400);
        if (
          await tx.financeMovement.count({
            where: { tenantId, kind: body.kind, entitlementId: entitlement.id },
          })
        )
          access.fail(
            "A payout movement already exists for this entitlement",
            409,
          );
      }
      const row = await tx.financeMovement.create({
        data: {
          tenantId,
          reversesMovementId:
            body.kind === "REVERSAL" ? body.reversesMovementId : null,
          applicationId: body.applicationId || null,
          entitlementId: body.entitlementId || null,
          kind: body.kind,
          amount: decimal(parseMoney(body.amount)),
          currency: body.currency,
          evidenceDocumentId: doc.id,
          reference: String(body.reference).trim(),
          reason: String(body.reason).trim(),
          verifiedById: options.reviewContext?.approval?.reviewedById || actor.id,
          occurredAt,
        },
      });
      await tx.financialAuditLog.create({
        data: {
          tenantId,
          actorId: actor.id,
          entityType: "FINANCE_MOVEMENT",
          entityId: row.id,
          action: "VERIFIED",
          newValue: {
            kind: row.kind,
            amount: String(row.amount),
            currency: row.currency,
            evidenceDocumentId: doc.id,
          },
        },
      });
      await require('./ledger/adapters').movement(tx,row,body,actor,options.reviewContext);
      return row;
    };
  return work(db);
}
async function overview(actor, tenantId) {
  const ledger = await require('./ledger/reports').report(actor,tenantId);
  const payments = await paymentOverview(actor,tenantId);
  const supplemental=payments.currencies.filter(row=>!ledger.currencies.some(l=>l.currency===row.currency)).map(row=>({currency:row.currency,companyRevenue:'0.00',netOperatingProfit:'0.00',universityRemittancePayable:'0.00',directCosts:'0.00',operatingExpenses:'0.00'}));
  return {...ledger, currencies:[...ledger.currencies,...supplemental].map(row=>{const old=payments.currencies.find(p=>p.currency===row.currency)||{};return {...row,outstanding:old.outstanding||'0.00',pendingVerification:old.pendingVerification||'0.00',companyCollections:old.companyCollections||'0.00',directUniversityPayments:old.directUniversityPayments||'0.00',expenses:require('../revenue/revenue.money').fromCents(require('../revenue/revenue.money').toCents(row.directCosts)+require('../revenue/revenue.money').toCents(row.operatingExpenses)),earnedRevenue:row.companyRevenue,netEarnings:row.netOperatingProfit,universityPayable:row.universityRemittancePayable};}),legacyRecordsNeedingReconciliation:ledger.exceptions,policy:ledger.basis};
}
module.exports = { overview, paymentOverview, earnings, movement };
