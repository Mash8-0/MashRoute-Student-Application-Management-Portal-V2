const router = require('express').Router();
const { authenticate } = require('../../middleware/auth.middleware');
const { tenantContext } = require('../../middleware/tenant.middleware');
const wrap = require('../../utils/asyncHandler');
const Api = require('../../utils/apiResponse');
const access = require('../../security/access');
const service = require('./integration.service');
const prisma = require('../../config/database');
router.post('/resend/webhook', wrap(require('./resendWebhook').receive));
router.use(authenticate, tenantContext);
router.use((req, _res, next) => {
  try {
    if (!access.admin(req.user))
      access.fail('Administrator access required', 403);
    access.tenantScope(req.user, req.tenantId);
    next();
  } catch (err) {
    next(err);
  }
});
router.get(
  '/',
  wrap(async (req, res) =>
    Api.success(res, await service.diagnostics(req.user, req.tenantId)),
  ),
);
router.post(
  '/check/:provider',
  wrap(async (req, res) =>
    Api.success(
      res,
      await service.checkProvider(req.user, req.params.provider),
    ),
  ),
);
router.post(
  '/drive/synthetic-check',
  wrap(async (req, res) =>
    Api.success(res, await service.syntheticDriveCheck(req.user)),
  ),
);
router.patch(
  '/policy',
  wrap(async (req, res) =>
    Api.success(
      res,
      await service.saveTenantPolicy(req.user, req.tenantId, req.body),
    ),
  ),
);
router.get(
  '/email-preview',
  wrap(async (req, res) => {
    const tenant = req.tenantId
      ? await prisma.tenant.findUnique({ where: { id: req.tenantId } })
      : null;
    Api.success(
      res,
      require('../../services/communicationTemplate').render({
        companyName: tenant?.name,
        message:
          'This is a synthetic preview. No student information is included.',
        action: 'Open portal',
      }),
    );
  }),
);
router.post(
  '/test-email',
  wrap(async (req, res) =>
    Api.success(res, await testSend(req.user, req.tenantId, req.body)),
  ),
);
async function testSend(actor, tenantId, body) {
  service.operator(actor);
  const {
    isValidEmail,
    sendNotificationEmail,
  } = require('../../services/emailService');
  const to = String(body.to || '')
    .trim()
    .toLowerCase();
  if (!isValidEmail(to) || !/^[\w-]{16,100}$/.test(body.operationId || ''))
    access.fail('Provide a test address and stable operation ID', 400);
  const scope = tenantId || 'platform';
  const key = `test:${scope}:${body.operationId}`;
  const event = await prisma.notificationEvent.upsert({
    where: { eventKey: key },
    create: {
      tenantId: scope,
      eventKey: key,
      eventType: 'OPERATOR_TEST',
      status: 'PROCESSED',
      payload: { to, actorId: actor.id },
    },
    update: {},
  });
  if (event.payload.to !== to || event.payload.actorId !== actor.id)
    access.fail('Operation ID was used for a different test', 409);
  const row = await prisma.notificationDelivery.upsert({
    where: {
      eventId_recipientId_channel: {
        eventId: event.id,
        recipientId: actor.id,
        channel: 'EMAIL',
      },
    },
    create: {
      tenantId: scope,
      eventId: event.id,
      recipientId: actor.id,
      channel: 'EMAIL',
      status: 'TEST_READY',
    },
    update: {},
  });
  const claim = await prisma.notificationDelivery.updateMany({
    where: { id: row.id, status: 'TEST_READY' },
    data: {
      status: 'SENDING',
      firstAttemptAt: new Date(),
      attempts: { increment: 1 },
    },
  });
  if (!claim.count)
    return {
      id: row.id,
      status: row.status,
      message: 'Existing attempt retained. Acceptance is not delivery.',
    };
  try {
    const result = await sendNotificationEmail({
      ...require('../../services/communicationTemplate').render({
        message: 'Synthetic operator-selected delivery test.',
        action: 'Open portal',
      }),
      to,
      idempotencyKey: row.id,
    });
    await prisma.notificationDelivery.update({
      where: { id: row.id },
      data: { status: 'ACCEPTED', providerId: result.id },
    });
    await require('./resendWebhook').applyEvents(result.id);
    return { id: row.id, status: 'ACCEPTED' };
  } catch (err) {
    await prisma.notificationDelivery.update({
      where: { id: row.id },
      data: {
        status: err.safe ? 'FAILED' : 'NEEDS_REVIEW',
        lastError: err.safe || 'DELIVERY_UNCONFIRMED',
      },
    });
    access.fail(
      err.safe ||
        'Delivery is unconfirmed. Review the provider log before retrying.',
      422,
    );
  }
}
module.exports = router;
module.exports.testSend = testSend;
