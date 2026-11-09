const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const prisma = require('../../config/database');
const access = require('../../security/access');
const { category, recovery } = require('./providerErrors');
const { configuration, getDriveClient } = require('../../config/drive');
const { Resend } = require('resend');
const email = (value) =>
  String(value || '').match(/<([^>]+)>/)?.[1] || String(value || '').trim();
const configuredSenders = () => [
  ...new Set(
    [
      email(process.env.MAIL_FROM),
      email(process.env.STUDENT_MAIL_ADDRESS),
    ].filter(Boolean),
  ),
];
function fingerprint(provider) {
  const keys =
    provider === 'DRIVE'
      ? [
          'GOOGLE_CLIENT_ID',
          'GOOGLE_CLIENT_SECRET',
          'GOOGLE_REFRESH_TOKEN',
          'GOOGLE_REFRESH_TOKEN_FILE',
          'GOOGLE_DRIVE_FOLDER_ID',
        ]
      : ['RESEND_API_KEY', 'MAIL_FROM', 'STUDENT_MAIL_ADDRESS'];
  let tokenFile = '';
  if (provider === 'DRIVE' && process.env.GOOGLE_REFRESH_TOKEN_FILE) {
    try {
      tokenFile = crypto
        .createHash('sha256')
        .update(
          require('node:fs').readFileSync(
            process.env.GOOGLE_REFRESH_TOKEN_FILE,
          ),
        )
        .digest('hex');
    } catch {
      tokenFile = 'unreadable';
    }
  }
  return crypto
    .createHash('sha256')
    .update(keys.map((key) => process.env[key] || '').join('\0') + tokenFile)
    .digest('hex');
}
function operator(actor) {
  if (actor?.role !== 'SUPER_ADMIN')
    access.fail('Platform operator access required', 403);
}
async function diagnostics(actor, tenantId, db = prisma) {
  if (!access.admin(actor))
    access.fail('Integration administrator required', 403);
  access.tenantScope(actor, tenantId);
  const [checks, tenant, pending, storage] = await Promise.all([
    db.integrationDiagnostic.findMany(),
    tenantId ? db.tenant.findUnique({ where: { id: tenantId } }) : null,
    tenantId
      ? db.notificationDelivery.groupBy({
          by: ['status'],
          where: { tenantId },
          _count: true,
        })
      : [],
    db.storageAsset.groupBy({
      by: ['provider', 'syncStatus'],
      where: { ...(tenantId ? { tenantId } : {}) },
      _count: true,
    }),
  ]);
  const check = (provider) => {
    const row = checks.find((row) => row.id === provider);
    return row
      ? {
          status:
            row.configurationHash === fingerprint(provider)
              ? row.status
              : 'CONFIGURATION_CHANGED',
          category: row.category,
          message: row.message,
          checkedAt: row.checkedAt,
          lastSuccessfulAt: row.lastSuccessfulAt,
        }
      : {
          status: 'NOT_CHECKED',
          message: 'A platform operator must run the connectivity check.',
        };
  };
  return {
    platformOperator: actor.role === 'SUPER_ADMIN',
    drive: {
      configured: configuration(),
      connectivity: check('DRIVE'),
      storage,
      setup:
        'Run npm run connect:drive as the server operator. Refresh credentials are stored outside the release and never displayed.',
    },
    resend: {
      configured: {
        apiKey: !!process.env.RESEND_API_KEY?.trim(),
        from: !!process.env.MAIL_FROM?.trim(),
        studentSender: !!process.env.STUDENT_MAIL_ADDRESS?.trim(),
        webhookSecret: !!process.env.RESEND_WEBHOOK_SECRET?.trim(),
      },
      connectivity: check('RESEND'),
      outboundEnabled: process.env.OUTBOUND_MESSAGING_ENABLED === 'true',
      workerEnabled: process.env.NOTIFICATION_WORKER_ENABLED === 'true',
      pending,
      channelMode: tenant?.settings?.notificationMode || 'PORTAL',
      replyToPolicy:
        tenant?.settings?.communicationSenderPolicy || 'RESPONSIBLE_STAFF',
    },
  };
}
async function checkProvider(
  actor,
  provider,
  { db = prisma, drive, resend } = {},
) {
  operator(actor);
  if (!['DRIVE', 'RESEND'].includes(provider))
    access.fail('Unknown provider', 400);
  let details = {},
    status = 'READY',
    code = null,
    message = 'Provider connectivity verified.';
  try {
    if (provider === 'DRIVE') {
      const configured = configuration();
      if (
        !Object.entries(configured)
          .filter(([key]) => key !== 'localOnly')
          .every(([, value]) => value)
      )
        throw { safe: 'CONFIGURATION_MISSING' };
      const root = (
        await (drive || getDriveClient()).files.get({
          fileId: process.env.GOOGLE_DRIVE_FOLDER_ID,
          fields: 'id,mimeType,capabilities(canAddChildren,canListChildren)',
          supportsAllDrives: true,
        })
      ).data;
      if (
        root.mimeType !== 'application/vnd.google-apps.folder' ||
        !root.capabilities?.canAddChildren ||
        root.capabilities?.canListChildren === false
      )
        throw { safe: 'PERMISSION_DENIED' };
      details = {
        canReadFolder: true,
        canAddChildren: true,
        syntheticWriteTest: 'NOT_RUN',
      };
    } else {
      if (
        !process.env.RESEND_API_KEY ||
        !process.env.MAIL_FROM ||
        !configuredSenders().every((value) =>
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
        )
      )
        throw { safe: 'CONFIGURATION_MISSING' };
      const result = await (
        resend || new Resend(process.env.RESEND_API_KEY)
      ).domains.list();
      if (result.error) throw { status: result.error.statusCode || 403 };
      const domains = result.data?.data || [];
      const verified = configuredSenders().every((sender) =>
        domains.some(
          (domain) =>
            domain.name.toLowerCase() === sender.split('@')[1].toLowerCase() &&
            domain.status === 'verified',
        ),
      );
      if (!verified) throw { safe: 'DOMAIN_NOT_VERIFIED' };
      details = { senderDomainVerified: true };
    }
  } catch (error) {
    status = 'NOT_READY';
    code = category(error);
    message = recovery[code] || recovery.PROVIDER_CHECK_FAILED;
  }
  const now = new Date();
  const row = await db.integrationDiagnostic.upsert({
    where: { id: provider },
    create: {
      id: provider,
      provider,
      status,
      category: code,
      message,
      details,
      configurationHash: fingerprint(provider),
      checkedById: actor.id,
      checkedAt: now,
      lastSuccessfulAt: status === 'READY' ? now : null,
    },
    update: {
      status,
      category: code,
      message,
      details,
      configurationHash: fingerprint(provider),
      checkedById: actor.id,
      checkedAt: now,
      ...(status === 'READY' ? { lastSuccessfulAt: now } : {}),
    },
  });
  return {
    status: row.status,
    category: row.category,
    message: row.message,
    checkedAt: row.checkedAt,
    lastSuccessfulAt: row.lastSuccessfulAt,
  };
}
async function ensureSenderReady(from, db = prisma) {
  if (!configuredSenders().includes(email(from)))
    throw { safe: 'SENDER_NOT_CONFIGURED', statusCode: 422 };
  const row = await db.integrationDiagnostic.findUnique({
    where: { id: 'RESEND' },
  });
  if (
    !row ||
    row.status !== 'READY' ||
    row.configurationHash !== fingerprint('RESEND')
  )
    throw { safe: 'SENDER_DOMAIN_CHECK_REQUIRED', statusCode: 422 };
}
async function saveTenantPolicy(actor, tenantId, body) {
  if (!access.admin(actor) || !tenantId)
    access.fail('Tenant administrator required', 403);
  access.tenantScope(actor, tenantId);
  const modes = [
    'PORTAL',
    'PORTAL_EMAIL',
    'PORTAL_WHATSAPP',
    'WHATSAPP_EMAIL_FALLBACK',
  ];
  const policies = ['RESPONSIBLE_STAFF', 'SOURCE_AGENT', 'TENANT_ADMIN'];
  if (
    !modes.includes(body.notificationMode) ||
    !policies.includes(body.replyToPolicy)
  )
    access.fail('Choose a supported delivery mode and sender policy', 400);
  return prisma.$transaction(
    async (tx) => {
      const row = await tx.tenant.findUnique({ where: { id: tenantId } });
      await tx.tenant.update({
        where: { id: tenantId },
        data: {
          settings: {
            ...(row.settings || {}),
            notificationMode: body.notificationMode,
            communicationSenderPolicy: body.replyToPolicy,
          },
        },
      });
      await tx.activityLog.create({
        data: {
          tenantId,
          userId: actor.id,
          entity: 'Tenant',
          entityId: tenantId,
          action: 'COMMUNICATION_POLICY_UPDATED',
          newValue: {
            notificationMode: body.notificationMode,
            replyToPolicy: body.replyToPolicy,
          },
        },
      });
      return { saved: true };
    },
    { isolationLevel: 'Serializable' },
  );
}
async function syntheticDriveCheck(actor, { drive = getDriveClient() } = {}) {
  operator(actor);
  const parent = process.env.GOOGLE_DRIVE_TEST_FOLDER_ID;
  if (!parent)
    access.fail(
      'The operator must configure GOOGLE_DRIVE_TEST_FOLDER_ID first',
      422,
    );
  const bytes = Buffer.from(
    'MashRoute synthetic integration diagnostic. No student data.\n',
  );
  let id;
  try {
    const result = await drive.files.create({
      requestBody: {
        name: `mashroute-diagnostic-${crypto.randomUUID()}.txt`,
        parents: [parent],
        appProperties: { mashrouteDiagnostic: 'true' },
      },
      media: { mimeType: 'text/plain', body: Readable.from(bytes) },
      fields: 'id',
      supportsAllDrives: true,
    });
    id = result.data.id;
    const read = await drive.files.get(
      { fileId: id, alt: 'media', supportsAllDrives: true },
      { responseType: 'arraybuffer', timeout: 15000 },
    );
    if (!Buffer.from(read.data).equals(bytes))
      throw { safe: 'REMOTE_VERIFICATION_FAILED' };
    await drive.files.delete({ fileId: id, supportsAllDrives: true });
    id = null;
    return {
      status: 'READY',
      uploaded: true,
      readVerified: true,
      cleanedUp: true,
    };
  } catch (error) {
    if (id) {
      try {
        await drive.files.delete({ fileId: id, supportsAllDrives: true });
        id = null;
      } catch {
        /* Report a diagnostic artifact for controlled cleanup. */
      }
    }
    return {
      status: 'NOT_READY',
      category: category(error),
      cleanedUp: !id,
      ...(id ? { diagnosticFileId: id } : {}),
    };
  }
}
module.exports = {
  diagnostics,
  checkProvider,
  saveTenantPolicy,
  syntheticDriveCheck,
  ensureSenderReady,
  configuredSenders,
  fingerprint,
  operator,
};
