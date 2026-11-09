const C = require('./core');

// The expense's cash lines include partial payouts and their reversals.
// Historical rows without a mapped expense retain their original paid status.
async function balances(tenantId, rows, type, db = C.prisma) {
  const expenses = await db.companyExpense.findMany({
    where: {
      tenantId,
      sourceKey: { in: rows.map((row) => `${type}:${row.id}`) },
    },
  });
  const lines = await db.financeJournalLine.findMany({
    where: {
      tenantId,
      expenseId: { in: expenses.map((row) => row.id) },
      account: { startsWith: 'CASH:' },
    },
  });
  return new Map(
    rows.map((row) => {
      const amount =
        type === 'AgentCommission'
          ? C.cents(row.agentCommission) + C.cents(row.bonusAmount || '0')
          : C.cents(row.incentiveAmount);
      const expense = expenses.find(
        (item) => item.sourceKey === `${type}:${row.id}`,
      );
      const paid = expense
        ? lines
            .filter((line) => line.expenseId === expense.id)
            .reduce(
              (sum, line) => sum + C.cents(line.credit) - C.cents(line.debit),
              0n,
            )
        : row.status === 'PAID'
          ? amount
          : 0n;
      const cancelled = [
        'CANCELLED',
        'REJECTED',
        'NOT_ELIGIBLE',
        'REVERSED',
      ].includes(row.status);
      return [
        row.id,
        { amount, paid, pending: cancelled ? 0n : amount - paid },
      ];
    }),
  );
}
module.exports = { balances };
