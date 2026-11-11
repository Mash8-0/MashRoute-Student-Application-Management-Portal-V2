const access = require('../../../security/access');
const { toCents, fromCents } = require('../../revenue/revenue.money');
const actions = ['READ', 'RECORD', 'APPROVE', 'PAY', 'REVERSE', 'CONFIGURE'];
const configuration = new Set(['CONFIGURE_POLICY', 'SET_PERMISSION', 'LOCK_PERIOD', 'UNLOCK_PERIOD']);
const reviews = new Set(['REQUEST_APPROVAL', 'EDIT_APPROVAL', 'APPROVE_REQUEST', 'REJECT_REQUEST']);
const sourceActions = new Set(['VERIFY_STUDENT_PAYMENT', 'REVERSE_STUDENT_PAYMENT', 'CHANGE_ENTITLEMENT', 'POST_LEGACY_MOVEMENT', 'RECORD_LEGACY_REVENUE', 'ADJUST_LEGACY_REVENUE']);

function actionFor(kind) {
  if (configuration.has(kind)) return 'CONFIGURE';
  if (['REQUEST_APPROVAL', 'EDIT_APPROVAL'].includes(kind)) return 'READ';
  if (['APPROVE_REQUEST', 'REJECT_REQUEST', 'APPROVE_EXPENSE', 'CLAIM_ELIGIBILITY', 'CLAIM_STATUS', 'CHANGE_ENTITLEMENT', 'VERIFY_STUDENT_PAYMENT'].includes(kind)) return 'APPROVE';
  if (/REVERSE|REVERSAL|CREDIT|CANCEL|REFUND/.test(kind)) return 'REVERSE';
  if (['PAY_EXPENSE', 'REMIT', 'TRANSFER', 'OWNER_WITHDRAWAL', 'UNIVERSITY_SETTLEMENT', 'COMMISSION_PAYOUT', 'INCENTIVE_PAYOUT'].includes(kind)) return 'PAY';
  return 'RECORD';
}

async function authorize(actor, tenantId, action, db) {
  access.tenantScope(actor, tenantId);
  if (!tenantId) access.fail('Select a tenant', 400);
  if (access.admin(actor)) return;
  if (actor.role !== 'STAFF' || action === 'CONFIGURE')
    access.fail('Finance action requires explicit permission', 403);
  const grant = await db.financePermission.findUnique({
    where: { tenantId_userId_action: { tenantId, userId: actor.id, action } },
  });
  if (!grant) access.fail(`Finance ${action.toLowerCase()} permission required`, 403);
}

async function audit(tx, ctx, action, entityId, oldValue, newValue) {
  return tx.activityLog.create({ data: {
    tenantId: ctx.tenantId, userId: ctx.actor.id, entity: 'FinanceControl',
    entityId, action, ...(oldValue ? { oldValue } : {}), ...(newValue ? { newValue } : {}),
  } });
}

