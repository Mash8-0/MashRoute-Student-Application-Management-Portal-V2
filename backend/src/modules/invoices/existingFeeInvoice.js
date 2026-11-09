const C = require('../finance/ledger/core'),
  { randomUUID } = require('node:crypto');
async function create(actor, tenantId, app, student, body, existingTx) {
  const action = async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`fee-invoice:${body.paymentSectionId}`}))`;
    const section = await tx.paymentFeeSection.findFirst({
      where: {
        id: body.paymentSectionId,
        tenantId,
        applicationId: app.id,
        status: { notIn: ['CANCELLED', 'NOT_REQUIRED', 'NOT_CONFIGURED'] },
      },
      include: { lines: true },
    });
    if (!section) C.fail('Existing fee section is unavailable', 404);
    const existing = await tx.invoice.findFirst({
      where: {
        tenantId,
        paymentSectionId: section.id,
        status: { notIn: ['CANCELLED', 'AMENDED'] },
      },
    });
    if (existing) return existing;
    const total = C.decimal(
        section.lines.reduce((n, r) => n + C.cents(r.finalAmount), 0n),
      ),
      tax = C.decimal(
        section.lines.reduce((n, r) => n + C.cents(r.sstAmount), 0n),
      );
    return tx.invoice.create({
      data: {
        id: randomUUID(),
        tenantId,
        applicationId: app.id,
        studentId: student.id,
        paymentSectionId: section.id,
        billToType: 'STUDENT',
        billToSnapshot: {
          name: student.fullName,
          email: student.email,
          existingObligation: true,
        },
        invoiceType: 'TUITION',
        amount: total,
        subtotal: C.decimal(C.cents(total) - C.cents(tax)),
        sstAmount: tax,
        grandTotal: total,
        currency: section.currency,
        dueDate: section.dueDate,
        status: 'DRAFT',
        paymentAccountSnapshot: section.destinationSnapshot,
        destinationAccountId: section.destinationAccountId,
        paymentDestinationType: section.destinationType,
        studentName: student.fullName,
        studentEmail: student.email,
        createdById: actor.id,
        updatedAt: new Date(),
        InvoiceItem: {
          create: section.lines.map((l, index) => ({
            id: randomUUID(),
            description: l.description,
            quantity: 1,
            unitPrice: String(l.preTaxAmount),
            amount: String(l.preTaxAmount),
            sortOrder: index,
            updatedAt: new Date(),
          })),
        },
      },
    });
  };
  return existingTx
    ? action(existingTx)
    : C.prisma.$transaction(action, { isolationLevel: 'Serializable' });
}
module.exports = { create };
