// Synthetic review fixture only. Uses the same HTTP posting workflow as the portal.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const base = 'http://127.0.0.1:3001/api/v1';
const output = process.env.MASHROUTE_REVIEW_STATE
  ? path.resolve(process.env.MASHROUTE_REVIEW_STATE)
  : path.resolve(__dirname, '../../docs/qa/review-2026-11-11/finance-fixture.json');

async function main() {
  assert.equal(process.env.MASHROUTE_REVIEW_FIXTURE, '1', 'Explicit disposable preview opt-in is required');
  assert.notEqual(process.env.NODE_ENV, 'production');
  let token;
  async function request(url, body, key) {
    const form = body instanceof FormData;
    const response = await fetch(base + url, {
      method: body ? 'POST' : 'GET',
      headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(!form && body && { 'Content-Type': 'application/json' }), ...(key && { 'Idempotency-Key': key }) },
      ...(body && { body: form ? body : JSON.stringify(body) }),
    });
    const result = await response.json();
    assert.ok(response.ok, `${url}: ${response.status} ${result.message || ''}`);
    return result.data;
  }
  const auth = await request('/auth/login', { email: 'admin@mashroute.example', password: 'MashRoutePreview!2026' });
  assert.equal(auth.user.role, 'TENANT_ADMIN');
  assert.equal(auth.user.tenant?.slug, 'mashroute-upgrade-preview', 'Only the named synthetic preview tenant is permitted');
  token = auth.accessToken;
  const app = await request('/applications/preview-application-1');
  const snapshot = () => request('/finance/ledger/report?currency=MYR');
  const save = () => { fs.mkdirSync(path.dirname(output), { recursive: true }); fs.writeFileSync(output, `${JSON.stringify(state, null, 2)}\n`); };
  let state;
  if (fs.existsSync(output)) {
    state = JSON.parse(fs.readFileSync(output, 'utf8'));
    assert.equal(state.tenantId, auth.user.tenantId);
  } else {
    const opening = await snapshot();
    for (const key of ['companyRevenue', 'cashBalance', 'netOperatingProfit']) assert.equal(opening.currencies[0][key], '0.00', 'Preview finance must begin with zero balances');
    state = { tag: randomUUID(), tenantId: auth.user.tenantId, applicationId: app.id, universityId: app.universityId, effectiveAt: new Date().toISOString(), opening, steps: {} };
    save();
  }
  if (!state.evidenceId) {
    const form = new FormData();
    form.append('file', new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64')], { type: 'image/png' }), 'synthetic-finance-proof.png');
    state.evidenceId = (await request('/finance/evidence', form)).id;
    save();
  }
  async function run(name, kind, body) {
    if (state.steps[name]) return state.steps[name];
    const result = await request(`/finance/ledger/actions/${kind}`, { currency: 'MYR', effectiveAt: state.effectiveAt, reference: `review-${state.tag}-${name}`, reason: 'Synthetic review acceptance scenario', evidenceId: state.evidenceId, ...body }, `review:${state.tag}:${name}`);
    assert.notEqual(result.status, 'PENDING', 'Synthetic preview policy unexpectedly requires approval');
    state.steps[name] = result;
    save();
    return result;
  }
  const account = await run('account', 'CREATE_ACCOUNT', { name: 'Review acceptance — MYR bank' });
  const contract = await run('contract', 'CONTRACT', { universityId: app.universityId, name: 'Review acceptance — MYR 3,000 commission', effectiveFrom: '2020-01-01', terms: { components: [{ key: 'commission', label: 'University commission', method: 'FIXED', amount: '3000', earningCondition: 'Enrolment verified', claimCondition: 'Registration confirmed', settlementMethod: 'CLAIM' }] } });
  const [component] = await run('assignment', 'ASSIGN_CONTRACT', { contractId: contract.id, applicationId: app.id });
  await run('advance', 'RECEIPT', { kind: 'ADVANCE', componentId: component.id, universityId: app.universityId, accountId: account.id, amount: '1000' });
  if (!state.advance) {
    state.advance = await snapshot();
    assert.equal(state.advance.currencies[0].companyRevenue, '0.00');
    assert.equal(state.advance.currencies[0].deferredCommission, '1000.00');
    save();
  }
  await run('recognition', 'RECOGNIZE', { componentId: component.id, amount: '3000' });
  await run('eligible', 'CLAIM_ELIGIBILITY', { componentId: component.id });
  if (!state.ready) { state.ready = await snapshot(); state.readyQueue = (await request('/finance/ledger/workspace')).readyToClaim; save(); }
  if (process.argv[2] !== 'settle') {
    console.log(state.settled ? 'Synthetic fixture is already settled; historical ready-state evidence remains in the snapshot.' : 'Synthetic ready-to-claim stage saved. Run with settle after capturing the queue.');
    return;
  }
  const claim = await run('claim', 'CREATE_CLAIM', { universityId: app.universityId, componentIds: [component.id], dueDate: '2027-01-01' });
  await run('submit', 'CLAIM_STATUS', { claimId: claim.id, status: 'SUBMITTED' });
  await run('approve-claim', 'CLAIM_STATUS', { claimId: claim.id, status: 'APPROVED' });
  const receipt = await run('collection', 'RECEIPT', { kind: 'UNIVERSITY', universityId: app.universityId, accountId: account.id, amount: '2000' });
  await run('allocation', 'ALLOCATE_RECEIPT', { receiptId: receipt.id, allocations: [{ claimLineId: claim.lines[0].id, amount: '2000' }] });
  const expense = await run('expense', 'EXPENSE', { classification: 'OPERATING', category: 'Operations', payee: 'Synthetic supplier', amount: '500', dueDate: '2027-01-01' });
  await run('approve-expense', 'APPROVE_EXPENSE', { expenseId: expense.id });
  await run('pay-expense', 'PAY_EXPENSE', { expenseId: expense.id, accountId: account.id, amount: '200' });
  state.settled = await snapshot();
  for (const [key, expected] of Object.entries({ companyRevenue: '3000.00', operatingExpenses: '500.00', netOperatingProfit: '2500.00', cashBalance: '2800.00', expensePayable: '300.00', commissionReceivable: '0.00', earnedUnbilled: '0.00', deferredCommission: '0.00' })) assert.equal(state.settled.currencies[0][key], expected, key);
  save();
  console.log('Synthetic settlement verified: revenue 3000, expense 500, profit 2500, cash 2800, payable 300, commission 0 MYR.');
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
