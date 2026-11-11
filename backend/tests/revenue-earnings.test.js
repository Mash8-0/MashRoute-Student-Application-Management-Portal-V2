const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const money = require('../src/modules/revenue/revenue.money');
const service = require('../src/modules/revenue/revenue.service');

test('money values use exact two-decimal normalization without floats', () => {
  assert.equal(money.toCents('26000'), 2600000n);
  assert.equal(money.fromCents(2600000n), '26000.00');
  assert.equal(money.fromCents(-150050n), '-1500.50');
  assert.throws(() => money.toCents('1.999'), (error) => /at most 2 decimal places/.test(error.message));
  assert.throws(() => money.nonNegative(-1n, 'amount received'), (error) => /amount received cannot be negative/.test(error.message));
});

test('acceptance example: RM26,000 payment with RM23,000 university payable and RM700 agent commission', () => {
  const b = service.computeBreakdown({ amountReceived: '26000', universityPayable: '23000', agentCommission: '700' });
  assert.equal(b.grossRevenue, '3000.00');
  assert.equal(b.agentCommission, '700.00');
  assert.equal(b.netRevenue, '2300.00');
  assert.equal(b.isLoss, false);
});

test('gross revenue formula is amount received minus university payable minus direct cost', () => {
  const b = service.computeBreakdown({ amountReceived: '10000', universityPayable: '6000', directCost: '500' });
  assert.equal(b.grossRevenue, '3500.00');
});

test('net revenue formula subtracts commission, incentive, other expense, and refund from gross', () => {
  const b = service.computeBreakdown({ amountReceived: '10000', universityPayable: '2000', agentCommission: '1000', staffIncentive: '500', otherExpense: '200', refundAmount: '100' });
  assert.equal(b.grossRevenue, '8000.00');
  assert.equal(b.netRevenue, '6200.00');
});

test('university payable exceeding amount received is rejected unless explicitly acknowledged as a loss', () => {
  assert.throws(() => service.computeBreakdown({ amountReceived: '1000', universityPayable: '1500' }), (error) => /unless explicitly acknowledged as a loss/.test(error.message));
  const b = service.computeBreakdown({ amountReceived: '1000', universityPayable: '1500', acknowledgeLoss: true });
  assert.equal(b.grossRevenue, '-500.00');
  assert.equal(b.isLoss, true);
});

test('commission and expenses exceeding gross revenue are rejected unless explicitly acknowledged as a loss', () => {
  assert.throws(() => service.computeBreakdown({ amountReceived: '1000', agentCommission: '1200' }), (error) => /unless explicitly acknowledged as a loss/.test(error.message));
});

test('percentage commission rate is applied against gross revenue, not amount received', () => {
  assert.equal(service.computeEarningFromRate({ type: 'PERCENTAGE', amount: 5 }, 10000n), 500n); // 5% of RM100.00 = RM5.00
  assert.equal(service.computeEarningFromRate({ type: 'PERCENTAGE', amount: 5.5 }, 20000n), 1100n); // 5.5% of RM200.00 = RM11.00
  assert.equal(service.computeEarningFromRate({ type: 'FIXED', amount: 4500 }, 999999n), 450000n); // fixed amount ignores gross revenue
  assert.equal(service.computeEarningFromRate(null, 10000n), 0n);
});

test('revenue is idempotent per source transaction (one entry per sourceType+sourceId)', () => {
  const schema = fs.readFileSync(path.join(__dirname, '../prisma/schema.prisma'), 'utf8');
  assert.match(schema, /model RevenueEntry[\s\S]*?@@unique\(\[sourceType, sourceId\]\)/);
});

test('revenue calculation runs inside a Serializable transaction and writes an audit log entry', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue.service.js'), 'utf8');
  const transaction = fs.readFileSync(path.join(__dirname, '../src/modules/finance/ledger/transaction.js'), 'utf8');
  assert.match(source, /require\('\.\.\/finance\/ledger\/transaction'\)/);
  assert.match(transaction, /isolationLevel: 'Serializable'/);
  assert.match(source, /financialAuditLog\.create|audit\(tx,/);
  assert.match(source, /REVENUE_RECORDED/);
  assert.match(source, /REVENUE_ADJUSTED/);
});

test('recording revenue requires the underlying payment to already be paid/verified', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue.service.js'), 'utf8');
  assert.match(source, /status !== 'PAID'/);
  assert.match(source, /status !== 'VERIFIED'/g);
});

test('preview response never leaks raw BigInt cents (JSON.stringify cannot serialize BigInt)', () => {
  // Regression: previewRevenue used to spread computeBreakdown()'s entire return
  // value, including its internal `cents: {...BigInt}` debug field, straight into
  // the HTTP response — Express's res.json() then threw "Do not know how to
  // serialize a BigInt" on every single preview call — found via browser smoke test.
  assert.throws(() => JSON.stringify(service.computeBreakdown({ amountReceived: '1000' })), /BigInt/); // raw computeBreakdown() output is NOT response-safe on its own
  const { cents, ...responseSafe } = service.computeBreakdown({ amountReceived: '1000' });
  assert.doesNotThrow(() => JSON.stringify(responseSafe)); // stripping `cents` (what previewRevenue must do) makes it safe
  const source = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue.service.js'), 'utf8');
  const previewFn = source.slice(source.indexOf('async function previewRevenue'), source.indexOf('module.exports'));
  assert.match(previewFn, /const \{ cents, \.\.\.breakdown \} = computeBreakdown/);
});

