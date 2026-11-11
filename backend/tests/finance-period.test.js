const test = require('node:test');
const assert = require('node:assert/strict');
const { date, asOfDate } = require('../src/modules/finance/ledger/core');
const { period } = require('../src/modules/finance/ledger/reports');

test('finance dates reject impossible calendar dates instead of silently moving postings into another period', () => {
  for (const value of ['2026-02-29', '2026-02-31T12:00:00Z', '2026-04-31', '2026-13-01', 'not-a-date'])
    assert.throws(() => date(value), error => error.statusCode === 400);
  assert.equal(date('2024-02-29').toISOString(), '2024-02-28T16:00:00.000Z');
});

test('finance reporting days include the full Kuala Lumpur day and reject reversed periods', () => {
  const window = period({ from: '2026-11-01', to: '2026-11-30' });
  assert.equal(window.from.toISOString(), '2026-10-31T16:00:00.000Z');
  assert.equal(window.to.toISOString(), '2026-11-30T15:59:59.999Z');
  assert.equal(asOfDate('2026-11-30').toISOString(), '2026-11-30T15:59:59.999Z');
  assert.equal(asOfDate('2026-11-30T02:00:00.000Z').toISOString(), '2026-11-30T02:00:00.000Z');
  assert.throws(() => period({ from: '2026-12-01', to: '2026-11-30' }), error => error.statusCode === 400);
});
