const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID: id } = require('node:crypto');

test('dashboard finance and deadlines use canonical balances and authorized dated tasks', {
  skip: process.env.MASHROUTE_INTEGRATION !== '1', timeout: 60000,
}, async t => {
  assert.match(process.env.DATABASE_URL, /^postgresql:\/\/[^/]*@127\.0\.0\.1:55439\/mashroute_test(?:\?|$)/);
  process.env.JWT_SECRET = 'synthetic-analytics-widget-integration';
  const db = require('../src/config/database');
  const { execute } = require('../src/modules/finance/ledger/commands');
  const express = require('express'), app = express();
  app.use(express.json());
  app.use('/analytics', require('../src/modules/analytics/analytics.routes'));
  app.use(require('../src/middleware/error.middleware'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); await db.$disconnect(); });
  const base = `http://127.0.0.1:${server.address().port}/analytics`;
  const tenant = async () => { const tag = id(); return db.tenant.create({ data: { name: 'Synthetic widget check', slug: tag, email: `${tag}@example.invalid`, status: 'ACTIVE' } }); };
  const company = await tenant(), other = await tenant();
  const user = (role, tenantId = company.id) => db.user.create({ data: { tenantId, role, email: `${id()}@example.invalid`, password: 'unused', firstName: 'Synthetic', lastName: role } });
  const actor = await user('TENANT_ADMIN'), staff = await user('STAFF'), agentUser = await user('REGISTERED_AGENT');
  const foreignActor = await user('TENANT_ADMIN', other.id), platform = await user('SUPER_ADMIN', null);
  const university = await db.university.create({ data: { tenantId: company.id, name: 'Synthetic Widget University', country: 'Malaysia' } });
  const student = await db.student.create({ data: { tenantId: company.id, fullName: 'Visible Student', assignedStaffId: staff.id } });
  const hiddenStudent = await db.student.create({ data: { tenantId: company.id, fullName: 'Unassigned Student' } });
  const foreignStudent = await db.student.create({ data: { tenantId: other.id, fullName: 'Foreign Private Student' } });
  const application = await db.application.create({ data: { tenantId: company.id, studentId: student.id, universityId: university.id, referenceNo: `WIDGET-${id()}` } });
  const hiddenApplication = await db.application.create({ data: { tenantId: company.id, studentId: hiddenStudent.id, universityId: university.id, referenceNo: `HIDDEN-${id()}` } });
  const foreignApplication = await db.application.create({ data: { tenantId: other.id, studentId: foreignStudent.id, referenceNo: `FOREIGN-${id()}` } });
  const evidence = await db.financeEvidence.create({ data: { tenantId: company.id, fileUrl: 'https://example.invalid/synthetic', mimeType: 'application/pdf', originalName: 'synthetic.pdf', uploadedById: actor.id } });
  const common = { currency: 'MYR', effectiveAt: '2026-01-05', reason: 'Synthetic widget verification', evidenceId: evidence.id };
  const run = (kind, body = {}) => execute(actor, company.id, id(), kind, { ...common, reference: id(), ...body });
  const request = async (route, viewer = actor, headers = {}) => {
    const response = await fetch(base + route, { headers: { ...(viewer ? { Authorization: `Bearer ${require('../src/utils/tokenUtils').generateAccessToken({ id: viewer.id })}` } : {}), ...headers } });
    return { status: response.status, ...(await response.json()) };
  };
  const bank = await run('CREATE_ACCOUNT', { name: 'Widget bank' });
  const contract = await run('CONTRACT', { universityId: university.id, name: 'Widget contract', effectiveFrom: '2020-01-01', terms: { components: [{ key: 'commission', label: 'University commission', method: 'FIXED', amount: '3000.17', earningCondition: 'Enrolled', claimCondition: 'Registered', settlementMethod: 'CLAIM' }] } });
  const [component] = await run('ASSIGN_CONTRACT', { contractId: contract.id, applicationId: application.id });
  await run('RECEIPT', { kind: 'ADVANCE', universityId: university.id, componentId: component.id, accountId: bank.id, amount: '1000.03' });

  await t.test('unearned advances are excluded and currency values remain decimal strings', async () => {
    const result = await request('/finance-snapshot');
    assert.equal(result.status, 200);
    assert.equal(result.data.currency, 'MYR');
    assert.equal(result.data.companyRevenue, '0.00');
    assert.equal(result.data.commissionReceivable, '0.00');
    assert.ok(result.data.asOf);
  });

  await run('RECOGNIZE', { componentId: component.id, amount: '3000.17' });
  await run('CLAIM_ELIGIBILITY', { componentId: component.id });
  const claim = await run('CREATE_CLAIM', { universityId: university.id, componentIds: [component.id], dueDate: '2026-01-31' });
  for (const status of ['SUBMITTED', 'APPROVED']) await run('CLAIM_STATUS', { claimId: claim.id, status });
  const receipt = await run('RECEIPT', { kind: 'UNIVERSITY', universityId: university.id, accountId: bank.id, amount: '500.07' });
  await run('ALLOCATE_RECEIPT', { receiptId: receipt.id, allocations: [{ claimLineId: claim.lines[0].id, amount: '500.07' }] });
  const expense = await run('EXPENSE', { classification: 'OPERATING', category: 'Synthetic', payee: 'Synthetic supplier', amount: '100.11', dueDate: '2026-01-31' });
  await run('APPROVE_EXPENSE', { expenseId: expense.id });
  const agent = await db.agent.create({ data: { tenantId: company.id, type: 'MANAGED_AGENT', displayName: 'Synthetic agent', createdByUserId: actor.id } });
  await db.agentCommission.create({ data: { tenantId: company.id, studentId: student.id, agentId: agent.id, commissionType: 'CLAIMABLE', currency: 'MYR', agentCommission: '999.99', status: 'ELIGIBLE', createdByUserId: actor.id } });

  await t.test('earned revenue, profit and unpaid university claims reconcile without agent-liability mixing', async () => {
    const result = await request('/finance-snapshot');
    assert.equal(result.status, 200);
    assert.equal(result.data.companyRevenue, '3000.17');
    assert.equal(result.data.netOperatingProfit, '2900.06');
    assert.equal(result.data.commissionReceivable, '1500.07');
    assert.equal(result.data.overdueCommissionReceivable, '1500.07');
    assert.equal(result.data.earnedUnbilled, '0.00');
    const bdt = await request('/finance-snapshot?currency=BDT');
    assert.equal(bdt.status, 200);
    assert.equal(bdt.data.currency, 'BDT');
    assert.equal(bdt.data.companyRevenue, '0.00');
    assert.equal(bdt.data.commissionReceivable, '0.00');
  });

  await t.test('snapshot requires an authorized selected tenant and a supported currency', async () => {
    assert.equal((await request('/finance-snapshot', null)).status, 401);
    assert.equal((await request('/finance-snapshot', staff)).status, 403);
    assert.equal((await request('/finance-snapshot', agentUser)).status, 403);
    assert.equal((await request('/finance-snapshot', platform)).status, 400);
    assert.equal((await request('/finance-snapshot?currency=USD')).status, 400);
    assert.equal((await request('/finance-snapshot', foreignActor)).data.companyRevenue, '0.00');
    assert.equal((await request('/finance-snapshot', actor, { 'X-Tenant-Id': other.id })).data.companyRevenue, '3000.17');
  });

  const now = Date.now(), day = 86400000;
  const task = (title, offset, extra = {}) => db.paymentWorkflowTask.create({ data: { tenantId: company.id, applicationId: application.id,
    studentId: student.id, taskType: 'SYNTHETIC_REVIEW', title, createdById: actor.id,
    dueAt: offset === null ? null : new Date(now + offset * day), ...extra } });
  const overdue = await task('Overdue owned task', -2);
  const soon = await task('Next owned task', 1);
  const near = await task('Six days away', 6);
  await task('Beyond deadline range', 8);
  await task('Undated task', null);
  await task('Completed task', -1, { status: 'COMPLETED' });
  const unassigned = await task('Other case task', 2, { applicationId: hiddenApplication.id, studentId: hiddenStudent.id });
  await task('Foreign task', 0.5, { tenantId: other.id, applicationId: foreignApplication.id, studentId: foreignStudent.id });
  const legacy = await task('Legacy inconsistent student reference', 3, { studentId: foreignStudent.id });

  await t.test('deadlines combine overdue and next-seven-day pending work in due-date order with accurate pagination', async () => {
    const result = await request('/upcoming-deadlines');
    assert.equal(result.status, 200);
    assert.equal(result.data.total, 5);
    assert.equal(result.data.shown, 5);
    assert.deepEqual(result.data.items.map(row => row.id), [overdue.id, soon.id, unassigned.id, legacy.id, near.id]);
    assert.equal(result.data.items[0].applicationRef, application.referenceNo);
    assert.equal(result.data.items[0].studentRef, student.fullName);
    const page = await request('/upcoming-deadlines?limit=2');
    assert.equal(page.data.total, 5); assert.equal(page.data.shown, 2);
    assert.deepEqual(page.data.items.map(row => row.id), [overdue.id, soon.id]);
    assert.equal((await request('/upcoming-deadlines?view=overdue')).data.total, 1);
    assert.equal((await request('/upcoming-deadlines?view=soon')).data.total, 4);
    assert.equal((await request('/upcoming-deadlines?view=invalid')).status, 400);
  });

  await t.test('staff deadlines and reference labels stay within authorized cases and match the task-list view', async () => {
    const result = await request('/upcoming-deadlines', staff);
    assert.equal(result.status, 200);
    assert.deepEqual(result.data.items.map(row => row.id), [overdue.id, soon.id, legacy.id, near.id]);
    assert.equal(result.data.items.find(row => row.id === legacy.id).studentRef, null, 'foreign legacy link must not disclose another tenant name');
    const list = await require('../src/modules/workspace/workspace.service').listTasks(staff, company.id, { view: 'deadlines', limit: 10 });
    assert.deepEqual(result.data.items.map(row => row.id), list.rows.map(row => row.id));
    assert.equal(result.data.total, list.pagination.total);
    assert.equal((await request('/upcoming-deadlines', agentUser)).status, 403);
    assert.equal((await request('/upcoming-deadlines', null)).status, 401);
    const foreign = await request('/upcoming-deadlines', foreignActor);
    assert.equal(foreign.data.total, 1);
    assert.equal(foreign.data.items[0].studentRef, foreignStudent.fullName);
  });
});
