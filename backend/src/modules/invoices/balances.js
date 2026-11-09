const C = require('../finance/ledger/core');
async function settlement(row, db = C.prisma) {
  if (row.claimId) return require('./companyDocuments').settlement(row, db);
  if (['CANCELLED', 'AMENDED'].includes(row.status))
    return {
      amountPaid: '0.00',
      outstanding: '0.00',
      creditAmount: '0.00',
      collectionStatus: row.status,
    };
  let paid = 0n;
  if (row.paymentSectionId) {
    const allocations = await db.paymentSectionAllocation.findMany({
      where: {
        tenantId: row.tenantId,
        transaction: { sectionId: row.paymentSectionId, status: 'VERIFIED' },
      },
    });
    paid = allocations.reduce((n, a) => n + C.cents(a.amount), 0n);
  } else if (row.paymentId) {
    const payment = await db.payment.findFirst({
      where: { tenantId: row.tenantId, id: row.paymentId },
    });
    if (
      payment &&
      ['PAID', 'VERIFIED', 'PAYMENT_VERIFIED'].includes(payment.status)
    )
      paid = C.cents(payment.amount);
  } else if (row.invoiceType === 'RECEIPT') paid = C.cents(row.grandTotal);
  const due = row.status === 'DRAFT' ? 0n : C.cents(row.grandTotal);
  return {
    amountPaid: C.decimal(paid),
    outstanding: C.decimal(due > paid ? due - paid : 0n),
    creditAmount: C.decimal(
      paid > due && row.status !== 'DRAFT' ? paid - due : 0n,
    ),
    collectionStatus:
      row.status === 'DRAFT'
        ? 'DRAFT'
        : paid >= due
          ? 'SETTLED'
          : row.dueDate && row.dueDate < new Date()
            ? 'OVERDUE'
            : paid > 0n
              ? 'PARTIALLY_PAID'
              : 'UNPAID',
  };
}
module.exports = { settlement };
