const C = require('../finance/ledger/core');
async function queue(actor, tenantId, invoiceId, db = C.prisma) {
  C.scope(actor, tenantId);
  return db.$transaction(async (tx) => {
    const invoice = await C.owned(tx, 'invoice', tenantId, invoiceId);
    if (!invoice.studentId || !invoice.applicationId || invoice.claimId)
      C.fail(
        'Company documents are available as private downloads. Student delivery requires a student invoice.',
        422,
      );
    await C.access.application(actor, tenantId, invoice.applicationId, tx);
    if (
      !invoice.pdfUrl ||
      ['DRAFT', 'CANCELLED', 'AMENDED'].includes(invoice.status)
    )
      C.fail('Issue the current invoice before sending', 409);
    const eventKey = `invoice:${invoice.id}:${invoice.invoiceNo}:EMAIL`;
    const event = await tx.notificationEvent.upsert({
      where: { eventKey },
      create: {
        tenantId,
        applicationId: invoice.applicationId,
        eventKey,
        eventType: 'INVOICE_DELIVERY',
        status: 'COMPLETED',
        processedAt: new Date(),
        payload: { invoiceId, actorId: actor.id },
      },
      update: {},
    });
    const key = {
      eventId: event.id,
      recipientId: invoice.studentId,
      channel: 'EMAIL',
    };
    const delivery = await tx.notificationDelivery.upsert({
      where: { eventId_recipientId_channel: key },
      create: { ...key, tenantId },
      update: {},
    });
    await tx.invoiceAuditLog.create({
      data: {
        id: require('node:crypto').randomUUID(),
        tenantId,
        userId: actor.id,
        entityType: 'Invoice',
        entityId: invoiceId,
        action: 'EMAIL_REQUESTED',
        newValue: { deliveryId: delivery.id, status: delivery.status },
      },
    });
    return {
      id: delivery.id,
      status: delivery.status,
      message:
        process.env.OUTBOUND_MESSAGING_ENABLED === 'true'
          ? 'Email queued; acceptance and delivery will be recorded separately.'
          : 'Email queued. Outbound delivery is disabled; nothing has been sent.',
    };
  });
}
module.exports = { queue };
