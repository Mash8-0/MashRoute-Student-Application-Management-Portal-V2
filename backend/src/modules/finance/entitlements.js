const prisma = require("../../config/database");
const access = require("../../security/access");
const { parseMoney, decimal } = require("../payments/studentPayment.service");
const { createHash } = require("crypto");
const money = (v) => parseMoney(v, "amount", true);
function administrator(actor, tenantId) {
  if (!access.admin(actor) || !tenantId)
    access.fail("Select a tenant with finance administrator access", 403);
  access.tenantScope(actor, tenantId);
}
async function rules(actor, tenantId) {
  administrator(actor, tenantId);
  return prisma.entitlementRule.findMany({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
  });
}
async function createRule(actor, tenantId, body) {
  administrator(actor, tenantId);
  await access.university(actor, tenantId, body.universityId);
  if (
    !["AGENT", "STAFF"].includes(body.recipientType) ||
    !["FIXED", "PERCENTAGE", "MANUAL"].includes(body.calculationType) ||
    !String(body.basisName || "").trim() ||
    !String(body.milestone || "").trim() ||
    !/^[A-Z]{3}$/.test(body.currency || "")
  )
    access.fail(
      "Recipient, calculation, named basis, currency and milestone required",
      400,
    );
  const rate = money(body.rate || 0);
  if (body.calculationType === "PERCENTAGE" && rate > 10000n)
    access.fail("Percentage cannot exceed 100", 400);
  const scopeKey = JSON.stringify([
    body.universityId,
    body.programmeId || null,
    body.recipientType,
  ]);
  return prisma.$transaction(
    async (tx) => {
      const latest = await tx.entitlementRule.findFirst({
        where: { tenantId, scopeKey },
        orderBy: { version: "desc" },
      });
      return tx.entitlementRule.create({
        data: {
          tenantId,
          universityId: body.universityId,
          programmeId: body.programmeId || null,
          recipientType: body.recipientType,
          calculationType: body.calculationType,
          basisName: String(body.basisName).trim(),
          rate: decimal(rate),
          currency: body.currency,
          milestone: body.milestone,
          scopeKey,
          version: (latest?.version || 0) + 1,
          maintainedById: actor.id,
        },
      });
    },
    { isolationLevel: "Serializable" },
  );
}
async function list(actor, tenantId) {
  administrator(actor, tenantId);
  const [commissions, incentives] = await Promise.all([
    prisma.agentCommission.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.staffIncentive.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  return [
    ...commissions.map((r) => ({
      ...r,
      recipientType: "AGENT",
      amount: decimal(money(r.agentCommission) + money(r.bonusAmount)),
    })),
    ...incentives.map((r) => ({
      ...r,
      recipientType: "STAFF",
      amount: String(r.incentiveAmount),
    })),
  ];
}
async function create(actor, tenantId, body) {
  administrator(actor, tenantId);
  const app = await access.application(actor, tenantId, body.applicationId);
  const student = await access.student(actor, tenantId, app.studentId);
  const rule = await prisma.entitlementRule.findFirst({
    where: { id: body.ruleId, tenantId, universityId: app.universityId },
  });
  if (!rule || (rule.programmeId && rule.programmeId !== app.programmeId))
    access.fail("Rule does not match this application", 400);
  let recipientId =
    rule.recipientType === "AGENT"
      ? student.sourceAgentId
      : app.agentId || student.assignedStaffId;
  if (!recipientId)
    access.fail("Set the source agent or staff assignment first", 422);
  if (rule.recipientType === "AGENT") {
    const agent = await prisma.agent.findFirst({
      where: { id: recipientId, tenantId, status: "ACTIVE" },
    });
    if (!agent) access.fail("Source agent is inactive", 422);
  } else {
    const staff = await prisma.user.findFirst({
      where: {
        id: recipientId,
        tenantId,
        role: { in: ["STAFF", "TENANT_ADMIN"] },
        isActive: true,
        deletedAt: null,
      },
    });
    if (!staff) access.fail("Assigned staff is unavailable", 422);
  }
  const basis = money(body.basisAmount || 0),
    bonus = money(body.bonusAmount || 0);
  const amount =
    rule.calculationType === "FIXED"
      ? money(rule.rate)
      : rule.calculationType === "PERCENTAGE"
        ? (basis * money(rule.rate) + 5000n) / 10000n
        : money(body.amount || 0);
  if (amount + bonus <= 0n) access.fail("Positive entitlement required", 400);
  const evidence = await access.document(
    actor,
    tenantId,
    body.evidenceDocumentId,
  );
  if (evidence.studentId !== student.id)
    access.fail("Evidence must belong to the student", 400);
  const snapshot = {
    ruleId: rule.id,
    ruleVersion: rule.version,
    type: rule.calculationType,
    basisName: rule.basisName,
    basisAmount: decimal(basis),
    rate: String(rule.rate),
    amount: decimal(amount),
    bonus: decimal(bonus),
    currency: rule.currency,
    evidenceDocumentId: evidence.id,
  };
  const attribution = {
    sourceAgentId: student.sourceAgentId,
    sourceType: student.sourceType,
    staffUserId: app.agentId || student.assignedStaffId,
    recipientId,
  };
  const id = `entitlement:${createHash("sha256").update([tenantId, app.id, recipientId, rule.id].join(":")).digest("hex")}`;
  const data = {
    id,
    tenantId,
    studentId: student.id,
    applicationId: app.id,
    universityId: app.universityId,
    currency: rule.currency,
    eligibilityMilestone: rule.milestone,
    status: "PENDING",
    calculationSnapshot: snapshot,
    attributionSnapshot: attribution,
    createdByUserId: actor.id,
  };
  return prisma.$transaction(
    async (tx) => {
      const model =
        rule.recipientType === "AGENT" ? "agentCommission" : "staffIncentive";
      const existing = await tx[model].findUnique({ where: { id } });
      if (existing) { if (require('./ledger/core').hash(existing.calculationSnapshot) !== require('./ledger/core').hash(snapshot)) access.fail('Entitlement already exists with different calculation inputs',409); return existing; }
      const row = await tx[model].create({
        data: {
          ...data,
          ...(rule.recipientType === "AGENT"
            ? {
                agentId: recipientId,
                commissionType: "CLAIMABLE",
                agentCommission: decimal(amount),
                bonusAmount: decimal(bonus),
              }
            : {
                staffUserId: recipientId,
                incentiveAmount: decimal(amount + bonus),
              }),
        },
      });
      await tx.financialAuditLog.create({
        data: {
          tenantId,
          actorId: actor.id,
          entityType: "ENTITLEMENT",
          entityId: id,
          action: "CREATED",
          newValue: snapshot,
        },
      });
      return row;
    },
    { isolationLevel: "Serializable" },
  );
}
const transitions = {
  NOT_ELIGIBLE: ["PENDING"],
  PENDING: ["ELIGIBLE", "ON_HOLD", "REJECTED", "CANCELLED"],
  ELIGIBLE: ["APPROVED", "ON_HOLD", "REJECTED"],
  CLAIM_SUBMITTED: ["APPROVED", "ON_HOLD", "REJECTED"],
  APPROVED: ["SCHEDULED", "ON_HOLD", "CANCELLED"],
  SCHEDULED: ["PAID", "ON_HOLD", "CANCELLED"],
  ON_HOLD: ["ELIGIBLE", "REJECTED", "CANCELLED"],
  PAID: ["REVERSED"],
};
async function change(actor, tenantId, id, body, options = {}) {
  administrator(actor, tenantId);
  if (!String(body.reason || "").trim())
    access.fail("Record a reason or evidence reference", 400);
  const work = async (tx) => {
      const model =
        body.recipientType === "STAFF" ? "staffIncentive" : "agentCommission";
      const row = await tx[model].findFirst({ where: { id, tenantId } });
      if (!row) access.fail();
      if (!transitions[row.status]?.includes(body.status))
        access.fail("Invalid entitlement transition", 409);
      if (body.status === "ELIGIBLE") {
        const app = await tx.application.findFirst({
          where: { id: row.applicationId, tenantId, deletedAt: null },
        });
        if (!app) access.fail("Application unavailable", 422);
        const milestones = [
          app.admissionStage,
          app.status,
          app.postEvalStatus,
          `EMGS_${app.emgsPercentage}`,
        ];
        if (!milestones.includes(row.eligibilityMilestone))
          access.fail("Eligibility milestone has not been recorded", 422);
      }
      if (["PAID", "REVERSED"].includes(body.status)) {
        const kind = `${model === "staffIncentive" ? "INCENTIVE" : "COMMISSION"}_PAYOUT${body.status === "REVERSED" ? "_REVERSAL" : ""}`;
        const movement = await tx.financeMovement.findFirst({
          where: {
            id: body.payoutMovementId,
            tenantId,
            entitlementId: id,
            kind,
            currency: row.currency,
          },
        });
        const amount =
          model === "staffIncentive"
            ? money(row.incentiveAmount)
            : money(row.agentCommission) + money(row.bonusAmount);
        if (!movement || money(movement.amount) !== amount)
          access.fail(
            "Verified payout or reversal evidence for the exact entitlement amount is required",
            422,
          );
      }
      const updated = await tx[model].update({
        where: { id, status: row.status },
        data: {
          status: body.status,
          ...(["APPROVED", "SCHEDULED"].includes(body.status)
            ? { approvedByUserId: options.reviewContext?.approval?.reviewedById || actor.id }
            : {}),
          ...(body.status === "PAID"
            ? { paidAt: new Date(), payoutMovementId: body.payoutMovementId }
            : {}),
          internalNotes: String(body.reason).slice(0, 2000),
        },
      });
      await tx.financialAuditLog.create({
        data: {
          tenantId,
          actorId: actor.id,
          entityType: "ENTITLEMENT",
          entityId: id,
          action: body.status,
          oldValue: { status: row.status },
          newValue: {
            reason: body.reason,
            movementId: body.payoutMovementId || null,
          },
        },
      });
      const sourceType=model==='agentCommission'?'AgentCommission':'StaffIncentive';
      if(body.status==='APPROVED') { const expense=await require('./ledger/adapters').entitlement(tx,updated,sourceType,actor.id,options.reviewContext);if(expense?.status==='ON_HOLD')await tx.companyExpense.update({where:{id:expense.id},data:{status:'APPROVED'}}); }
      const expense=await tx.companyExpense.findUnique({where:{sourceKey:`${sourceType}:${id}`}});
      if(expense&&body.status==='ON_HOLD')await tx.companyExpense.update({where:{id:expense.id},data:{status:'ON_HOLD'}});
      if(expense&&['CANCELLED','REVERSED'].includes(body.status)) {
        const C=require('./ledger/core'),payable=model==='agentCommission'?'AGENT_PAYABLE':'STAFF_PAYABLE';
        const open=-(await C.balance(tx,tenantId,payable,row.currency,{expenseId:expense.id}));if(open!==C.cents(expense.amount))access.fail('Reverse recorded payouts before reversing the earning',409);
        await C.post(tx,{...options.reviewContext,tenantId,actor,key:`${sourceType}:${id}:reversed`,kind:'EARNING_REVERSAL'},{currency:row.currency,effectiveAt:new Date(),reference:id,reason:body.reason,evidenceId:expense.evidenceId},C.pair(payable,'DIRECT_COST',open,{expenseId:expense.id,applicationId:row.applicationId,universityId:row.universityId}));
        await tx.companyExpense.update({where:{id:expense.id},data:{status:'REVERSED'}});
      }
      return updated;
    };
  return options.tx ? work(options.tx) : require('./ledger/transaction')(prisma, tenantId, work);
}
module.exports = { rules, createRule, list, create, change };
