import test from 'node:test';
import assert from 'node:assert/strict';
import { decimalAmount, minorUnits } from '../../../lib/financeDashboard.js';

// Pure-function commission lifecycle calculator
export function calculateCommissionLifecycle({
  earned = '5000.00',
  expenses = [
    { category: 'Air ticket subsidy', amount: '500.00' },
    { category: 'Accommodation deposit', amount: '300.00' },
    { category: 'EMGS / visa waiver fee', amount: '200.00' },
  ],
  advanceReceived = '2000.00',
  settlementReceived = '2000.00',
} = {}) {
  const earnedUnits = minorUnits(earned);
  const expensesList = Array.isArray(expenses)
    ? expenses
    : Object.entries(expenses).map(([category, amount]) => ({ category, amount }));
  const totalExpensesUnits = expensesList.reduce((sum, e) => sum + minorUnits(e.amount ?? '0'), 0n);
  const claimableUnits = earnedUnits - totalExpensesUnits;
  const advanceUnits = minorUnits(advanceReceived);
  const advanceAppliedUnits = advanceUnits;
  const remainingToCollectUnits = claimableUnits - advanceAppliedUnits;
  const settlementUnits = minorUnits(settlementReceived);
  const cashReceivedUnits = advanceUnits + settlementUnits;
  const balanceUnits = claimableUnits - cashReceivedUnits;
  const netOperatingProfitUnits = earnedUnits - totalExpensesUnits;
  const revenueUnits = earnedUnits; // recognized once, not advance + settlement

  return {
    revenue: decimalAmount(revenueUnits),
    earned: decimalAmount(earnedUnits),
    totalExpenses: decimalAmount(totalExpensesUnits),
    expenses: expensesList,
    claimable: decimalAmount(claimableUnits),
    advanceReceived: decimalAmount(advanceUnits),
    advanceApplied: decimalAmount(advanceAppliedUnits),
    remainingToCollect: decimalAmount(remainingToCollectUnits),
    settlementReceived: decimalAmount(settlementUnits),
    cashReceived: decimalAmount(cashReceivedUnits),
    balance: decimalAmount(balanceUnits),
    netOperatingProfit: decimalAmount(netOperatingProfitUnits),
  };
}

test('commission lifecycle traces earned, student expenses, claimable, cash flow and fully settled state', () => {
  // Aisha Rahman (SAMPLE-0001) lifecycle model:
  // Commission earned from university: RM 5,000 (revenue, recognized once)
  // Student-linked expenses:
  //   Air ticket subsidy: RM 500
  //   Accommodation deposit: RM 300
  //   EMGS / visa waiver fee: RM 200
  // Total expenses: RM 1,000
  // Upfront advance received: RM 2,000
  // Final settlement received: RM 2,000

  const lifecycle = calculateCommissionLifecycle({
    earned: '5000.00',
    expenses: [
      { category: 'Air ticket subsidy', amount: '500.00' },
      { category: 'Accommodation deposit', amount: '300.00' },
      { category: 'EMGS / visa waiver fee', amount: '200.00' },
    ],
    advanceReceived: '2000.00',
    settlementReceived: '2000.00',
  });

  // Verify total expenses = RM 1,000
  assert.equal(lifecycle.totalExpenses, '1000.00');

  // Verify claimable = earned(5000) - expenses(1000) = 4000
  assert.equal(lifecycle.claimable, '4000.00');

  // Verify advance received = 2000 and applied against claimable = 2000
  assert.equal(lifecycle.advanceReceived, '2000.00');
  assert.equal(lifecycle.advanceApplied, '2000.00');

  // Verify remaining to collect = 2000
  assert.equal(lifecycle.remainingToCollect, '2000.00');

  // Verify cashReceived = advance(2000) + settlement(2000) = 4000
  assert.equal(lifecycle.cashReceived, '4000.00');

  // Verify balance = claimable(4000) - cashReceived(4000) = 0
  assert.equal(lifecycle.balance, '0.00');

  // Verify revenue is recorded as 5000 (not 4000, not 7000)
  assert.equal(lifecycle.revenue, '5000.00');
  assert.notEqual(lifecycle.revenue, '4000.00');
  assert.notEqual(lifecycle.revenue, '7000.00');

  // Verify net operating profit = earned(5000) - expenses(1000) = 4000
  assert.equal(lifecycle.netOperatingProfit, '4000.00');
});

test('commission lifecycle handles partial / unsettled state before final settlement', () => {
  const lifecycle = calculateCommissionLifecycle({
    earned: '5000.00',
    expenses: [
      { category: 'Air ticket subsidy', amount: '500.00' },
      { category: 'Accommodation deposit', amount: '300.00' },
      { category: 'EMGS / visa waiver fee', amount: '200.00' },
    ],
    advanceReceived: '2000.00',
    settlementReceived: '0.00',
  });

  assert.equal(lifecycle.claimable, '4000.00');
  assert.equal(lifecycle.cashReceived, '2000.00');
  // Before final settlement, balance outstanding is 2000.00
  assert.equal(lifecycle.balance, '2000.00');
  assert.equal(lifecycle.revenue, '5000.00');
});
