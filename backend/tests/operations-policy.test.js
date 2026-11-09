const test = require('node:test');
const assert = require('node:assert/strict');
const operationsPolicy = require('../src/modules/workspace/operationsPolicy');
const application = { id: 'app', tenantId: 'tenant', tuitionVerificationStatus: 'VERIFIED' };
function db(lines) {
  return {
    tenant: { findUnique: async () => ({ settings: {} }) },
    paymentFeeLine: { findMany: async query => {
      assert.equal(query.where.section.applicationId, application.id);
      assert.equal(query.include.allocations.where.transaction.status, 'VERIFIED');
      return lines;
    } },
  };
}
test('arrival tuition uses verified fee allocations, including reversals, instead of stale legacy status', async () => {
  const line = { section: { status: 'PARTIALLY_PAID' }, finalAmount: '100.00', allocations: [{ amount: '99.99' }] };
  assert.equal((await operationsPolicy(application, db([line]))).tuitionCleared, false);
  line.allocations.push({ amount: '0.01' });
  assert.equal((await operationsPolicy(application, db([line]))).tuitionCleared, true);
  line.allocations = [];
  assert.equal((await operationsPolicy(application, db([line]))).tuitionCleared, false);
  line.section.status = 'NOT_REQUIRED';
  assert.equal((await operationsPolicy(application, db([line]))).tuitionCleared, true);
  assert.equal((await operationsPolicy(application, db([]))).tuitionCleared, true, 'Legacy verification remains available when no fee ledger exists');
});
