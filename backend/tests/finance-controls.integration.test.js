const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID: id } = require('node:crypto');

test('canonical finance scenario and server approval, delegation, period and settlement controls', {
  skip: process.env.MASHROUTE_INTEGRATION !== '1', timeout: 120000,
}, async t => {
  assert.match(process.env.DATABASE_URL, /^postgresql:\/\/[^/]*@127\.0\.0\.1:55439\/mashroute_test(?:\?|$)/,
    'Finance integration may write only to the disposable local database');
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'finance-control-integration-only';
  process.env.USE_LOCAL_STORAGE = 'true';
  const C = require('../src/modules/finance/ledger/core'), db = C.prisma;
  const R = require('../src/modules/finance/ledger/reports');
  const { execute } = require('../src/modules/finance/ledger/commands');
  const express = require('express'), app = express();
  app.use(express.json());
  app.use('/api/v1', require('../src/routes'));
  app.use(require('../src/middleware/error.middleware'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); await db.$disconnect(); });
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  const token = actor => require('../src/utils/tokenUtils').generateAccessToken({ id: actor.id });
  async function http(actor, path, method = 'GET', body, key = id()) {
    const response = await fetch(base + path, { method, headers: { Authorization: `Bearer ${token(actor)}`, 'Content-Type': 'application/json', 'Idempotency-Key': key }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, ...(await response.json()) };
  }
  async function fixture() {
    const tag = id();
    const tenant = await db.tenant.create({ data: { name: 'Synthetic Finance Controls', slug: `control-${tag}`, email: `${tag}@example.invalid`, status: 'ACTIVE' } });
    const user = role => db.user.create({ data: { tenantId: tenant.id, role, email: `${id()}@example.invalid`, password: 'synthetic-unused', firstName: role, lastName: 'Review' } });
    const actor = await user('TENANT_ADMIN'), reviewer = await user('TENANT_ADMIN'), staff = await user('STAFF'), agent = await user('REGISTERED_AGENT');
    const university = await db.university.create({ data: { tenantId: tenant.id, name: 'Synthetic University', country: 'Malaysia' } });
    const student = await db.student.create({ data: { tenantId: tenant.id, fullName: 'Synthetic Student', assignedStaffId: staff.id } });
    const application = await db.application.create({ data: { tenantId: tenant.id, studentId: student.id, universityId: university.id, referenceNo: `CONTROL-${tag}`, program: 'Synthetic programme', intake: 'January 2027' } });
    const evidence = await db.financeEvidence.create({ data: { tenantId: tenant.id, fileUrl: 'https://example.invalid/proof', mimeType: 'application/pdf', originalName: 'fixture.pdf', uploadedById: actor.id } });
    const common = { currency: 'MYR', effectiveAt: '2026-01-05T04:00:00.000Z', reference: tag, reason: 'Synthetic verified review', evidenceId: evidence.id };
    const run = (kind, payload = {}, key = id(), person = actor) => execute(person, tenant.id, key, kind, { ...common, ...payload });
    const metrics = async () => (await R.report(actor, tenant.id, { currency: 'MYR' })).currencies[0];
    return { tenant, actor, reviewer, staff, agent, university, student, application, evidence, common, run, metrics };
  }
  const f = await fixture();
  let account, component, claim, expense;

  await t.test('RM1000 unearned advance then RM3000 revenue, RM500 expense and RM200 expense payment reconcile exactly', async () => {
    assert.equal((await f.metrics()).cashBalance, '0.00');
    account = await f.run('CREATE_ACCOUNT', { name: 'Synthetic MYR account' });
    const contract = await f.run('CONTRACT', { universityId: f.university.id, name: 'Advance and final claim', effectiveFrom: '2020-01-01', terms: { components: [{ key: 'commission', label: 'University commission', method: 'FIXED', amount: '3000', earningCondition: 'Enrolment verified', claimCondition: 'University registration confirmed', settlementMethod: 'CLAIM' }] } });
    [component] = await f.run('ASSIGN_CONTRACT', { contractId: contract.id, applicationId: f.application.id });
    const otherApplication = await db.application.create({ data: { tenantId: f.tenant.id, studentId: f.student.id, universityId: f.university.id, referenceNo: `OTHER-${id()}` } });
    await assert.rejects(f.run('RECEIPT', { kind: 'ADVANCE', applicationId: otherApplication.id, universityId: f.university.id, componentId: component.id, accountId: account.id, amount: '100' }), error => error.statusCode === 400);
    await f.run('RECEIPT', { kind: 'ADVANCE', universityId: f.university.id, componentId: component.id, accountId: account.id, amount: '1000', reference: `${id()}-advance` });
    assert.equal((await f.metrics()).companyRevenue, '0.00');
    assert.equal((await f.metrics()).deferredCommission, '1000.00');
    const recognitionKey = id(), payload = { componentId: component.id, amount: '3000' };
    const [first, repeated] = await Promise.all([f.run('RECOGNIZE', payload, recognitionKey), f.run('RECOGNIZE', payload, recognitionKey)]);
    assert.equal(first.id, repeated.id);
    await assert.rejects(f.run('RECOGNIZE', { ...payload, amount: '3001' }, recognitionKey), error => error.statusCode === 409);
    assert.equal((await f.metrics()).earnedUnbilled, '2000.00');
    assert.equal((await f.metrics()).deferredCommission, '0.00');
    await f.run('CLAIM_ELIGIBILITY', { componentId: component.id });
    const ready = (await R.workspace(f.actor, f.tenant.id)).readyToClaim;
    assert.deepEqual(ready.map(row => [row.componentId, row.amount, row.reason]), [[component.id, '2000.00', 'University registration confirmed']]);
    claim = await f.run('CREATE_CLAIM', { universityId: f.university.id, componentIds: [component.id], dueDate: '2026-02-01' });
    assert.equal(claim.lines[0].amount, '2000');
    await f.run('CLAIM_STATUS', { claimId: claim.id, status: 'SUBMITTED' });
    await f.run('CLAIM_STATUS', { claimId: claim.id, status: 'APPROVED' });
    const receipt = await f.run('RECEIPT', { kind: 'UNIVERSITY', universityId: f.university.id, accountId: account.id, amount: '2000', reference: `${id()}-final` });
    await f.run('ALLOCATE_RECEIPT', { receiptId: receipt.id, allocations: [{ claimLineId: claim.lines[0].id, amount: '2000' }] });
    expense = await f.run('EXPENSE', { classification: 'OPERATING', category: 'Operations', payee: 'Synthetic supplier', amount: '500', dueDate: '2026-02-01' });
    await f.run('APPROVE_EXPENSE', { expenseId: expense.id });
    await f.run('PAY_EXPENSE', { expenseId: expense.id, accountId: account.id, amount: '200' });
    const metrics = await f.metrics();
    for (const [key, value] of Object.entries({ companyRevenue: '3000.00', earnedCommission: '3000.00', operatingExpenses: '500.00', netOperatingProfit: '2500.00', cashBalance: '2800.00', expensePayable: '300.00', earnedUnbilled: '0.00', commissionReceivable: '0.00', deferredCommission: '0.00', unallocatedReceipts: '0.00' })) assert.equal(metrics[key], value, key);
    const report = await http(f.actor, '/finance/ledger/report?currency=MYR');
    assert.equal(report.status, 200); assert.deepEqual(report.data.currencies[0], metrics);
    const exported = await fetch(base + '/finance/ledger/report.csv?currency=MYR', { headers: { Authorization: `Bearer ${token(f.actor)}` } });
    assert.equal(exported.status, 200);
    assert.equal(await exported.text(), R.csv([metrics], Object.keys(metrics)).replace(/^\uFEFF/, ''));
    const lines = await db.financeJournalLine.findMany({ where: { tenantId: f.tenant.id }, include: { journal: true } });
    assert.equal(lines.reduce((n, row) => n + C.cents(row.debit) - C.cents(row.credit), 0n), 0n);
    assert.equal(lines.filter(row => row.account.startsWith('CASH:')).reduce((n, row) => n + C.cents(row.debit) - C.cents(row.credit), 0n), 280000n);
    assert.ok(report.data.journals.every(journal => journal.lines.length >= 2));
    // The workspace shows the same balances the report does: the bank account holds the cash, and the part-paid expense still owes MYR 300.
    const books = await R.workspace(f.actor, f.tenant.id);
    assert.equal(books.accounts.find(row => row.id === account.id).balance, '2800.00');
    assert.equal(books.expenses.find(row => row.id === expense.id).payableAmount, '300.00');
    assert.deepEqual(report.data.cashFlow, [{ date: '2026-01-05', currency: 'MYR', cashIn: '3000.00', cashOut: '200.00' }]);
    assert.equal(report.data.forecastComponents.find(row => row.id === component.id).forecastAmount, '0.00');
    const laterPeriod = await R.report(f.actor, f.tenant.id, { currency: 'MYR', from: '2026-02-01' });
    assert.equal(laterPeriod.currencies[0].cashBalance, '2800.00');
    assert.equal(laterPeriod.currencies[0].companyRevenue, '0.00');
    assert.equal(laterPeriod.journals.length, 0); assert.ok(laterPeriod.balanceJournals.length > 0);
    const mismatch = await R.report(f.actor, f.tenant.id, { currency: 'MYR', intake: 'Other intake', applicationId: f.application.id });
    assert.equal(mismatch.currencies[0].companyRevenue, '0.00');
  });

  await t.test('concurrent settlements cannot overpay the remaining supplier balance', async () => {
    for (const expenseId of [undefined, null, { not: '' }]) {
      const malformed = await http(f.actor, '/finance/ledger/actions/PAY_EXPENSE', 'POST', { ...f.common, expenseId, accountId: account.id, amount: '1' });
      assert.equal(malformed.status, 400, 'Missing/filter-object identifiers must not select the first tenant record');
    }
    assert.equal((await http(f.actor, '/finance/ledger/actions/constructor', 'POST', {})).status, 400);
    const outcomes = await Promise.allSettled([f.run('PAY_EXPENSE', { expenseId: expense.id, accountId: account.id, amount: '200' }), f.run('PAY_EXPENSE', { expenseId: expense.id, accountId: account.id, amount: '200' })]);
    assert.equal(outcomes.filter(row => row.status === 'fulfilled').length, 1);
    assert.equal(outcomes.find(row => row.status === 'rejected').reason.statusCode, 409);
    assert.equal((await f.metrics()).expensePayable, '100.00');
  });

  const c = await fixture();
  let controlAccount, pending;
  await t.test('ordinary staff and agents are denied; explicit read and record grants remain tenant and action scoped', async () => {
    assert.equal((await http(c.staff, '/finance/ledger/report')).status, 403);
    assert.deepEqual((await http(c.staff, '/finance/ledger/permissions')).data, []);
    for (const action of ['READ', 'RECORD']) await c.run('SET_PERMISSION', { userId: c.staff.id, action, enabled: true });
    assert.equal((await http(c.staff, '/finance/ledger/report')).status, 200);
    assert.equal((await http(c.staff, '/finance/ledger/actions/PAY_EXPENSE', 'POST', { ...c.common, expenseId: expense.id, amount: '1' })).status, 403);
    assert.equal((await http(c.staff, '/finance/ledger/actions/CONFIGURE_POLICY', 'POST', { expectedVersion: 0, thresholds: { MYR: null, BDT: null }, reason: 'Unauthorized' })).status, 403);
    await assert.rejects(c.run('SET_PERMISSION', { userId: c.agent.id, action: 'READ', enabled: true }), error => error.statusCode === 400);
    await assert.rejects(R.report(c.staff, f.tenant.id), error => error.statusCode === 403);
    assert.equal((await http(c.actor, `/finance/ledger/journals/${(await R.report(f.actor, f.tenant.id)).journals[0].id}`)).status, 404);
    controlAccount = await c.run('CREATE_ACCOUNT', { name: 'Review account' }, id(), c.staff);
    const form = new FormData(); form.set('file', new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' }), 'synthetic-evidence.pdf');
    const uploaded = await fetch(base + '/finance/evidence', { method: 'POST', headers: { Authorization: `Bearer ${token(c.staff)}` }, body: form });
    assert.equal(uploaded.status, 201);
    const evidence = (await uploaded.json()).data;
    const ownEvidence = await fetch(base + `/finance/evidence/${evidence.id}`, { headers: { Authorization: `Bearer ${token(c.staff)}` } });
    assert.equal(ownEvidence.status, 200); assert.equal(await ownEvidence.text(), '%PDF-1.4\n%%EOF');
    assert.equal((await http(f.actor, `/finance/evidence/${evidence.id}`)).status, 404);
    assert.equal((await http(c.agent, `/finance/evidence/${evidence.id}`)).status, 403);
  });

  await t.test('thresholds use authoritative currency and values; material edits require a new review', async () => {
    await c.run('CONFIGURE_POLICY', { thresholds: { MYR: '500', BDT: null }, expectedVersion: 0 });
    const draft = await c.run('EXPENSE', { classification: 'OPERATING', category: 'Controlled expense', payee: 'Synthetic supplier', amount: '500', dueDate: '2026-02-01' });
    const payload = { ...c.common, expenseId: draft.id, currency: 'BDT', amount: '1' };
    const denied = await http(c.actor, '/finance/ledger/actions/APPROVE_EXPENSE', 'POST', payload);
    assert.equal(denied.status, 409); assert.match(denied.message, /Second approval/);
    pending = await c.run('REQUEST_APPROVAL', { kind: 'APPROVE_EXPENSE', payload });
    assert.equal(pending.result.review.expenseId.amount, '500');
    assert.equal((await http(c.actor, '/finance/ledger/actions/APPROVE_REQUEST', 'POST', { approvalId: pending.id, revision: pending.revision })).status, 403);
    await db.companyExpense.update({ where: { id: draft.id }, data: { amount: '600' } });
    const changed = await http(c.reviewer, '/finance/ledger/actions/APPROVE_REQUEST', 'POST', { approvalId: pending.id, revision: pending.revision });
    assert.equal(changed.status, 409); assert.match(changed.message, /records changed/);
    pending = await c.run('EDIT_APPROVAL', { approvalId: pending.id, revision: pending.revision, payload });
    assert.equal(pending.revision, 2); assert.equal(pending.result.review.expenseId.amount, '600');
    assert.equal((await http(c.reviewer, '/finance/ledger/actions/APPROVE_REQUEST', 'POST', { approvalId: pending.id, revision: 1 })).status, 409);
    const approvalKey = id();
    const approved = await http(c.reviewer, '/finance/ledger/actions/APPROVE_REQUEST', 'POST', { approvalId: pending.id, revision: pending.revision }, approvalKey);
    assert.equal(approved.status, 201);
    const retry = await http(c.reviewer, '/finance/ledger/actions/APPROVE_REQUEST', 'POST', { approvalId: pending.id, revision: pending.revision }, approvalKey);
    assert.deepEqual(retry.data, approved.data);
    const journal = await db.financeJournal.findUnique({ where: { tenantId_sourceKey: { tenantId: c.tenant.id, sourceKey: `approval:${pending.id}:2` } } });
    assert.equal(journal.actorId, c.actor.id); assert.equal(journal.approvedById, c.reviewer.id); assert.equal(journal.currency, 'MYR');
    assert.equal((await c.metrics()).operatingExpenses, '600.00');
  });

  await t.test('revoked delegation and foreign approvers cannot execute pending actions', async () => {
    const request = await c.run('REQUEST_APPROVAL', { kind: 'RECEIPT', payload: { ...c.common, kind: 'CAPITAL', amount: '750', accountId: controlAccount.id } }, id(), c.staff);
    await c.run('SET_PERMISSION', { userId: c.staff.id, action: 'RECORD', enabled: false });
    assert.equal((await http(c.reviewer, '/finance/ledger/actions/APPROVE_REQUEST', 'POST', { approvalId: request.id, revision: 1 })).status, 403);
    assert.equal((await http(f.reviewer, '/finance/ledger/actions/APPROVE_REQUEST', 'POST', { approvalId: request.id, revision: 1 })).status, 404);
    await c.run('REJECT_REQUEST', { approvalId: request.id, revision: 1, reason: 'Synthetic rejection after access revoked' }, id(), c.reviewer);
    assert.equal((await db.financeApproval.findUnique({ where: { id: request.id } })).status, 'REJECTED');
  });

  await t.test('period locks protect all posting paths and unlocks retain audit history', async () => {
    await c.run('LOCK_PERIOD', { currency: 'MYR', lockedThrough: '2026-01-31' });
    const payload = { ...c.common, kind: 'CAPITAL', amount: '10', accountId: controlAccount.id };
    assert.equal((await http(c.actor, '/finance/ledger/actions/RECEIPT', 'POST', payload)).status, 409);
    await assert.rejects(db.$transaction(tx => C.post(tx, { tenantId: c.tenant.id, actor: c.actor, key: id(), kind: 'LEGACY_REVENUE_RECOGNITION' }, c.common, C.pair('COMMISSION_UNBILLED', 'REVENUE_FEE', 100n))), error => error.statusCode === 409 && /locked/.test(error.message));
    await c.run('UNLOCK_PERIOD', { currency: 'MYR', reason: 'Synthetic corrected closing review' });
    assert.equal((await http(c.actor, '/finance/ledger/actions/RECEIPT', 'POST', payload)).status, 201);
    const audits = await db.activityLog.findMany({ where: { tenantId: c.tenant.id, action: { in: ['FINANCE_PERIOD_LOCKED', 'FINANCE_PERIOD_UNLOCKED'] } } });
    assert.equal(audits.length, 2);
    const journal = await db.financeJournal.findFirst({ where: { tenantId: c.tenant.id, kind: 'CAPITAL_RECEIPT' } });
    await c.run('REVERSE_JOURNAL', { journalId: journal.id });
    await assert.rejects(c.run('REVERSE_JOURNAL', { journalId: journal.id }), error => error.statusCode === 409);
    assert.equal((await c.metrics()).cashBalance, '0.00');
  });

  async function paymentFixture(owner, destinationType, amount, submittedByUserId) {
    const destination = await db.paymentDestinationAccount.create({ data: { tenantId: owner.tenant.id, accountType: destinationType, label: 'Synthetic destination', accountHolderName: 'Synthetic holder', bankName: 'Synthetic bank', accountNumber: 'SYNTHETIC', maskedAccountNumber: '***', currency: 'MYR', createdByUserId: owner.actor.id, updatedByUserId: owner.actor.id } });
    const section = await db.paymentFeeSection.create({ data: { tenantId: owner.tenant.id, studentId: owner.student.id, applicationId: owner.application.id, sectionType: 'INITIAL_UNIVERSITY', currency: 'MYR', dueDate: new Date('2027-01-01'), destinationType, destinationAccountId: destination.id, destinationSnapshot: {}, createdByUserId: owner.actor.id, updatedByUserId: owner.actor.id,
      lines: { create: { tenantId: owner.tenant.id, feeCode: `TUITION-${id()}`, description: 'Synthetic tuition', baseAmount: amount, preTaxAmount: amount, sstAmount: '0', finalAmount: amount, calculationSnapshot: {} } } }, include: { lines: true } });
    const payment = await db.paymentSectionTransaction.create({ data: { tenantId: owner.tenant.id, studentId: owner.student.id, applicationId: owner.application.id, sectionId: section.id, amount, currency: 'MYR', paymentDate: new Date('2026-02-01'), paymentMethod: 'BANK_TRANSFER', paidBy: 'STUDENT', destinationType, destinationAccountId: destination.id, destinationSnapshot: {}, proofFileUrl: '/uploads/synthetic-fixture.pdf', proofHash: id(), submittedByUserId } });
    return { section, payment, allocations: [{ feeLineId: section.lines[0].id, amount }] };
  }

  await t.test('RM10000 paid directly to university clears verified obligation with zero agency cash and revenue', async () => {
    const direct = await fixture(), proof = await paymentFixture(direct, 'UNIVERSITY_ACCOUNT', '10000', direct.staff.id);
    const verified = await http(direct.actor, `/student-payments/transactions/${proof.payment.id}/verify`, 'POST', { allocations: proof.allocations });
    assert.equal(verified.status, 200); assert.equal(verified.data.totals.outstanding, '0.00');
    assert.equal((await direct.metrics()).cashBalance, '0.00'); assert.equal((await direct.metrics()).companyRevenue, '0.00');
    assert.equal(await db.financeJournal.count({ where: { tenantId: direct.tenant.id } }), 0);
    assert.equal((await http(direct.actor, `/student-payments/transactions/${proof.payment.id}/verify`, 'POST', { allocations: proof.allocations })).status, 200);
    assert.equal(await db.paymentSectionAllocation.count({ where: { transactionId: proof.payment.id } }), 1);
    const reversal = await http(direct.actor, `/student-payments/transactions/${proof.payment.id}/reverse`, 'POST', { reason: 'Synthetic correction to direct university proof' });
    assert.equal(reversal.status, 200); assert.equal(reversal.data.totals.outstanding, '10000.00');
    assert.equal((await direct.metrics()).cashBalance, '0.00');
    assert.equal((await db.financeLegacyMapping.findFirst({ where: { tenantId: direct.tenant.id, sourceId: proof.payment.id } })).status, 'THIRD_PARTY');
  });

  await t.test('student verification preserves its two-person review under a threshold policy', async () => {
    const proof = await paymentFixture(c, 'TENANT_ACCOUNT', '1000', c.staff.id);
    const concurrent = await Promise.all([http(c.actor, `/student-payments/transactions/${proof.payment.id}/verify`, 'POST', { allocations: proof.allocations }), http(c.reviewer, `/student-payments/transactions/${proof.payment.id}/verify`, 'POST', { allocations: proof.allocations })]);
    assert.ok(concurrent.every(response => response.status === 200));
    assert.equal(concurrent[0].data.receipt.id, concurrent[1].data.receipt.id);
    assert.equal(await db.paymentSectionAllocation.count({ where: { transactionId: proof.payment.id } }), 1);
    const journal = await db.financeJournal.findUnique({ where: { tenantId_sourceKey: { tenantId: c.tenant.id, sourceKey: `SECTION_TRANSACTION:${proof.payment.id}:verified` } } });
    assert.equal(journal.actorId, c.staff.id); assert.ok([c.actor.id, c.reviewer.id].includes(journal.approvedById));
    const self = await paymentFixture(c, 'TENANT_ACCOUNT', '1000', c.actor.id);
    assert.equal((await http(c.actor, `/student-payments/transactions/${self.payment.id}/verify`, 'POST', { allocations: self.allocations })).status, 409);
    assert.equal((await http(c.reviewer, `/student-payments/transactions/${self.payment.id}/verify`, 'POST', { allocations: self.allocations })).status, 200);
  });

  await t.test('partial refunds preserve the remaining deposit and reject over-refunds', async () => {
    const refund = await fixture(), bank = await refund.run('CREATE_ACCOUNT', { name: 'Refund account' });
    await refund.run('RECEIPT', { kind: 'STUDENT_DEPOSIT', applicationId: refund.application.id, accountId: bank.id, amount: '500' });
    await refund.run('REFUND_FUNDS', { liability: 'STUDENT_DEPOSIT', applicationId: refund.application.id, accountId: bank.id, amount: '200' });
    assert.equal((await refund.metrics()).studentDeposits, '300.00'); assert.equal((await refund.metrics()).cashBalance, '300.00');
    await assert.rejects(refund.run('REFUND_FUNDS', { liability: 'STUDENT_DEPOSIT', applicationId: refund.application.id, accountId: bank.id, amount: '301' }), error => error.statusCode === 409);
  });

  await t.test('cancelled drafts retain history and later earned installments can be claimed, credited and settled independently', async () => {
    const staged = await fixture(), bank = await staged.run('CREATE_ACCOUNT', { name: 'Installment account' });
    const contract = await staged.run('CONTRACT', { universityId: staged.university.id, name: 'Installment commission', effectiveFrom: '2020-01-01', terms: { components: [{ key: 'installments', label: 'Staged commission', method: 'FIXED', amount: '3000', earningCondition: 'Staged enrolment confirmation', claimCondition: 'Confirmed installment', settlementMethod: 'CLAIM' }] } });
    const [part] = await staged.run('ASSIGN_CONTRACT', { contractId: contract.id, applicationId: staged.application.id });
    await staged.run('RECOGNIZE', { componentId: part.id, amount: '1000' });
    await staged.run('CLAIM_ELIGIBILITY', { componentId: part.id });
    const claimBody = () => ({ universityId: staged.university.id, componentIds: [part.id], dueDate: '2027-01-01', reference: id() });
    const drafts = await Promise.allSettled([staged.run('CREATE_CLAIM', claimBody()), staged.run('CREATE_CLAIM', claimBody())]);
    assert.equal(drafts.filter(row => row.status === 'fulfilled').length, 1);
    assert.equal(drafts.find(row => row.status === 'rejected').reason.statusCode, 409);
    const cancelled = drafts.find(row => row.status === 'fulfilled').value;
    await staged.run('CLAIM_STATUS', { claimId: cancelled.id, status: 'CANCELLED' });
    assert.equal((await R.workspace(staged.actor, staged.tenant.id)).readyToClaim[0].amount, '1000.00');
    const first = await staged.run('CREATE_CLAIM', claimBody());
    for (const status of ['SUBMITTED', 'APPROVED']) await staged.run('CLAIM_STATUS', { claimId: first.id, status });
    await staged.run('RECOGNIZE', { componentId: part.id, amount: '2000' });
    assert.equal((await R.workspace(staged.actor, staged.tenant.id)).readyToClaim[0].amount, '2000.00');
    const second = await staged.run('CREATE_CLAIM', claimBody());
    for (const status of ['SUBMITTED', 'APPROVED']) await staged.run('CLAIM_STATUS', { claimId: second.id, status });
    assert.equal(await db.companyCommissionClaimLine.count({ where: { tenantId: staged.tenant.id, componentId: part.id } }), 3, 'Cancelled and both submitted claims remain in history');
    await staged.run('CREDIT_COMMISSION', { componentId: part.id, amount: '500' });
    const receipt = await staged.run('RECEIPT', { kind: 'UNIVERSITY', universityId: staged.university.id, accountId: bank.id, amount: '2500' });
    const claimBalances = await Promise.all([first, second].map(claim => C.balance(db, staged.tenant.id, 'COMMISSION_RECEIVABLE', 'MYR', { componentId: part.id, claimId: claim.id })));
    assert.equal(claimBalances.reduce((sum, balance) => sum + balance, 0n), 250000n);
    const reducedIndex = claimBalances.findIndex((balance, index) => balance < C.cents([first, second][index].lines[0].amount));
    const reduced = [first, second][reducedIndex];
    await assert.rejects(staged.run('ALLOCATE_RECEIPT', { receiptId: receipt.id, allocations: [{ claimLineId: reduced.lines[0].id, amount: reduced.lines[0].amount }] }), error => error.statusCode === 409);
    await assert.rejects(staged.run('ALLOCATE_RECEIPT', { receiptId: receipt.id, allocations: [{ claimLineId: first.lines[0].id, amount: '1' }, { claimLineId: first.lines[0].id, amount: '1' }] }), error => error.statusCode === 400);
    await staged.run('ALLOCATE_RECEIPT', { receiptId: receipt.id, allocations: [first, second].map((claim, index) => ({ claimLineId: claim.lines[0].id, amount: C.decimal(claimBalances[index]) })) });
    assert.equal((await staged.metrics()).companyRevenue, '2500.00');
    assert.equal((await staged.metrics()).commissionReceivable, '0.00');
    await assert.rejects(staged.run('RECEIPT', { kind: 'ADVANCE', componentId: part.id, universityId: staged.university.id, accountId: bank.id, amount: '1', reference: id() }), error => error.statusCode === 409);
    const otherBank = await staged.run('CREATE_ACCOUNT', { name: 'Internal transfer destination' });
    await staged.run('TRANSFER', { fromAccountId: bank.id, toAccountId: otherBank.id, amount: '200' });
    assert.deepEqual((await R.report(staged.actor, staged.tenant.id, { currency: 'MYR' })).cashFlow, [{ date: '2026-01-05', currency: 'MYR', cashIn: '2500.00', cashOut: '0.00' }]);
  });

  await t.test('university receipt reversals reduce commission cash in all-time and reversal-only reports and CSV', async () => {
    const reversed = await fixture(), bank = await reversed.run('CREATE_ACCOUNT', { name: 'Reversal account' });
    const receipt = await reversed.run('RECEIPT', { kind: 'UNIVERSITY', universityId: reversed.university.id, accountId: bank.id, amount: '1000' });
    const original = await db.financeJournal.findFirst({ where: { tenantId: reversed.tenant.id, lines: { some: { receiptId: receipt.id } } } });
    await reversed.run('REVERSE_JOURNAL', { journalId: original.id, effectiveAt: '2026-02-05T04:00:00.000Z' });
    assert.equal((await reversed.metrics()).cashBalance, '0.00');
    assert.equal((await reversed.metrics()).universityCommissionCash, '0.00');
    const period = await R.report(reversed.actor, reversed.tenant.id, { currency: 'MYR', from: '2026-02-01', to: '2026-02-28' });
    assert.equal(period.currencies[0].universityCommissionCash, '-1000.00');
    assert.equal(period.currencies[0].cashMovement, '-1000.00');
    assert.equal(period.currencies[0].cashBalance, '0.00');
    const exported = await fetch(base + '/finance/ledger/report.csv?currency=MYR&from=2026-02-01&to=2026-02-28', { headers: { Authorization: `Bearer ${token(reversed.actor)}` } });
    assert.equal(await exported.text(), R.csv(period.currencies, Object.keys(period.currencies[0])).replace(/^\uFEFF/, ''));
  });

  await t.test('settlement dates cannot precede their source and backdating cannot reuse later-settled funds', async () => {
    const dated = await fixture(), bank = await dated.run('CREATE_ACCOUNT', { name: 'Dated account' });
    const expense = await dated.run('EXPENSE', { classification: 'OPERATING', category: 'Dated expense', payee: 'Synthetic supplier', amount: '500', effectiveAt: '2026-02-01', dueDate: '2027-01-01' });
    await dated.run('APPROVE_EXPENSE', { expenseId: expense.id });
    await assert.rejects(dated.run('PAY_EXPENSE', { expenseId: expense.id, accountId: bank.id, amount: '100' }), error => error.statusCode === 400);
    const paid = await dated.run('PAY_EXPENSE', { expenseId: expense.id, accountId: bank.id, amount: '100', effectiveAt: '2026-02-02' });
    const paymentJournal = await db.financeJournal.findFirst({ where: { tenantId: dated.tenant.id, kind: 'PAY_EXPENSE', lines: { some: { expenseId: paid.id } } } });
    await assert.rejects(dated.run('REVERSE_JOURNAL', { journalId: paymentJournal.id }), error => error.statusCode === 400);
    const contract = await dated.run('CONTRACT', { universityId: dated.university.id, name: 'Dated claim', effectiveFrom: '2020-01-01', terms: { components: [{ key: 'dated', label: 'Dated commission', method: 'FIXED', amount: '3000', earningCondition: 'Confirmed', claimCondition: 'Confirmed', settlementMethod: 'CLAIM' }] } });
    const [part] = await dated.run('ASSIGN_CONTRACT', { contractId: contract.id, applicationId: dated.application.id });
    await dated.run('RECOGNIZE', { componentId: part.id, amount: '3000' });
    await dated.run('CLAIM_ELIGIBILITY', { componentId: part.id });
    const claim = await dated.run('CREATE_CLAIM', { universityId: dated.university.id, componentIds: [part.id], effectiveAt: '2026-02-01', dueDate: '2027-01-01' });
    await assert.rejects(dated.run('CLAIM_STATUS', { claimId: claim.id, status: 'SUBMITTED' }), error => error.statusCode === 400);
    await dated.run('CLAIM_STATUS', { claimId: claim.id, status: 'SUBMITTED', effectiveAt: '2026-02-02' });
    await dated.run('CLAIM_STATUS', { claimId: claim.id, status: 'APPROVED' });
    const receipt = await dated.run('RECEIPT', { kind: 'UNIVERSITY', universityId: dated.university.id, accountId: bank.id, amount: '1000', reference: id(), effectiveAt: '2026-02-03' });
    await assert.rejects(dated.run('ALLOCATE_RECEIPT', { receiptId: receipt.id, allocations: [{ claimLineId: claim.lines[0].id, amount: '1000' }], effectiveAt: '2026-02-02' }), error => error.statusCode === 400);
    const earlyReceipt = await dated.run('RECEIPT', { kind: 'UNIVERSITY', universityId: dated.university.id, accountId: bank.id, amount: '1000', reference: id(), effectiveAt: '2026-01-20' });
    await assert.rejects(dated.run('ALLOCATE_RECEIPT', { receiptId: earlyReceipt.id, allocations: [{ claimLineId: claim.lines[0].id, amount: '1000' }], effectiveAt: '2026-01-21' }), error => error.statusCode === 400);
    await assert.rejects(dated.run('CREDIT_COMMISSION', { componentId: part.id, amount: '1' }), error => error.statusCode === 400);
    await dated.run('RECEIPT', { kind: 'STUDENT_DEPOSIT', applicationId: dated.application.id, accountId: bank.id, amount: '1000', reference: id(), effectiveAt: '2026-02-01' });
    const refund = { liability: 'STUDENT_DEPOSIT', applicationId: dated.application.id, accountId: bank.id, amount: '100' };
    await assert.rejects(dated.run('REFUND_FUNDS', refund), error => error.statusCode === 409);
    await dated.run('REFUND_FUNDS', { ...refund, amount: '600', effectiveAt: '2026-03-01' });
    await assert.rejects(dated.run('REFUND_FUNDS', { ...refund, amount: '800', effectiveAt: '2026-02-02' }), error => error.statusCode === 409);
    await dated.run('REFUND_FUNDS', { ...refund, amount: '300', effectiveAt: '2026-02-02' });
    assert.equal((await dated.metrics()).studentDeposits, '100.00');
  });

  async function approveSource(owner, kind, payload) {
    const request = await owner.run('REQUEST_APPROVAL', { kind, payload });
    const duplicate = await owner.run('REQUEST_APPROVAL', { kind, payload });
    assert.equal(duplicate.id, request.id, 'Identical pending source requests reuse the same reviewed revision');
    const result = await http(owner.reviewer, '/finance/ledger/actions/APPROVE_REQUEST', 'POST', { approvalId: request.id, revision: request.revision });
    assert.equal(result.status, 201, JSON.stringify(result));
    return result.data.result;
  }

  await t.test('threshold reviews execute student and EMGS verification and reversals atomically through source workflows', async () => {
    const source = await fixture();
    await source.run('CONFIGURE_POLICY', { thresholds: { MYR: '100', BDT: null }, expectedVersion: 0 });
    const proof = await paymentFixture(source, 'TENANT_ACCOUNT', '1000', source.actor.id);
    const verification = await http(source.actor, `/student-payments/transactions/${proof.payment.id}/verify`, 'POST', { allocations: proof.allocations });
    assert.equal(verification.status, 409); assert.equal(verification.code, 'FINANCE_SECOND_APPROVAL_REQUIRED');
    await approveSource(source, 'VERIFY_STUDENT_PAYMENT', { transactionId: proof.payment.id, paymentType: 'SECTION_TRANSACTION', input: { allocations: proof.allocations } });
    assert.equal((await db.paymentSectionTransaction.findUnique({ where: { id: proof.payment.id } })).verifiedByUserId, source.reviewer.id);
    assert.equal((await source.metrics()).cashBalance, '1000.00');
    assert.equal((await http(source.actor, `/student-payments/transactions/${proof.payment.id}/reverse`, 'POST', { reason: 'Synthetic correction' })).status, 409);
    assert.equal((await db.paymentSectionTransaction.findUnique({ where: { id: proof.payment.id } })).status, 'VERIFIED');
    await approveSource(source, 'REVERSE_STUDENT_PAYMENT', { transactionId: proof.payment.id, paymentType: 'SECTION_TRANSACTION', reason: 'Synthetic correction' });
    assert.equal((await db.paymentSectionTransaction.findUnique({ where: { id: proof.payment.id } })).status, 'REVERSED');
    assert.equal((await source.metrics()).cashBalance, '0.00');
    assert.equal(await db.paymentSectionAllocation.count({ where: { transactionId: proof.payment.id } }), 1);
    const account = await db.applicationPaymentAccount.create({ data: { tenantId: source.tenant.id, studentId: source.student.id, applicationId: source.application.id } });
    const fee = await db.emgsFeeItem.create({ data: { tenantId: source.tenant.id, studentId: source.student.id, applicationId: source.application.id, paymentAccountId: account.id, description: 'Synthetic EMGS', amount: '500', dueDate: new Date('2027-01-01'), destinationType: 'TENANT_ACCOUNT', destinationAccountId: proof.section.destinationAccountId, destinationSnapshot: {}, createdByUserId: source.actor.id } });
    const payment = await db.emgsPaymentTransaction.create({ data: { tenantId: source.tenant.id, studentId: source.student.id, applicationId: source.application.id, feeItemId: fee.id, amount: '500', currency: 'MYR', paymentDate: new Date('2026-02-01'), paymentMethod: 'BANK_TRANSFER', paidBy: 'STUDENT', destinationType: 'TENANT_ACCOUNT', destinationAccountId: proof.section.destinationAccountId, destinationSnapshot: {}, submittedByUserId: source.actor.id } });
    await approveSource(source, 'VERIFY_STUDENT_PAYMENT', { transactionId: payment.id, paymentType: 'EMGS_TRANSACTION', input: { amount: '500' } });
    assert.equal((await http(source.actor, `/emgs-payments/transactions/${payment.id}/reverse`, 'POST', { reason: 'Synthetic EMGS correction' })).status, 409);
    await approveSource(source, 'REVERSE_STUDENT_PAYMENT', { transactionId: payment.id, paymentType: 'EMGS_TRANSACTION', reason: 'Synthetic EMGS correction' });
    assert.equal((await db.emgsPaymentTransaction.findUnique({ where: { id: payment.id } })).status, 'REFUNDED');
    assert.equal((await source.metrics()).cashBalance, '0.00');
    assert.equal(await db.financeJournal.count({ where: { tenantId: source.tenant.id, kind: 'STUDENT_COLLECTION_REVERSAL', approvedById: source.reviewer.id } }), 2);
  });

  await t.test('agent and staff earning recognition and cancellation can obtain second approval without bypassing the source', async () => {
    const source = await fixture();
    await source.run('CONFIGURE_POLICY', { thresholds: { MYR: '100', BDT: null }, expectedVersion: 0 });
    const agent = await db.agent.create({ data: { tenantId: source.tenant.id, type: 'REGISTERED_AGENT', displayName: 'Synthetic earning recipient', linkedUserId: source.agent.id, createdByUserId: source.actor.id } });
    for (const recipientType of ['AGENT', 'STAFF']) {
      const model = recipientType === 'AGENT' ? 'agentCommission' : 'staffIncentive';
      const row = await db[model].create({ data: { tenantId: source.tenant.id, studentId: source.student.id, applicationId: source.application.id, universityId: source.university.id, currency: 'MYR', status: 'ELIGIBLE', createdByUserId: source.actor.id, calculationSnapshot: { evidenceDocumentId: source.evidence.id },
        ...(recipientType === 'AGENT' ? { agentId: agent.id, commissionType: 'CLAIMABLE', agentCommission: '500' } : { staffUserId: source.staff.id, incentiveAmount: '500' }) } });
      const payload = { entitlementId: row.id, recipientType, status: 'APPROVED', reason: 'Synthetic earning approval' };
      const rejected = await http(source.actor, `/finance/entitlements/${row.id}`, 'PATCH', payload);
      assert.equal(rejected.status, 409); assert.equal(rejected.code, 'FINANCE_SECOND_APPROVAL_REQUIRED');
      assert.equal((await db[model].findUnique({ where: { id: row.id } })).status, 'ELIGIBLE');
      await approveSource(source, 'CHANGE_ENTITLEMENT', payload);
      assert.equal((await db[model].findUnique({ where: { id: row.id } })).approvedByUserId, source.reviewer.id);
      assert.equal((await db.companyExpense.findUnique({ where: { sourceKey: `${recipientType === 'AGENT' ? 'AgentCommission' : 'StaffIncentive'}:${row.id}` } })).status, 'APPROVED');
      await approveSource(source, 'CHANGE_ENTITLEMENT', { ...payload, status: 'CANCELLED', reason: 'Synthetic cancelled earning' });
      assert.equal((await db[model].findUnique({ where: { id: row.id } })).status, 'CANCELLED');
    }
    assert.equal((await source.metrics()).directCosts, '0.00');
    assert.equal((await source.metrics()).agentPayable, '0.00');
    assert.equal((await source.metrics()).staffPayable, '0.00');
  });

  await t.test('legacy movement and revenue adapters have reviewed execution paths under enabled thresholds', async () => {
    const source = await fixture(), bank = await source.run('CREATE_ACCOUNT', { name: 'Legacy review account' });
    await source.run('CONFIGURE_POLICY', { thresholds: { MYR: '100', BDT: null }, expectedVersion: 0 });
    const movement = { kind: 'EXPENSE', amount: '500', currency: 'MYR', accountId: bank.id, evidenceDocumentId: source.evidence.id, reference: id(), reason: 'Synthetic legacy expense', occurredAt: '2026-02-01T04:00:00.000Z' };
    assert.equal((await http(source.actor, '/finance/movements', 'POST', movement)).code, 'FINANCE_SECOND_APPROVAL_REQUIRED');
    const recorded = await approveSource(source, 'POST_LEGACY_MOVEMENT', movement);
    assert.equal((await db.financeMovement.findUnique({ where: { id: recorded.id } })).verifiedById, source.reviewer.id);
    await approveSource(source, 'POST_LEGACY_MOVEMENT', { ...movement, kind: 'REVERSAL', reference: id(), reversesMovementId: recorded.id });
    assert.equal((await source.metrics()).operatingExpenses, '0.00');
    const proof = await paymentFixture(source, 'TENANT_ACCOUNT', '1000', source.staff.id);
    assert.equal((await http(source.actor, `/student-payments/transactions/${proof.payment.id}/verify`, 'POST', { allocations: proof.allocations })).status, 200);
    const input = { universityPayable: '500', directCost: '0', otherExpense: '0', acknowledgeLoss: false };
    const denied = await http(source.actor, `/revenue/entries/SECTION_TRANSACTION/${proof.payment.id}`, 'POST', input);
    assert.equal(denied.status, 409); assert.equal(denied.code, 'FINANCE_SECOND_APPROVAL_REQUIRED');
    const revenue = await approveSource(source, 'RECORD_LEGACY_REVENUE', { sourceType: 'SECTION_TRANSACTION', sourceId: proof.payment.id, input });
    assert.equal((await source.metrics()).companyRevenue, '500.00');
    const patch = { refundAmount: '200', reason: 'Synthetic fee credit' };
    assert.equal((await http(source.actor, `/revenue/entries/${revenue.id}/adjust`, 'PATCH', patch)).code, 'FINANCE_SECOND_APPROVAL_REQUIRED');
    await approveSource(source, 'ADJUST_LEGACY_REVENUE', { revenueEntryId: revenue.id, input: patch });
    assert.equal((await source.metrics()).companyRevenue, '300.00');
    assert.equal((await source.metrics()).studentCredits, '200.00');
  });
});
