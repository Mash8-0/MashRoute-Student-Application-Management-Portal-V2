import test from 'node:test';
import assert from 'node:assert/strict';
import { approvalMatchesCurrency, decimalAmount, formatAmount, minorUnits, percentageChange, recognizedExpenses, reportingPeriod } from '../src/lib/financeDashboard.js';

test('finance dashboard preserves exact cents for large and negative values', () => {
  assert.equal(formatAmount('123456789012345678.91'), '123,456,789,012,345,678.91');
  assert.equal(formatAmount('-0.05'), '-0.05');
  assert.equal(formatAmount('-123456789012345678.91'), '-123,456,789,012,345,678.91');
  assert.equal(decimalAmount(minorUnits('-12.34') + minorUnits('12.33')), '-0.01');
  assert.equal(recognizedExpenses({ directCosts: '999999999999.99', operatingExpenses: '0.02' }), '1000000000000.01');
});

test('percentage changes require a comparable nonzero positive base', () => {
  assert.equal(percentageChange('123.45', null), null);
  assert.equal(percentageChange('123.45', '0'), null);
  assert.equal(percentageChange('123.45', '-100'), null);
  assert.equal(percentageChange('125', '100'), '+25.0%');
  assert.equal(percentageChange('-25', '100'), '-125.0%');
});

test('reporting period renders the Kuala Lumpur accounting day', () => {
  assert.equal(reportingPeriod({ from: '2026-11-01', to: '2026-11-11' }), '1 Nov 2026 – 11 Nov 2026');
  assert.equal(reportingPeriod({}, { to: '2026-11-10T16:00:00.000Z' }), 'All time · through 11 Nov 2026');
});

test('source approvals use their reviewed record currency when the command contains only an ID', () => {
  const request = { payload: { transactionId: 'payment' }, result: { review: { transaction: { currency: 'BDT' } } } };
  assert.equal(approvalMatchesCurrency(request, 'MYR'), false);
  assert.equal(approvalMatchesCurrency(request, 'BDT'), true);
  assert.equal(approvalMatchesCurrency({ payload: { currency: 'MYR' } }, 'BDT'), false);
});
