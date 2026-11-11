// Integrity of the synthetic ledger behind the Finance concept previews (src/design-preview).
// Run with the other unit tests:  node --test tests/*.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { CURRENCIES, TODAY, applicationDetail, buildReport, buildWorkspace, previousRange, recordsFor } from '../src/design-preview/data/ledger.js';
import { PERIODS, resolveRange } from '../src/design-preview/data/periods.js';
import { summarize } from '../src/design-preview/ui/commission.js';
import { decimalAmount, minorUnits, percentageChange } from '../src/lib/financeDashboard.js';

const M = minorUnits;
const sum = (rows, pick) => rows.reduce((total, row) => total + M(pick(row)), 0n);
const ranges = [...PERIODS.map((period) => resolveRange(period.value)), resolveRange('custom', '2026-10-05', '2026-11-09')];

test('period presets resolve to the documented ranges', () => {
  const by = Object.fromEntries(ranges.map((range) => [range.value, range]));
  assert.deepEqual([by['this-month'].from, by['this-month'].to], ['2026-11-01', TODAY]);
  assert.deepEqual([by['last-month'].from, by['last-month'].to], ['2026-10-01', '2026-10-31']);
  assert.deepEqual([by['this-quarter'].from, by['this-quarter'].to], ['2026-10-01', TODAY]);
  assert.deepEqual([by.ytd.from, by.ytd.to], ['2026-01-01', TODAY]);
  assert.equal(by.custom.title, 'Custom range');
  assert.equal(resolveRange('custom', '2026-12-01', '2026-12-31').value, 'this-month', 'a future custom range falls back to this month');
  assert.equal(resolveRange('nonsense').value, 'this-month');
});

test('profit = revenue − expenses and expenses = direct + operating, in every period and currency, to the cent', () => {
  for (const currency of CURRENCIES) for (const { from, to } of ranges) {
    const bucket = buildReport({ currency, from, to }).currencies[0];
    assert.equal(M(bucket.companyRevenue) - M(bucket.totalRecognizedExpenses), M(bucket.netOperatingProfit), `${currency} ${from}…${to} profit`);
    assert.equal(M(bucket.directCosts) + M(bucket.operatingExpenses), M(bucket.totalRecognizedExpenses), `${currency} ${from}…${to} expenses`);
  }
});

test('the records behind revenue and expenses add up to the headline figures', () => {
  for (const currency of CURRENCIES) for (const { from, to } of ranges) {
    const bucket = buildReport({ currency, from, to }).currencies[0];
    assert.equal(sum(recordsFor('companyRevenue', { currency, from, to }), (row) => row.amount), M(bucket.companyRevenue), `${currency} revenue records`);
    assert.equal(sum(recordsFor('totalRecognizedExpenses', { currency, from, to }), (row) => row.amount), M(bucket.totalRecognizedExpenses), `${currency} expense records`);
  }
});

test('the comparison is the equal-length period immediately before; a year-to-date report has no baseline', () => {
  assert.deepEqual(previousRange('2026-11-01', '2026-11-11'), { from: '2026-10-21', to: '2026-10-31' });
  const month = buildReport({ currency: 'MYR', from: '2026-11-01', to: TODAY });
  assert.equal(month.comparison.from, '2026-10-21');
  assert.equal(percentageChange(month.currencies[0].netOperatingProfit, month.comparison.currencies[0].netOperatingProfit), '+19.8%');
  const ytd = buildReport({ currency: 'MYR', from: '2026-01-01', to: TODAY });
  assert.equal(percentageChange(ytd.currencies[0].netOperatingProfit, ytd.comparison.currencies[0].netOperatingProfit), null);
});

test('negative profit keeps its sign and exact cents; a zero is a real 0.00', () => {
  const ytd = buildReport({ currency: 'BDT', from: '2026-01-01', to: TODAY }).currencies[0];
  assert.equal(ytd.netOperatingProfit, '-167964.11');
  const month = buildReport({ currency: 'BDT', from: '2026-11-01', to: TODAY }).currencies[0];
  assert.equal(month.totalRecognizedExpenses, '0.00');
  assert.equal(month.netOperatingProfit, month.companyRevenue);
});

test('the claim queue ties out: rows add up, drafts explain the gap to earned-awaiting-claim, receivables match open claims', () => {
  const workspace = buildWorkspace();
  const ready = workspace.readyToClaim.filter((row) => row.currency === 'MYR');
  assert.equal(ready.length, 9);
  assert.equal(decimalAmount(sum(ready, (row) => row.amount)), '18016.25');
  const bucket = buildReport({ currency: 'MYR', from: '2026-11-01', to: TODAY }).currencies[0];
  assert.equal(M(bucket.earnedUnbilled), sum(ready, (row) => row.amount) + M('2050.00'), 'earned awaiting claim = ready + the draft claim');
  assert.equal(bucket.commissionReceivable, '6400.00');
  assert.equal(bucket.overdueCommissionReceivable, '3200.00');
  const overdue = workspace.needsAttention.overdueClaims.filter((row) => row.currency === 'MYR');
  assert.deepEqual(overdue.map((row) => [row.reference, row.daysOverdue, row.outstanding]), [['CLM-2026-0031', 13, '3200.00']]);
  assert.equal(workspace.needsAttention.pendingApprovals.length, 3);
  assert.equal(workspace.needsAttention.unmatchedPayments.length, 1);
});

test('the partial commission reconciles and its history runs in date order', () => {
  const workspace = buildWorkspace();
  const item = workspace.readyToClaim.find((row) => row.componentId === 'c-06');
  const contract = workspace.components.find((row) => row.id === 'c-06').expectedAmount;
  const s = summarize(item, contract);
  assert.equal(s.partial, true);
  assert.equal(s.earned, s.advanceApplied + s.claimed + s.ready, 'earned = advance applied + claimed + ready to claim');
  assert.equal(decimalAmount(s.outstanding), '600.00');
  assert.equal(decimalAmount(s.cashReceived), '1900.00');
  assert.equal(decimalAmount(s.stillToEarn), '1150.00');
  assert.deepEqual(item.timeline.map((event) => event.kind), ['ADVANCE_RECEIPT', 'RECOGNIZE', 'ADVANCE_APPLIED', 'CLAIM_DRAFT', 'CLAIM_STATUS', 'RECOGNIZE', 'CLAIM_ELIGIBILITY', 'ALLOCATE_RECEIPT']);
  const dates = item.timeline.map((event) => event.effectiveAt);
  assert.deepEqual(dates, [...dates].sort());
  const plain = summarize(workspace.readyToClaim.find((row) => row.componentId === 'c-01'), '2400.00');
  assert.equal(plain.partial, false);
});

test('an empty scenario is a valid all-zero report, not an error', () => {
  const report = buildReport({ currency: 'MYR', from: '2026-11-01', to: TODAY, empty: true });
  assert.equal(report.currencies[0].netOperatingProfit, '0.00');
  assert.deepEqual(report.cashFlow, []);
  const workspace = buildWorkspace({ empty: true });
  assert.equal(workspace.readyToClaim.length, 0);
  assert.equal(workspace.needsAttention.pendingApprovals.length, 0);
});

test('applications used by the previews carry long Bangla and English names, programmes and a milestone route', () => {
  const app = applicationDetail('a-02');
  assert.match(app.student.fullName, /[ঀ-৿]/);
  assert.equal(app.student.nameLang, 'bn');
  assert.ok(app.program.length > 60);
  assert.equal(app.milestones.length, 6);
  assert.equal(applicationDetail('missing'), null);
});
