const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID: id } = require('node:crypto');

test('finance dashboard separates period earnings, dated claim balances and current operational queues', {
  skip: process.env.MASHROUTE_INTEGRATION !== '1', timeout: 60000,
}, async t => {
  assert.match(process.env.DATABASE_URL, /^postgresql:\/\/[^/]*@127\.0\.0\.1:55439\/mashroute_test(?:\?|$)/);
  const C = require('../src/modules/finance/ledger/core');
  const R = require('../src/modules/finance/ledger/reports');
  const { execute } = require('../src/modules/finance/ledger/commands');
  const db = C.prisma, tag = id();
  t.after(() => db.$disconnect());
  const tenant = await db.tenant.create({ data: { name: 'Dashboard synthetic', slug: tag, email: `${tag}@example.invalid`, status: 'ACTIVE' } });
  const makeUser = role => db.user.create({ data: { tenantId: tenant.id, role, email: `${id()}@example.invalid`, password: 'unused', firstName: 'Synthetic', lastName: role } });
  const actor = await makeUser('TENANT_ADMIN'), reviewer = await makeUser('TENANT_ADMIN'), staff = await makeUser('STAFF');
  const university = await db.university.create({ data: { tenantId: tenant.id, name: 'Dashboard University', country: 'Malaysia' } });
  const student = await db.student.create({ data: { tenantId: tenant.id, fullName: 'Dashboard Student' } });
  const application = await db.application.create({ data: { tenantId: tenant.id, studentId: student.id, universityId: university.id, referenceNo: `DASH-${tag}`, program: 'Accounting', intake: 'January 2026' } });
  const evidence = await db.financeEvidence.create({ data: { tenantId: tenant.id, fileUrl: 'https://example.invalid/synthetic', mimeType: 'application/pdf', originalName: 'synthetic.pdf', uploadedById: actor.id } });
  const common = { currency: 'MYR', effectiveAt: '2026-01-05', reference: tag, reason: 'Synthetic dashboard verification', evidenceId: evidence.id };
  const run = (kind, body = {}, user = actor) => execute(user, tenant.id, id(), kind, { ...common, ...body });
  const report = filters => R.report(actor, tenant.id, { currency: 'MYR', ...filters });
  const bank = await run('CREATE_ACCOUNT', { name: 'Dashboard bank' });
  const contract = await run('CONTRACT', { universityId: university.id, name: 'Dashboard staged contract', effectiveFrom: '2020-01-01', terms: { components: [{ key: 'commission', label: 'University commission', method: 'FIXED', amount: '5000', earningCondition: 'Enrolled', claimCondition: 'Registration confirmed', settlementMethod: 'CLAIM' }] } });
  const [component] = await run('ASSIGN_CONTRACT', { contractId: contract.id, applicationId: application.id });
  await run('RECEIPT', { kind: 'ADVANCE', universityId: university.id, componentId: component.id, accountId: bank.id, amount: '1000', effectiveAt: '2026-01-01' });
  await run('RECOGNIZE', { componentId: component.id, amount: '3000' });
  await run('CLAIM_ELIGIBILITY', { componentId: component.id });
  const claimInput = { universityId: university.id, componentIds: [component.id], dueDate: '2026-01-31T15:00:00.000Z', effectiveAt: '2026-01-06' };
  const cancelled = await run('CREATE_CLAIM', { ...claimInput, reference: `cancelled-${tag}` });
  await run('CLAIM_STATUS', { claimId: cancelled.id, status: 'CANCELLED', effectiveAt: '2026-01-06' });
  const claim = await run('CREATE_CLAIM', { ...claimInput, reference: `submitted-${tag}` });
  for (const status of ['SUBMITTED', 'APPROVED']) await run('CLAIM_STATUS', { claimId: claim.id, status, effectiveAt: '2026-01-06' });
  for (const [classification, amount] of [['DIRECT', '123.45'], ['OPERATING', '67.89']]) {
    const expense = await run('EXPENSE', { applicationId: application.id, universityId: university.id, classification, amount, category: 'Synthetic', payee: 'Synthetic supplier', dueDate: '2026-01-31' });
    await run('APPROVE_EXPENSE', { expenseId: expense.id });
  }
  const receipt = await run('RECEIPT', { kind: 'UNIVERSITY', universityId: university.id, accountId: bank.id, amount: '600.12', reference: `receipt-${tag}`, effectiveAt: '2026-01-31T16:15:00.000Z' });
  await run('ALLOCATE_RECEIPT', { receiptId: receipt.id, allocations: [{ claimLineId: claim.lines[0].id, amount: '400.11' }], effectiveAt: '2026-02-02' });
  await run('RECOGNIZE', { componentId: component.id, amount: '1000.23', effectiveAt: '2026-02-03' });

  await t.test('recognized expenses combine direct and operating costs with exact cents and period comparison', async () => {
    const january = await report({ from: '2026-01-01', to: '2026-01-31' });
    assert.equal(january.currencies[0].companyRevenue, '3000.00');
    assert.equal(january.currencies[0].totalRecognizedExpenses, '191.34');
    assert.equal(january.currencies[0].netOperatingProfit, '2808.66');
    const february = await report({ from: '2026-02-01', to: '2026-02-28', compare: true });
    assert.equal(february.currencies[0].companyRevenue, '1000.23');
    assert.equal(february.currencies[0].totalRecognizedExpenses, '0.00');
    assert.equal(february.comparison.deltas[0].totalRecognizedExpenses, '-191.34');
    assert.equal(february.currencies[0].commissionReceivable, '1599.89');
    assert.equal(february.currencies[0].earnedUnbilled, '1000.23');
    assert.equal(february.timeBasis.balancesAsOf.toISOString(), '2026-02-28T15:59:59.999Z');
  });

  await t.test('overdue begins on the next Kuala Lumpur calendar day and respects settlement as of the selected end', async () => {
    const dueDay = await report({ to: '2026-01-31' });
    assert.equal(dueDay.currencies[0].overdueCommissionReceivable, '0.00');
    assert.equal(dueDay.aging[0].isOverdue, false);
    const nextDay = await report({ to: '2026-01-31T16:00:00.000Z' });
    assert.equal(nextDay.currencies[0].overdueCommissionReceivable, '2000.00');
    assert.equal(nextDay.aging[0].daysOverdue, 1);
    assert.deepEqual(nextDay.aging[0].applicationIds, [application.id]);
    assert.equal(nextDay.aging[0].universityId, university.id);
    assert.equal((await report({ to: '2026-02-01' })).currencies[0].overdueCommissionReceivable, '2000.00');
    assert.equal((await report({ to: '2026-02-02' })).currencies[0].overdueCommissionReceivable, '1599.89');
  });

  await t.test('filters cannot pull a different application, intake, currency or tenant into balances', async () => {
    for (const filters of [{ applicationId: id() }, { intake: 'Other intake', applicationId: application.id }, { universityId: id() }, { currency: 'BDT' }]) {
      const filtered = await report({ to: '2026-02-28', ...filters });
      assert.equal(filtered.currencies[0].commissionReceivable, '0.00');
      assert.equal(filtered.currencies[0].overdueCommissionReceivable, '0.00');
      assert.deepEqual(filtered.aging, []);
    }
    await assert.rejects(R.report(actor, id()), error => error.statusCode === 403);
    await assert.rejects(R.workspace(actor, id()), error => error.statusCode === 403);
  });

  await t.test('current ready queue includes labelled chronological financial history and cancelled drafts', async () => {
    const current = await R.workspace(actor, tenant.id);
    const ready = current.readyToClaim[0];
    assert.equal(ready.amount, '1000.23');
    assert.equal(ready.universityName, university.name);
    assert.equal(ready.applicationReference, application.referenceNo);
    assert.equal(ready.studentName, 'Dashboard Student', 'a ready row names its student, so the register identifies the commission without opening it');
    assert.equal(ready.componentLabel, 'University commission');
    assert.equal(ready.eligible, true);
    assert.equal(ready.canCreateClaim, true);
    assert.equal(ready.timeline[0].kind, 'ADVANCE_RECEIPT');
    assert.equal(ready.timeline[0].amount, '1000.00');
    const earned = ready.timeline.find(row => row.kind === 'RECOGNIZE' && row.amount === '3000.00');
    assert.ok(earned);
    assert.equal(earned.title, 'Commission earned');
    assert.equal(earned.revenueEffect, '3000.00');
    assert.equal(earned.cashMovement, '0.00');
    const applied = ready.timeline.find(row => row.kind === 'ADVANCE_APPLIED');
    assert.equal(applied.amount, '1000.00');
    assert.equal(applied.journalId, earned.journalId);
    assert.equal(applied.parentEventId, earned.eventId);
    assert.equal(applied.isBreakdown, true);
    assert.equal(applied.revenueEffect, '0.00');
    assert.equal(applied.cashMovement, '0.00');
    assert.equal(new Set(ready.timeline.map(row => row.eventId)).size, ready.timeline.length);
    assert.equal(C.decimal(ready.timeline.reduce((total, row) => total + C.cents(row.revenueEffect), 0n)), '4000.23');
    assert.ok(ready.timeline.some(row => row.kind === 'CLAIM_STATUS' && row.title === 'Claim submitted' && row.amount === '2000.00'));
    assert.ok(ready.timeline.some(row => row.kind === 'ALLOCATE_RECEIPT' && row.amount === '400.11'));
    const cancelledEvent = ready.timeline.find(row => row.claimId === cancelled.id);
    assert.equal(cancelledEvent.currentStatus, 'CANCELLED');
    assert.equal(cancelledEvent.journalId, null);
    assert.deepEqual(cancelledEvent.lines, []);
    assert.ok(ready.timeline.every((row, index, all) => !index || row.effectiveAt >= all[index - 1].effectiveAt));
    assert.equal(current.needsAttention.overdueClaims[0].outstanding, '1599.89');
    assert.ok(current.asOf instanceof Date);
  });

  await t.test('historical aging follows posted receivables despite a later mutable workflow status', async () => {
    // Imported histories may carry a cancelled current status; the journal is
    // still the source of truth for the earlier reporting date.
    await db.companyCommissionClaim.update({ where: { id: claim.id }, data: { status: 'CANCELLED' } });
    try {
      const historical = await report({ to: '2026-02-01' });
      assert.equal(historical.currencies[0].commissionReceivable, '2000.00');
      assert.equal(historical.currencies[0].overdueCommissionReceivable, '2000.00');
      assert.deepEqual(historical.aging.map(row => row.id), [claim.id]);
    } finally {
      await db.companyCommissionClaim.update({ where: { id: claim.id }, data: { status: 'APPROVED' } });
    }
  });

  await t.test('unallocated receipt amount and bank reconciliation remain independent', async () => {
    const unmatched = (await R.workspace(actor, tenant.id)).needsAttention.unmatchedPayments[0];
    assert.equal(unmatched.receiptId, receipt.id);
    assert.equal(unmatched.grossAmount, '600.12');
    assert.equal(unmatched.unallocatedAmount, '200.01');
    assert.equal(unmatched.canAllocate, true);
    assert.equal(unmatched.canReconcile, true);
    assert.equal(unmatched.reconciledAt, null);
    await run('RECONCILE_RECEIPT', { receiptId: receipt.id, effectiveAt: '2026-02-03' });
    const reconciled = (await R.workspace(actor, tenant.id)).needsAttention.unmatchedPayments[0];
    assert.equal(reconciled.unallocatedAmount, '200.01');
    assert.equal(reconciled.canReconcile, false);
    assert.ok(reconciled.reconciledAt);
  });

  await t.test('attention actions respect grants and a requester cannot review their own pending action', async () => {
    const pending = await run('REQUEST_APPROVAL', { kind: 'RECEIPT', payload: { ...common, kind: 'CAPITAL', accountId: bank.id, amount: '10' } });
    const own = (await R.workspace(actor, tenant.id)).needsAttention.pendingApprovals[0];
    assert.equal(own.id, pending.id); assert.equal(own.canReview, false); assert.equal(own.canEdit, true);
    assert.equal((await R.workspace(reviewer, tenant.id)).needsAttention.pendingApprovals[0].canReview, true);
    await run('SET_PERMISSION', { userId: staff.id, action: 'READ', enabled: true });
    const delegated = await R.workspace(staff, tenant.id);
    assert.deepEqual(delegated.needsAttention.pendingApprovals, []);
    assert.equal(delegated.needsAttention.unmatchedPayments[0].canAllocate, false);
    assert.equal(delegated.needsAttention.unmatchedPayments[0].canReconcile, false);
    assert.equal(delegated.needsAttention.overdueClaims[0].canReview, false);
    assert.equal(delegated.readyToClaim[0].canCreateClaim, false);
  });

  await t.test('future-dated financial actions are rejected without inflating the current operational queue', async () => {
    await assert.rejects(run('RECOGNIZE', { componentId: component.id, amount: '99.77', effectiveAt: '2099-01-01' }), error => error.statusCode === 400);
    const current = await R.workspace(actor, tenant.id);
    assert.equal(current.readyToClaim[0].amount, '1000.23');
    assert.ok(current.readyToClaim[0].timeline.every(row => row.effectiveAt <= current.asOf));
    assert.equal((await report({ to: '2099-01-01' })).currencies[0].earnedUnbilled, '1000.23');
  });

  await t.test('advance timeline separates actual cash from gross advance and deductions', async () => {
    await run('RECEIPT', { kind: 'ADVANCE', universityId: university.id, componentId: component.id, accountId: bank.id,
      amount: '100.00', bankCharges: '1.23', withholding: '4.56', reference: `net-advance-${tag}`, effectiveAt: '2026-02-04' });
    const ready = (await R.workspace(actor, tenant.id)).readyToClaim[0];
    const advance = ready.timeline.find(row => row.reference === `net-advance-${tag}`);
    assert.equal(advance.title, 'Advance cash received');
    assert.equal(advance.amount, '94.21');
    assert.equal(advance.cashMovement, '94.21');
    assert.equal(advance.advanceAmount, '100.00');
    assert.equal(advance.revenueEffect, '0.00');
    assert.equal(ready.amount, '1000.23');
  });
});
