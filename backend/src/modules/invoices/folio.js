const C = require('../finance/ledger/core');
async function folio(
  actor,
  tenantId,
  applicationId,
  filters = {},
  db = C.prisma,
) {
  const app = await C.access.application(actor, tenantId, applicationId, db),
    ccy = C.currency(filters.currency || 'MYR'),
    { from, to } = require('../finance/ledger/reports').period(filters);
  const [
    sections,
    fees,
    sectionPayments,
    emgsPayments,
    invoices,
    reversals,
    audits,
    student,
    tenant,
  ] = await Promise.all([
    db.paymentFeeSection.findMany({
      where: { tenantId, applicationId, currency: ccy },
      include: { lines: true },
    }),
    db.emgsFeeItem.findMany({
      where: { tenantId, applicationId, currency: ccy },
    }),
    db.paymentSectionTransaction.findMany({
      where: {
        tenantId,
        applicationId,
        currency: ccy,
        status: { in: ['VERIFIED', 'REVERSED'] },
      },
    }),
    db.emgsPaymentTransaction.findMany({
      where: {
        tenantId,
        applicationId,
        currency: ccy,
        status: { in: ['VERIFIED', 'REFUNDED'] },
      },
    }),
    db.invoice.findMany({ where: { tenantId, applicationId, currency: ccy } }),
    db.emgsPaymentReversal.findMany({
      where: { tenantId, applicationId, status: 'COMPLETED' },
    }),
    db.financialAuditLog.findMany({
      where: {
        tenantId,
        entityType: 'PAYMENT_TRANSACTION',
        action: 'REVERSED',
      },
    }),
    db.student.findFirst({ where: { id: app.studentId, tenantId } }),
    db.tenant.findUnique({ where: { id: tenantId } }),
  ]);
  const events = [];
  const add = (date, reference, description, debit, credit) =>
    events.push({
      date: new Date(date),
      reference,
      description,
      debit: C.decimal(debit),
      credit: C.decimal(credit),
    });
  for (const section of sections) {
    const linked = invoices.filter((i) => i.paymentSectionId === section.id);
    if (linked.length && !linked.some((i) => i.issuedAt)) continue;
    const n = section.lines.reduce(
      (sum, l) => sum + C.cents(l.finalAmount),
      0n,
    );
    if (!n) continue;
    const issued = linked
      .filter((i) => i.issuedAt)
      .sort((a, b) => a.issuedAt - b.issuedAt)[0];
    add(
      issued?.issuedAt || section.createdAt,
      issued?.invoiceNo || section.id,
      section.customLabel || section.sectionType,
      n,
      0n,
    );
    if (section.cancelledAt)
      add(section.cancelledAt, section.id, 'Fee cancellation', 0n, n);
  }
  for (const fee of fees) {
    if (fee.status === 'NOT_REQUIRED') continue;
    add(fee.createdAt, fee.id, 'EMGS fee', C.cents(fee.amount), 0n);
    if (fee.cancelledAt)
      add(
        fee.cancelledAt,
        fee.id,
        'EMGS fee cancellation',
        0n,
        C.cents(fee.amount),
      );
  }
  for (const payment of [...sectionPayments, ...emgsPayments]) {
    if (!payment.verifiedAt) continue;
    add(
      payment.paymentDate || payment.verifiedAt,
      payment.transactionReference || payment.id,
      payment.destinationType === 'TENANT_ACCOUNT'
        ? 'Verified student payment'
        : 'Verified third-party settlement',
      0n,
      C.cents(payment.amount),
    );
    const reversal =
      reversals.find((r) => r.transactionId === payment.id) ||
      audits.find((r) => r.entityId === payment.id);
    if (reversal)
      add(
        reversal.createdAt,
        payment.id,
        'Payment reversal',
        C.cents(payment.amount),
        0n,
      );
  }
  events.sort(
    (a, b) => a.date - b.date || a.reference.localeCompare(b.reference),
  );
  let running = 0n,
    opening = 0n;
  const rows = [];
  for (const event of events) {
    if (event.date > to) continue;
    running += C.cents(event.debit) - C.cents(event.credit);
    if (from && event.date < from) {
      opening = running;
      continue;
    }
    rows.push({ ...event, balance: C.decimal(running) });
  }
  return {
    applicationId,
    reference: app.referenceNo,
    currency: ccy,
    from,
    to,
    openingBalance: C.decimal(opening),
    closingBalance: C.decimal(running),
    rows,
    student: { name: student.fullName, email: student.email },
    issuer: { name: tenant.name, address: tenant.address, email: tenant.email },
    policy:
      'Fee account only. Third-party settlements reduce the student balance without creating company cash.',
  };
}
async function pdf(data) {
  return require('../../services/invoicePdf').generateInvoicePdf({
    invoice: {
      id: data.applicationId,
      invoiceNo: `FOLIO-${data.reference}`,
      invoiceType: 'FOLIO',
      status: 'ISSUED',
      billToSnapshot: data.student,
      currency: data.currency,
      issueDate: data.to,
      referenceNo: data.reference,
      notes: `Opening balance: ${data.currency} ${data.openingBalance}. ${data.policy}`,
      subtotal: data.closingBalance,
      grandTotal: data.closingBalance,
      items: data.rows.map((row) => ({
        description: `${new Date(row.date).toLocaleDateString('en-GB', { timeZone: 'Asia/Kuala_Lumpur' })} · ${row.reference}\n${row.description}`,
        quantity: row.debit,
        unitPrice: row.credit,
        amount: row.balance,
      })),
    },
    tenant: data.issuer,
  });
}
module.exports = { folio, pdf };