// Every canonical journal, including legacy payment/earning adapters, passes here.
async function beforePost(tx, ctx, data, lines) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`finance:${ctx.tenantId}`}))`;
  const lock = await tx.financePeriodLock.findUnique({
    where: { tenantId_currency: { tenantId: ctx.tenantId, currency: data.currency } },
  });
  if (lock && new Date(data.effectiveAt) <= lock.lockedThrough)
    access.fail(`The ${data.currency} posting period is locked through ${lock.lockedThrough.toISOString()}`, 409);
  const policy = await tx.financePolicy.findUnique({ where: { tenantId: ctx.tenantId } });
  const threshold = policy?.thresholds?.[data.currency];
  const total = lines.reduce((n, row) => n + toCents(row.debit), 0n);
  if (threshold != null && total >= toCents(threshold)) {
    const sourceReview = ctx.kind === 'STUDENT_COLLECTION' && ctx.sourceReview?.requestedById && ctx.sourceReview?.reviewedById &&
      ctx.sourceReview.requestedById === ctx.actor.id && ctx.sourceReview.reviewedById !== ctx.actor.id;
    if (!sourceReview && (!ctx.approval || ctx.approval.requestedById !== ctx.actor.id ||
        ctx.approval.reviewedById === ctx.actor.id ||
        ctx.approval.payloadHash !== ctx.payloadHash))
      throw { statusCode: 409, code: 'FINANCE_SECOND_APPROVAL_REQUIRED', message: 'Second approval required; submit this action for review' };
  }
}

async function view(actor, tenantId, db) {
  await authorize(actor, tenantId, 'READ', db);
  const [policy, locks, approvals, grants] = await Promise.all([
    db.financePolicy.findUnique({ where: { tenantId } }),
    db.financePeriodLock.findMany({ where: { tenantId }, orderBy: { currency: 'asc' } }),
    db.financeApproval.findMany({ where: { tenantId, status: 'PENDING' }, orderBy: { createdAt: 'asc' } }),
    db.financePermission.findMany({ where: { tenantId, ...(access.admin(actor) ? {} : { userId: actor.id }) } }),
  ]);
  return { policy: policy || { thresholds: { MYR: null, BDT: null }, version: 0 }, locks, approvals,
    permissions: access.admin(actor) ? actions : grants.map(g => g.action),
    grants: access.admin(actor) ? grants : [] };
}

async function permissions(actor, tenantId, db) {
  access.tenantScope(actor, tenantId);
  if (!tenantId) return [];
  if (access.admin(actor)) return actions;
  if (actor.role !== 'STAFF') return [];
  return (await db.financePermission.findMany({ where: { tenantId, userId: actor.id } })).map(row => row.action);
}

async function evidenceAccess(actor, tenantId, write, db) {
  await authorize(actor, tenantId, 'READ', db);
  if (write && !(await permissions(actor, tenantId, db)).some(action => ['RECORD', 'PAY', 'REVERSE', 'APPROVE'].includes(action)))
    access.fail('Finance write permission required to upload evidence', 403);
}

async function reviewContext(tx, tenantId, payload, C) {
  const models = { componentId: 'companyCommissionComponent', expenseId: 'companyExpense',
    receiptId: 'companyReceipt', claimId: 'companyCommissionClaim', journalId: 'financeJournal',
    allocationId: 'companyReceiptAllocation', contractId: 'companyCommissionContract',
    accountId: 'companyCashAccount', fromAccountId: 'companyCashAccount', toAccountId: 'companyCashAccount',
    reversesMovementId: 'financeMovement', revenueEntryId: 'revenueEntry' };
  const snapshots = {};
  if (payload.transactionId) {
    const model = payload.paymentType === 'SECTION_TRANSACTION' ? 'paymentSectionTransaction'
      : payload.paymentType === 'EMGS_TRANSACTION' ? 'emgsPaymentTransaction' : null;
    if (!model) C.fail('Choose the student payment source', 400);
    snapshots.transaction = await C.owned(tx, model, tenantId, payload.transactionId);
  }
  if (payload.entitlementId) {
    const recipientType = payload.recipientType || (payload.kind?.startsWith('COMMISSION') ? 'AGENT' : payload.kind?.startsWith('INCENTIVE') ? 'STAFF' : null);
    const model = recipientType === 'STAFF' ? 'staffIncentive' : recipientType === 'AGENT' ? 'agentCommission' : null;
    if (!model) C.fail('Choose an entitlement recipient type', 400);
    snapshots.entitlement = await C.owned(tx, model, tenantId, payload.entitlementId);
    snapshots.entitlementExpense = await tx.companyExpense.findUnique({ where: { sourceKey: `${recipientType === 'STAFF' ? 'StaffIncentive' : 'AgentCommission'}:${payload.entitlementId}` } });
  }
  if (payload.sourceId) {
    const model = { PAYMENT: 'payment', SECTION_TRANSACTION: 'paymentSectionTransaction', EMGS_TRANSACTION: 'emgsPaymentTransaction' }[payload.sourceType];
    if (!model) C.fail('Choose a revenue source', 400);
    snapshots.revenueSource = await C.owned(tx, model, tenantId, payload.sourceId);
  }
  for (const [key, model] of Object.entries(models)) if (payload[key]) {
    snapshots[key] = await C.owned(tx, model, tenantId, payload[key]);
    if (key === 'claimId') snapshots.claimLines = await tx.companyCommissionClaimLine.findMany({ where: { tenantId, claimId: payload[key] }, orderBy: { id: 'asc' } });
  }
  if (Array.isArray(payload.componentIds)) snapshots.components = await Promise.all(payload.componentIds.map(id => C.owned(tx, 'companyCommissionComponent', tenantId, id)));
  if (Array.isArray(payload.allocations)) snapshots.allocations = await Promise.all(payload.allocations.map(item => C.owned(tx, 'companyCommissionClaimLine', tenantId, item.claimLineId)));
  return JSON.parse(JSON.stringify(snapshots));
}

function install(commands, C) {
  commands.CONFIGURE_POLICY = async (tx, ctx, b) => {
    await authorize(ctx.actor, ctx.tenantId, 'CONFIGURE', tx);
    C.text(b.reason, 'Policy change reason');
    const old = await tx.financePolicy.findUnique({ where: { tenantId: ctx.tenantId } });
    if (b.expectedVersion !== (old?.version || 0)) C.fail('Finance policy changed; reload before saving', 409);
    const thresholds = {};
    for (const currency of ['MYR', 'BDT']) {
      if (!Object.hasOwn(b.thresholds || {}, currency)) C.fail('Supply a threshold or null for each currency', 400);
      thresholds[currency] = b.thresholds[currency] === null ? null : fromCents(C.amount(b.thresholds[currency], true));
    }
    const policy = await tx.financePolicy.upsert({ where: { tenantId: ctx.tenantId },
      create: { tenantId: ctx.tenantId, thresholds, updatedById: ctx.actor.id },
      update: { thresholds, updatedById: ctx.actor.id, version: { increment: 1 } } });
    await audit(tx, ctx, 'FINANCE_POLICY_CHANGED', ctx.tenantId, old && { thresholds: old.thresholds, version: old.version }, { thresholds, version: policy.version, reason: b.reason });
    return policy;
  };
  commands.SET_PERMISSION = async (tx, ctx, b) => {
    await authorize(ctx.actor, ctx.tenantId, 'CONFIGURE', tx);
    C.text(b.reason, 'Permission change reason');
    if (!actions.includes(b.action) || b.action === 'CONFIGURE' || typeof b.enabled !== 'boolean') C.fail('Choose a delegable finance action and enabled state', 400);
    const user = await tx.user.findFirst({ where: { id: b.userId, tenantId: ctx.tenantId, role: 'STAFF', isActive: true, deletedAt: null } });
    if (!user) C.fail('Choose active staff in this tenant', 400);
    const where = { tenantId: ctx.tenantId, userId: user.id, action: b.action };
    if (b.enabled) await tx.financePermission.upsert({ where: { tenantId_userId_action: where }, create: { ...where, grantedById: ctx.actor.id }, update: { grantedById: ctx.actor.id } });
    else await tx.financePermission.deleteMany({ where });
    await audit(tx, ctx, 'FINANCE_PERMISSION_CHANGED', user.id, null, { action: b.action, enabled: b.enabled, reason: b.reason });
    return { ...where, enabled: b.enabled };
  };
  commands.LOCK_PERIOD = async (tx, ctx, b) => {
    await authorize(ctx.actor, ctx.tenantId, 'CONFIGURE', tx);
    const currency = C.currency(b.currency), reason = C.text(b.reason, 'Lock reason');
    const lockedThrough = C.date(b.lockedThrough);
    if (/^\d{4}-\d{2}-\d{2}$/.test(b.lockedThrough)) lockedThrough.setTime(lockedThrough.getTime() + 86400000 - 1);
    if (lockedThrough > new Date()) C.fail('Only completed periods can be locked', 400);
    const old = await tx.financePeriodLock.findUnique({ where: { tenantId_currency: { tenantId: ctx.tenantId, currency } } });
    if (old && lockedThrough < old.lockedThrough) C.fail('Unlock with a reason before shortening a closed period', 409);
    const row = await tx.financePeriodLock.upsert({ where: { tenantId_currency: { tenantId: ctx.tenantId, currency } },
      create: { tenantId: ctx.tenantId, currency, lockedThrough, lockedById: ctx.actor.id, reason },
      update: { lockedThrough, lockedById: ctx.actor.id, reason } });
    await audit(tx, ctx, 'FINANCE_PERIOD_LOCKED', row.id, old && { lockedThrough: old.lockedThrough.toISOString() }, { currency, lockedThrough: lockedThrough.toISOString(), reason });
    return row;
  };
  commands.UNLOCK_PERIOD = async (tx, ctx, b) => {
    await authorize(ctx.actor, ctx.tenantId, 'CONFIGURE', tx);
    const currency = C.currency(b.currency), reason = C.text(b.reason, 'Unlock reason');
    const old = await tx.financePeriodLock.findUnique({ where: { tenantId_currency: { tenantId: ctx.tenantId, currency } } });
    if (!old) C.fail('Period is not locked', 409);
    await tx.financePeriodLock.delete({ where: { id: old.id } });
    await audit(tx, ctx, 'FINANCE_PERIOD_UNLOCKED', old.id, { currency, lockedThrough: old.lockedThrough.toISOString() }, { reason });
    return { currency, unlocked: true };
  };
  async function checkRequest(tx, ctx, kind, payload) {
    if (!Object.hasOwn(commands, kind) || configuration.has(kind) || reviews.has(kind)) C.fail('Choose a financial action for review', 400);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) C.fail('Action payload required', 400);
    if (sourceActions.has(kind)) C.scope(ctx.actor, ctx.tenantId);
    await authorize(ctx.actor, ctx.tenantId, actionFor(kind), tx);
    return C.hash({ kind, payload });
  }
  commands.REQUEST_APPROVAL = async (tx, ctx, b) => {
    const payloadHash = await checkRequest(tx, ctx, b.kind, b.payload);
    const review = await reviewContext(tx, ctx.tenantId, b.payload, C);
    const pending = await tx.financeApproval.findMany({ where: {
      tenantId: ctx.tenantId, requestedById: ctx.actor.id, kind: b.kind, payloadHash, status: 'PENDING',
    }, orderBy: { createdAt: 'asc' } });
    const unchanged = pending.find(row => C.hash(row.result?.review || {}) === C.hash(review));
    if (unchanged) return unchanged;
    const row = await tx.financeApproval.create({ data: { tenantId: ctx.tenantId, kind: b.kind, payload: b.payload, payloadHash, requestedById: ctx.actor.id, result: { review } } });
    await audit(tx, ctx, 'FINANCE_APPROVAL_REQUESTED', row.id, null, { kind: row.kind, payloadHash, revision: row.revision });
    return row;
  };
  async function pending(tx, ctx, b) {
    const row = await C.owned(tx, 'financeApproval', ctx.tenantId, b.approvalId);
    if (row.status !== 'PENDING' || row.revision !== b.revision) C.fail('Approval changed or was already reviewed; reload it', 409);
    return row;
  }
  commands.EDIT_APPROVAL = async (tx, ctx, b) => {
    const row = await pending(tx, ctx, b);
    if (row.requestedById !== ctx.actor.id) C.fail('Only the requester can edit this pending action', 403);
    const payloadHash = await checkRequest(tx, ctx, row.kind, b.payload);
    const review = await reviewContext(tx, ctx.tenantId, b.payload, C);
    const result = await tx.financeApproval.update({ where: { id: row.id }, data: { payload: b.payload, payloadHash, revision: { increment: 1 }, reviewedById: null, reviewedAt: null, reason: null, result: { review } } });
    await audit(tx, ctx, 'FINANCE_APPROVAL_EDITED', row.id, { payloadHash: row.payloadHash, revision: row.revision }, { payloadHash, revision: result.revision });
    return result;
  };
  commands.APPROVE_REQUEST = async (tx, ctx, b) => {
    await authorize(ctx.actor, ctx.tenantId, 'APPROVE', tx);
    const row = await pending(tx, ctx, b);
    if (row.requestedById === ctx.actor.id) C.fail('A different authorized person must approve this action', 403);
    const requester = await tx.user.findFirst({ where: { id: row.requestedById, isActive: true, deletedAt: null } });
    if (!requester) C.fail('Requester is no longer active', 409);
    await authorize(requester, ctx.tenantId, actionFor(row.kind), tx);
    const payloadHash = C.hash({ kind: row.kind, payload: row.payload });
    if (payloadHash !== row.payloadHash) C.fail('Approval content changed; resubmit for review', 409);
    if (C.hash(await reviewContext(tx, ctx.tenantId, row.payload, C)) !== C.hash(row.result?.review || {}))
      C.fail('Referenced financial records changed; edit and resubmit this request for review', 409);
    const approved = { ...row, reviewedById: ctx.actor.id };
    const result = JSON.parse(JSON.stringify(await commands[row.kind](tx, {
      ...ctx, key: `approval:${row.id}:${row.revision}`, kind: row.kind,
      actor: requester, payloadHash, approval: approved,
    }, row.payload)));
    await tx.financeApproval.update({ where: { id: row.id }, data: { status: 'EXECUTED', reviewedById: ctx.actor.id, reviewedAt: new Date(), result: { review: row.result?.review || {}, output: result } } });
    await audit(tx, ctx, 'FINANCE_APPROVAL_EXECUTED', row.id, null, { kind: row.kind, payloadHash, revision: row.revision, requestedById: row.requestedById });
    return { approvalId: row.id, status: 'EXECUTED', result };
  };
  commands.REJECT_REQUEST = async (tx, ctx, b) => {
    await authorize(ctx.actor, ctx.tenantId, 'APPROVE', tx);
    const row = await pending(tx, ctx, b), reason = C.text(b.reason, 'Rejection reason');
    if (row.requestedById === ctx.actor.id) C.fail('A different authorized person must review this action', 403);
    await audit(tx, ctx, 'FINANCE_APPROVAL_REJECTED', row.id, null, { reason, revision: row.revision });
    return tx.financeApproval.update({ where: { id: row.id }, data: { status: 'REJECTED', reviewedById: ctx.actor.id, reviewedAt: new Date(), reason } });
  };
}

module.exports = { authorize, beforePost, actionFor, view, install, actions, permissions, evidenceAccess };
