const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');

// Only synthetic, loopback PostgreSQL and provider doubles are permitted here.
test('provider recovery preserves private files and delivery identities', {
  skip: process.env.MASHROUTE_INTEGRATION !== '1', timeout: 60000,
}, async t => {
  assert.match(process.env.DATABASE_URL, /^postgresql:\/\/[^@]+@127\.0\.0\.1:55439\/mashroute_test(?:\?|$)/);
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'synthetic-provider-recovery-jwt';
  process.env.USE_LOCAL_STORAGE = 'true';
  process.env.NOTIFICATION_WORKER_ENABLED = 'false';
  process.env.GOOGLE_DRIVE_FOLDER_ID = 'synthetic-provider-root';
  process.env.RESEND_API_KEY = 're_synthetic_never_sent';
  process.env.MAIL_FROM = 'Synthetic Review <delivery@example.invalid>';
  process.env.OUTBOUND_MESSAGING_ENABLED = 'true';
  const nativeFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (input, init) => {
    assert.equal(new URL(String(input)).hostname, '127.0.0.1', 'no live provider request is allowed');
    return nativeFetch(input, init);
  });

  const db = require('../src/config/database');
  t.after(() => db.$disconnect());
  const tag = crypto.randomUUID();
  const tenant = await db.tenant.create({ data: {
    name: 'Synthetic provider recovery', slug: `provider-${tag}`,
    email: `company-${tag}@example.invalid`, status: 'ACTIVE',
    settings: { notificationMode: 'PORTAL_EMAIL' },
  } });
  const admin = await db.user.create({ data: {
    tenantId: tenant.id, role: 'TENANT_ADMIN', password: 'unused',
    email: `admin-${tag}@example.invalid`, firstName: 'Synthetic', lastName: 'Owner',
  } });
  const foreignTenant = await db.tenant.create({ data: {
    name: 'Synthetic foreign owner', slug: `foreign-provider-${tag}`,
    email: `foreign-${tag}@example.invalid`, status: 'ACTIVE',
  } });
  const foreignAdmin = await db.user.create({ data: {
    tenantId: foreignTenant.id, role: 'TENANT_ADMIN', password: 'unused',
    email: `foreign-admin-${tag}@example.invalid`, firstName: 'Synthetic', lastName: 'Foreign',
  } });
  const student = await db.student.create({ data: {
    tenantId: tenant.id, fullName: 'Synthetic provider student', email: `student-${tag}@example.invalid`,
  } });
  const university = await db.university.create({ data: {
    tenantId: tenant.id, name: 'Synthetic provider university', country: 'Malaysia',
  } });
  const application = await db.application.create({ data: {
    tenantId: tenant.id, studentId: student.id, universityId: university.id,
    referenceNo: `PROVIDER-${tag}`, submittedAt: new Date(),
  } });

  const remote = new Map();
  const fileAttempts = [];
  let generated = 0, failUpload = true, badChecksum = false, remoteDownloads = 0;
  const drive = { files: {
    generateIds: async () => ({ data: { ids: [`synthetic-drive-${tag}-${++generated}`] } }),
    get: async ({ fileId, alt }) => {
      if (!remote.has(fileId)) throw { code: 404 };
      const record = remote.get(fileId);
      if (alt === 'media') {
        remoteDownloads++;
        return { data: Readable.from(record.bytes) };
      }
      return { data: record.metadata };
    },
    create: async ({ requestBody, media }) => {
      if (remote.has(requestBody.id)) throw { code: 409 };
      if (!media) {
        remote.set(requestBody.id, { metadata: { id: requestBody.id } });
        return { data: { id: requestBody.id } };
      }
      fileAttempts.push(requestBody.id);
      if (failUpload) { failUpload = false; throw { code: 503 }; }
      const chunks = [];
      for await (const chunk of media.body) chunks.push(Buffer.from(chunk));
      const bytes = Buffer.concat(chunks);
      const metadata = {
        id: requestBody.id, size: String(bytes.length),
        md5Checksum: badChecksum ? 'unverified-checksum' : crypto.createHash('md5').update(bytes).digest('hex'),
        appProperties: requestBody.appProperties,
      };
      remote.set(requestBody.id, { bytes, metadata });
      return { data: metadata };
    },
  } };
  t.mock.method(require('../src/config/drive'), 'getDriveClient', () => drive);
  const storage = require('../src/modules/storage/storage.service');
  const tempDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'mashroute-provider-review-'));
  t.after(() => fs.rm(tempDirectory, { recursive: true, force: true }));
  const privatePaths = [];
  t.after(async () => { for (const file of privatePaths) await fs.rm(file, { force: true }); });
  const bytes = Buffer.from('%PDF-1.4\nSynthetic provider recovery evidence\n');
  const source = path.join(tempDirectory, 'synthetic.pdf');
  await fs.writeFile(source, bytes);
  async function upload() {
    const saved = await storage.upload({ path: source, originalname: 'synthetic.pdf', mimetype: 'application/pdf' }, 'synthetic.pdf', 'synthetic-review', {
      tenantId: tenant.id, studentId: student.id, applicationId: application.id,
    });
    const asset = await db.storageAsset.findUnique({ where: { id: saved.storageAssetId } });
    privatePaths.push(asset.localPath);
    return { saved, asset };
  }
  const express = require('express'), app = express();
  app.use('/files', require('../src/security/file.routes'));
  app.use(require('../src/middleware/error.middleware'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const download = (fileUrl, actor = admin) => fetch(`${base}/files?url=${encodeURIComponent(fileUrl)}`, {
    headers: actor ? { Authorization: `Bearer ${require('../src/utils/tokenUtils').generateAccessToken({ id: actor.id })}` } : {},
  });

  await t.test('Drive 503 retains local access, backs off, and resumes the original file ID once', async () => {
    const { saved, asset } = await upload();
    await db.document.create({ data: {
      tenantId: tenant.id, studentId: student.id, applicationId: application.id, type: 'PASSPORT',
      fileName: 'synthetic.pdf', originalName: 'synthetic.pdf', mimeType: 'application/pdf',
      fileUrl: saved.fileUrl, fileSize: bytes.length, uploadedById: admin.id,
    } });
    assert.equal(saved.syncStatus, 'PENDING');
    assert.equal(asset.checksum, crypto.createHash('sha256').update(bytes).digest('hex'));
    const now = new Date();
    const failed = await storage.syncOne(asset.id, { drive, now });
    assert.equal(failed.syncStatus, 'FAILED');
    assert.equal(failed.provider, 'LOCAL');
    assert.equal(failed.lastError, 'PROVIDER_UNAVAILABLE');
    assert.equal(failed.retryCount, 1);
    assert.ok(failed.syncLeaseUntil > now);
    assert.ok(failed.driveFileId);
    assert.deepEqual(await fs.readFile(failed.localPath), bytes);
    const localResponse = await download(saved.fileUrl);
    assert.equal(localResponse.status, 200);
    assert.deepEqual(Buffer.from(await localResponse.arrayBuffer()), bytes);
    assert.equal((await download(saved.fileUrl, null)).status, 401);
    assert.equal((await download(saved.fileUrl, foreignAdmin)).status, 404);
    await storage.syncOne(asset.id, { drive, now });
    assert.equal(fileAttempts.length, 1, 'backoff prevents a premature retry');
    const resumed = await storage.syncOne(asset.id, { drive, now: new Date(failed.syncLeaseUntil.getTime() + 1) });
    assert.equal(resumed.syncStatus, 'SYNCED');
    assert.equal(resumed.provider, 'DRIVE');
    assert.equal(resumed.driveFileId, failed.driveFileId);
    assert.deepEqual(fileAttempts, [failed.driveFileId, failed.driveFileId]);
    assert.equal(generated, 2, 'only one folder identity and one file identity are generated');
    assert.equal(resumed.lastError, null);
    assert.equal(resumed.syncLeaseUntil, null);
    assert.equal(resumed.checksum, asset.checksum);
    assert.equal(resumed.size, bytes.length);
    assert.deepEqual(await fs.readFile(resumed.localPath), bytes);
    assert.equal((await db.document.findFirst({ where: { fileUrl: saved.fileUrl } })).fileUrl, saved.fileUrl);
    const remoteResponse = await download(saved.fileUrl);
    assert.equal(remoteResponse.status, 200);
    assert.deepEqual(Buffer.from(await remoteResponse.arrayBuffer()), bytes);
    assert.equal(remoteDownloads, 1, 'authorized download now reads the mocked Drive stream');
    assert.equal((await download(saved.fileUrl, foreignAdmin)).status, 404);
    assert.equal(remoteDownloads, 1, 'foreign access is rejected before provider access');
    await storage.syncOne(asset.id, { drive, now: new Date(Date.now() + 86400000) });
    assert.equal(fileAttempts.length, 2, 'a synced asset is never uploaded again');
  });

  await t.test('Drive checksum mismatch remains failed until the same remote identity verifies', async () => {
    badChecksum = true;
    const { asset } = await upload();
    const failed = await storage.syncOne(asset.id, { drive });
    assert.equal(failed.syncStatus, 'FAILED');
    assert.equal(failed.lastError, 'REMOTE_VERIFICATION_FAILED');
    assert.deepEqual(await fs.readFile(asset.localPath), bytes);
    const uploadsBefore = fileAttempts.length, identitiesBefore = generated;
    remote.get(failed.driveFileId).metadata.md5Checksum = crypto.createHash('md5').update(bytes).digest('hex');
    badChecksum = false;
    const resumed = await storage.syncOne(asset.id, { drive, now: new Date(failed.syncLeaseUntil.getTime() + 1) });
    assert.equal(resumed.syncStatus, 'SYNCED');
    assert.equal(resumed.driveFileId, failed.driveFileId);
    assert.equal(fileAttempts.length, uploadsBefore, 'verification retry reuses the existing remote file');
    assert.equal(generated, identitiesBefore);
  });

  await t.test('relative private URLs resolve an absolute synced asset after local retention', async () => {
    const { saved, asset } = await upload();
    const relativeUrl = new URL(saved.fileUrl).pathname;
    const absoluteUrl = `http://localhost:3001${relativeUrl}`;
    await db.storageAsset.update({ where: { id: asset.id }, data: { originalUrl: absoluteUrl } });
    const document = await db.document.create({ data: {
      tenantId: tenant.id, studentId: student.id, applicationId: application.id, type: 'PASSPORT',
      fileName: 'synthetic-alias.pdf', originalName: 'synthetic-alias.pdf', mimeType: 'application/pdf',
      fileUrl: relativeUrl, fileSize: bytes.length, uploadedById: admin.id,
    } });
    const synced = await storage.syncOne(asset.id, { drive });
    assert.equal(synced.syncStatus, 'SYNCED');
    const retainedPath = `${asset.localPath}.retained`;
    await fs.rename(asset.localPath, retainedPath);
    try {
      const before = remoteDownloads;
      const response = await download(relativeUrl);
      assert.equal(response.status, 200);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
      assert.equal(remoteDownloads, before + 1, 'the absolute asset alias must resolve to Drive without a local copy');
      assert.equal((await download(relativeUrl, foreignAdmin)).status, 404);
      assert.equal(remoteDownloads, before + 1, 'foreign alias requests cannot access Drive');
      assert.equal((await db.document.findUnique({ where: { id: document.id } })).fileUrl, relativeUrl);
      assert.equal((await db.storageAsset.findUnique({ where: { id: asset.id } })).driveFileId, synced.driveFileId);
    } finally {
      await fs.rename(retainedPath, asset.localPath);
    }
  });

  const deliveries = require('../src/modules/communications/events');
  const email = require('../src/services/emailService').sendNotificationEmail;
  t.mock.method(require('../src/modules/integrations/integration.service'), 'ensureSenderReady', async from => {
    assert.equal(from, process.env.MAIL_FROM, 'only the synthetic approved sender is used');
  });
  const scopedDb = {
    ...db,
    $transaction: db.$transaction.bind(db),
    emailProviderEvent: { ...db.emailProviderEvent, findMany: async () => [] },
    notificationDelivery: {
      ...db.notificationDelivery,
      findMany: query => db.notificationDelivery.findMany({ ...query, where: { ...query.where, tenantId: tenant.id } }),
    },
  };
  await db.communicationConsent.create({ data: {
    tenantId: tenant.id, recipientId: student.id, recipientType: 'STUDENT', channel: 'EMAIL',
    address: student.email, categories: ['APPLICATION_UPDATES'], consentAt: new Date(),
    source: 'Synthetic provider regression', recordedById: admin.id,
  } });
  async function delivery() {
    const event = await db.notificationEvent.create({ data: {
      tenantId: tenant.id, applicationId: application.id, eventKey: crypto.randomUUID(),
      eventType: 'APPLICATION_UPDATED', payload: {}, status: 'COMPLETED',
    } });
    return db.notificationDelivery.create({ data: {
      tenantId: tenant.id, eventId: event.id, recipientId: student.id, channel: 'EMAIL',
      nextAttemptAt: new Date(0),
      senderSnapshot: { from: process.env.MAIL_FROM, replyTo: tenant.email, companyName: tenant.name },
    } });
  }
  const sent = [];
  let outcome;
  t.mock.method(require('resend').Resend.prototype, 'fetchRequest', async (route, options) => {
    assert.equal(route, '/emails');
    assert.equal(options.method, 'POST');
    sent.push({ key: options.headers.get('Idempotency-Key'), payload: JSON.parse(options.body) });
    return outcome();
  });
  const getDelivery = id => db.notificationDelivery.findUnique({ where: { id } });

  await t.test('definite Resend 429 respects backoff and retries the same delivery idempotency key', async () => {
    const row = await delivery(), before = Date.now();
    outcome = () => ({ data: null, error: { name: 'rate_limit_exceeded', statusCode: 429 }, headers: { 'retry-after': '120' } });
    await deliveries.processDeliveries(scopedDb, { email });
    const rejected = await getDelivery(row.id);
    assert.equal(rejected.status, 'QUEUED');
    assert.equal(rejected.attempts, 1);
    assert.equal(rejected.providerId, null);
    assert.ok(rejected.nextAttemptAt.getTime() >= before + 120000);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].key, row.id);
    await deliveries.processDeliveries(scopedDb, { email });
    assert.equal(sent.length, 1, 'backoff prevents an immediate provider retry');
    await db.notificationDelivery.update({ where: { id: row.id }, data: { nextAttemptAt: new Date(0) } });
    const providerId = `synthetic-resend-${crypto.randomUUID()}`;
    outcome = () => ({ data: { id: providerId }, error: null });
    await deliveries.processDeliveries(scopedDb, { email });
    const accepted = await getDelivery(row.id);
    assert.equal(accepted.status, 'ACCEPTED');
    assert.equal(accepted.providerId, providerId);
    assert.equal(accepted.attempts, 2);
    assert.equal(accepted.lastError, null);
    assert.equal(accepted.firstAttemptAt.getTime(), rejected.firstAttemptAt.getTime());
    assert.deepEqual(sent.map(item => item.key), [row.id, row.id]);
    assert.deepEqual(sent[0].payload, sent[1].payload);
    await deliveries.processDeliveries(scopedDb, { email });
    assert.equal(sent.length, 2, 'provider acceptance is not sent again');
  });

  await t.test('ambiguous Resend timeout needs review and never automatically resends', async () => {
    const row = await delivery(), before = sent.length;
    outcome = () => { throw Object.assign(new Error('Synthetic timeout after possible acceptance'), { code: 'ETIMEDOUT' }); };
    await deliveries.processDeliveries(scopedDb, { email });
    const ambiguous = await getDelivery(row.id);
    assert.equal(ambiguous.status, 'NEEDS_REVIEW');
    assert.equal(ambiguous.attempts, 1);
    assert.equal(ambiguous.providerId, null);
    assert.equal(ambiguous.lastError, 'PROVIDER_DELIVERY_UNCONFIRMED');
    assert.equal(sent.length, before + 1);
    assert.equal(sent.at(-1).key, row.id);
    await db.notificationDelivery.update({ where: { id: row.id }, data: { nextAttemptAt: new Date(0) } });
    await deliveries.processDeliveries(scopedDb, { email });
    assert.equal(sent.length, before + 1, 'elapsed retry time does not permit ambiguous resend');
    const unchanged = await db.application.findUnique({ where: { id: application.id } });
    assert.equal(unchanged.status, application.status);
    assert.equal(unchanged.submittedAt.getTime(), application.submittedAt.getTime());
    assert.equal(unchanged.updatedAt.getTime(), application.updatedAt.getTime());
  });
});
