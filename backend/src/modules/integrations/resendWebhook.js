const { Resend } = require('resend');
const prisma = require('../../config/database');
const statuses = {
  'email.sent': 'ACCEPTED',
  'email.delivered': 'DELIVERED',
  'email.bounced': 'BOUNCED',
  'email.complained': 'COMPLAINED',
  'email.failed': 'FAILED',
};
async function applyEvents(providerId, db = prisma) {
  return db.$transaction(
    async (tx) => {
      const delivery = await tx.notificationDelivery.findUnique({
        where: { providerId },
      });
      if (!delivery) return { pending: true };
      const events = await tx.emailProviderEvent.findMany({
        where: { providerId },
        orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
      });
      let status = delivery.status,
        at = delivery.statusEventAt;
      for (const event of events) {
        const next = statuses[event.eventType];
        if (
          next &&
          status !== 'COMPLAINED' &&
          !(status === 'BOUNCED' && next !== 'COMPLAINED') &&
          (!at ||
            event.occurredAt >= at ||
            ['BOUNCED', 'COMPLAINED'].includes(next)) &&
          !(
            next === 'ACCEPTED' &&
            ['DELIVERED', 'BOUNCED', 'COMPLAINED', 'FAILED'].includes(status)
          )
        ) {
          status = next;
          at = event.occurredAt;
        }
      }
      await tx.notificationDelivery.update({
        where: { id: delivery.id },
        data: { status, statusEventAt: at },
      });
      await tx.emailProviderEvent.updateMany({
        where: { providerId, appliedAt: null },
        data: { appliedAt: new Date() },
      });
      return { status };
    },
    { isolationLevel: 'Serializable' },
  );
}
async function receive(req, res) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret)
    return res.status(503).json({ message: 'Webhook is not configured' });
  let payload;
  try {
    if (!Buffer.isBuffer(req.rawBody)) throw new Error('Raw body required');
    payload = new Resend(
      process.env.RESEND_API_KEY || 're_verification_only',
    ).webhooks.verify({
      payload: req.rawBody.toString('utf8'),
      headers: {
        id: req.get('svix-id'),
        timestamp: req.get('svix-timestamp'),
        signature: req.get('svix-signature'),
      },
      webhookSecret: secret,
    });
  } catch {
    return res.status(400).json({ message: 'Invalid webhook signature' });
  }
  const providerId = payload.data?.email_id;
  const occurredAt = new Date(payload.created_at);
  if (
    !providerId ||
    Number.isNaN(occurredAt.getTime()) ||
    typeof payload.type !== 'string'
  )
    return res.status(400).json({ message: 'Invalid email event' });
  const id = `resend:${req.get('svix-id')}`;
  await prisma.emailProviderEvent.upsert({
    where: { id },
    create: { id, providerId, eventType: payload.type, occurredAt },
    update: {},
  });
  await applyEvents(providerId);
  res.json({ received: true });
}
module.exports = { receive, applyEvents, statuses };