test('preview works before the underlying payment is marked paid/verified (live breakdown modal)', () => {
  // Regression: previewRevenue used to call resolveSource with the strict status
  // check, so the live "Payment Revenue Breakdown" modal could never show numbers
  // (and Save Revenue Breakdown could never enable) for a still-PENDING payment —
  // found via an end-to-end browser smoke test.
  const source = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue.service.js'), 'utf8');
  assert.match(source, /resolveSource\(tenantId, sourceType, sourceId, false\)/);
  const resolveSourceFn = source.slice(source.indexOf('async function resolveSource'), source.indexOf('async function lookupRate'));
  assert.match(resolveSourceFn, /requireFinalStatus = true/);
  assert.match(resolveSourceFn, /requireFinalStatus && row\.status/);
});

test('only Tenant Admin (or Super Admin) can record or adjust revenue', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue.service.js'), 'utf8');
  assert.match(source, /Only Tenant Admin can record or edit revenue breakdowns/);
  assert.match(source, /Only Tenant Admin can adjust revenue/);
  const routes = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue.routes.js'), 'utf8');
  assert.match(routes, /confirm\/payment\/:id.*authorize\('TENANT_ADMIN', 'SUPER_ADMIN'\)/);
  assert.match(routes, /entries\/:id\/adjust.*authorize\('TENANT_ADMIN', 'SUPER_ADMIN'\)/);
});

test('existing verify()/markAsPaid() flows are called unmodified rather than reimplemented', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue.service.js'), 'utf8');
  assert.match(source, /emgsPaymentService\.verify\(/);
  assert.match(source, /studentPaymentService\.verify\(/);
  assert.match(source, /paymentService\.markAsPaid\(/);
});

test('routes are tenant-scoped and Staff/Agent do not reach admin-only aggregate endpoints without service-level checks', () => {
  const routes = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue.routes.js'), 'utf8');
  assert.match(routes, /tenantContext/);
  assert.match(routes, /req\.tenantId/);
  const queries = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue.queries.js'), 'utf8');
  assert.match(queries, /Not authorized to view revenue by university/);
  assert.match(queries, /Not authorized to view staff\/agent performance/);
  assert.match(queries, /Not authorized to view revenue trend/);
});

test('Staff and Agent scoping is derived server-side from assigned students, not client-supplied', () => {
  const queries = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue.queries.js'), 'utf8');
  assert.match(queries, /assignedStaffId: user\.id/);
  assert.match(queries, /sourceAgentId: agent\.id/);
});

test('field sanitization hides university payable, direct cost, and net revenue from non-admin viewers', () => {
  const queries = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue.queries.js'), 'utf8');
  const fn = queries.slice(queries.indexOf('function sanitizeEntry'), queries.indexOf('async function enrichEntries'));
  assert.match(fn, /universityPayable, directCost, netRevenue, \.\.\.rest/);
});

test('staff/agent only see their own earning amount, not other earners\' commission or incentive', () => {
  const queries = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue.queries.js'), 'utf8');
  const fn = queries.slice(queries.indexOf('function sanitizeEntry'), queries.indexOf('async function enrichEntries'));
  assert.match(fn, /isOwnAgent \? entry\.agentCommission : undefined/);
  assert.match(fn, /isOwnStaff \? entry\.staffIncentive : undefined/);
});

test('agent-visible student names are masked, matching the existing commission module convention', () => {
  const queries = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue.queries.js'), 'utf8');
  assert.match(queries, /maskStudentName/);
});

test('schema stores money as Decimal, never Float, on the new revenue tables', () => {
  const schema = fs.readFileSync(path.join(__dirname, '../prisma/schema.prisma'), 'utf8');
  const revenueModel = schema.slice(schema.indexOf('model RevenueEntry'), schema.indexOf('model StaffIncentive'));
  assert.doesNotMatch(revenueModel, /Float/);
  assert.match(revenueModel, /Decimal/);
  const incentiveModel = schema.slice(schema.indexOf('model StaffIncentive'), schema.indexOf('model FinancialDocumentSequence'));
  assert.doesNotMatch(incentiveModel, /Float/);
});

test('every revenue record is tenant-scoped', () => {
  const schema = fs.readFileSync(path.join(__dirname, '../prisma/schema.prisma'), 'utf8');
  const revenueModel = schema.slice(schema.indexOf('model RevenueEntry'), schema.indexOf('model StaffIncentive'));
  assert.match(revenueModel, /tenantId\s+String/);
  assert.match(revenueModel, /@@index\(\[tenantId,/);
});

test('the migration is additive only — no DROP, no column removal, no data rewrite', () => {
  const migration = fs.readFileSync(path.join(__dirname, '../prisma/migrations/20260816150000_revenue_earnings_system/migration.sql'), 'utf8');
  assert.doesNotMatch(migration, /DROP TABLE|DROP COLUMN|ALTER COLUMN.*TYPE|DELETE FROM|UPDATE "/i);
  assert.match(migration, /CREATE TABLE "RevenueEntry"/);
  assert.match(migration, /CREATE TABLE "StaffIncentive"/);
  assert.match(migration, /ADD COLUMN "agentCategory" TEXT NOT NULL DEFAULT 'STANDARD'/);
});

test('auto-created commission/incentive lands as Pending and reuses the existing AgentCommission ledger', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue.service.js'), 'utf8');
  assert.match(source, /status: 'PENDING'/);
  assert.match(source, /tx\.agentCommission\.create/);
  assert.match(source, /tx\.staffIncentive\.create/);
  assert.doesNotMatch(source, /model AgentCommission/); // sanity: didn't accidentally duplicate the schema model here
});
