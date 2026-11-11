const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');

for (const stage of ['copyFile', 'chmod', 'readFile']) {
  test(`private upload removes its new durable copy after ${stage} failure`, async t => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'tenant-upload-failure-'));
    t.after(() => fs.rm(directory, { recursive: true, force: true }));
    const source = path.join(directory, 'source.pdf');
    const bytes = Buffer.from('%PDF-1.4\nSynthetic retained source\n');
    await fs.writeFile(source, bytes);
    const storage = require('../src/modules/storage/storage.service');
    let durablePath;
    const copy = fs.copyFile.bind(fs);
    t.mock.method(fs, 'copyFile', async (from, to) => {
      durablePath = to;
      await copy(from, to);
      if (stage === 'copyFile') throw new Error('Synthetic post-copy failure');
    });
    if (stage === 'chmod') t.mock.method(fs, 'chmod', async () => { throw new Error('Synthetic chmod failure'); });
    if (stage === 'readFile') {
      const read = fs.readFile.bind(fs);
      t.mock.method(fs, 'readFile', async (...args) => {
        if (args[0] === durablePath) throw new Error('Synthetic read failure');
        return read(...args);
      });
    }
    await assert.rejects(storage.upload({ path: source, originalname: 'source.pdf', mimetype: 'application/pdf' }, 'source.pdf', 'synthetic-failure'), /Synthetic/);
    assert.ok(durablePath);
    await assert.rejects(fs.stat(durablePath), { code: 'ENOENT' });
    assert.deepEqual(await fs.readFile(source), bytes, 'the caller-owned source is retained');
  });
}

test('tenant create and logo replacement keep ownership atomic and clean only new uploads', {
  skip: process.env.MASHROUTE_INTEGRATION !== '1', timeout: 60000,
}, async t => {
  assert.match(process.env.DATABASE_URL, /^postgresql:\/\/[^@]+@127\.0\.0\.1:55439\/mashroute_test(?:\?|$)/);
  process.env.JWT_SECRET = 'synthetic-tenant-upload-jwt';
  process.env.USE_LOCAL_STORAGE = 'true';
  process.env.OUTBOUND_MESSAGING_ENABLED = 'false';
  process.env.NOTIFICATION_WORKER_ENABLED = 'false';
  const db = require('../src/config/database');
  t.after(() => db.$disconnect());
  const tag = randomUUID();
  const priorDriveId = `synthetic-prior-drive-${tag}`;
  const actor = await db.user.create({ data: { email: `platform-upload-${tag}@example.invalid`, password: 'unused', role: 'SUPER_ADMIN', firstName: 'Synthetic', lastName: 'Operator' } });
  const storage = require('../src/modules/storage/storage.service');
  const attempts = [], temporaryRemoved = [], durablePaths = [];
  const upload = storage.upload.bind(storage), unlink = fs.unlink.bind(fs);
  t.mock.method(storage, 'upload', async (...args) => {
    const attempt = { temporaryPath: args[0].path };
    attempts.push(attempt);
    attempt.saved = await upload(...args);
    attempt.asset = await db.storageAsset.findUnique({ where: { id: attempt.saved.storageAssetId } });
    durablePaths.push(attempt.asset.localPath);
    return attempt.saved;
  });
  t.mock.method(fs, 'unlink', async file => {
    const result = await unlink(file);
    if (path.basename(file).startsWith('tenant_') && path.dirname(path.resolve(file)) === path.resolve('uploads/temp')) temporaryRemoved.push(file);
    return result;
  });
  t.after(async () => { for (const file of durablePaths) await fs.rm(file, { force: true }); });
  await fs.mkdir(path.resolve('uploads/temp'), { recursive: true });
  const express = require('express'), app = express();
  app.use(express.json());
  app.use('/tenants', require('../src/modules/tenants/tenant.routes'));
  app.use('/files', require('../src/security/file.routes'));
  app.use(require('../src/middleware/error.middleware'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a9sAAAAASUVORK5CYII=', 'base64');
  const pdf = Buffer.from('%PDF-1.4\nSynthetic company evidence\n');
  const data = suffix => ({ name: `Synthetic upload ${suffix} ${tag}`, email: `company-${suffix}-${tag}@example.invalid`, adminEmail: `admin-${suffix}-${tag}@example.invalid`, adminPassword: 'Synthetic!2026', plan: 'STARTER' });
  const token = user => require('../src/utils/tokenUtils').generateAccessToken({ id: user.id });
  async function request(route, fields, files, user = actor) {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    for (const [field, bytes, mime, name] of files) form.set(field, new Blob([bytes], { type: mime }), name);
    const beforeCleanup = temporaryRemoved.length;
    const response = await fetch(base + route, { method: 'POST', body: form, headers: { Authorization: `Bearer ${token(user)}` } });
    const body = await response.json();
    for (let i = 0; temporaryRemoved.length < beforeCleanup + files.length && i < 100; i++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(temporaryRemoved.length, beforeCleanup + files.length, 'every completed request-owned temporary file is removed');
    for (const file of temporaryRemoved.slice(beforeCleanup)) await assert.rejects(fs.stat(file), { code: 'ENOENT' });
    return { status: response.status, body };
  }
  const logo = ['logo', png, 'image/png', 'synthetic-logo.png'];
  const verification = ['verificationDoc', pdf, 'application/pdf', 'synthetic-verification.pdf'];
  async function assertRemoved(attempt) {
    assert.equal(await db.storageAsset.findUnique({ where: { id: attempt.saved.storageAssetId } }), null);
    await assert.rejects(fs.stat(attempt.asset.localPath), { code: 'ENOENT' });
  }

  await t.test('weak credentials reject before any durable upload', async () => {
    const before = attempts.length;
    const response = await request('/tenants', { ...data('weak'), adminPassword: 'weak' }, [logo]);
    assert.equal(response.status, 400);
    assert.equal(attempts.length, before);
    assert.equal(await db.tenant.findUnique({ where: { email: data('weak').email } }), null);
  });

  await t.test('invalid second file removes the new first upload and both temporary files', async () => {
    const before = attempts.length;
    const response = await request('/tenants', data('invalid-second'), [logo, ['verificationDoc', Buffer.from('invalid PDF'), 'application/pdf', 'invalid.pdf']]);
    assert.equal(response.status, 400);
    assert.equal(attempts.length, before + 2);
    await assertRemoved(attempts[before]);
    assert.equal(await db.tenant.findUnique({ where: { email: data('invalid-second').email } }), null);
  });

  await t.test('failure after asset binding rolls tenant, user and ownership back together', async st => {
    const transaction = db.$transaction.bind(db);
    const mocked = st.mock.method(db, '$transaction', (callback, options) => transaction(async tx => callback(new Proxy(tx, {
      get(target, key) {
        if (key === 'subscription') return { create: async () => { throw new Error('Synthetic subscription failure'); } };
        return target[key];
      },
    })), options));
    const before = attempts.length;
    const response = await request('/tenants', data('rollback'), [logo, verification]);
    mocked.mock.restore();
    assert.equal(response.status, 500);
    for (const attempt of attempts.slice(before)) await assertRemoved(attempt);
    assert.equal(await db.tenant.findUnique({ where: { email: data('rollback').email } }), null);
    assert.equal(await db.user.findUnique({ where: { email: data('rollback').adminEmail } }), null);
  });

  let tenant, admin, prior;
  await t.test('successful creation binds both assets before returning and retains their bytes', async () => {
    const before = attempts.length;
    const response = await request('/tenants', data('success'), [logo, verification]);
    assert.equal(response.status, 201);
    tenant = response.body.data;
    admin = await db.user.findUnique({ where: { email: data('success').adminEmail } });
    assert.equal(admin.tenantId, tenant.id);
    assert.equal(await db.subscription.count({ where: { tenantId: tenant.id } }), 1);
    assert.equal(await db.storageAsset.count({ where: { tenantId: tenant.id } }), 2);
    for (const [index, attempt] of attempts.slice(before).entries()) {
      const asset = await db.storageAsset.findUnique({ where: { id: attempt.saved.storageAssetId } });
      assert.equal(asset.tenantId, tenant.id);
      assert.equal(asset.driveFileId, null);
      assert.equal(asset.syncStatus, 'PENDING');
      assert.deepEqual(await fs.readFile(asset.localPath), index === 0 ? png : pdf);
    }
    prior = await db.storageAsset.findUnique({ where: { originalUrl: tenant.logo } });
    await db.storageAsset.update({ where: { id: prior.id }, data: { driveFileId: priorDriveId } });
    await db.tenant.update({ where: { id: tenant.id }, data: { settings: { keep: 'existing-policy', logoDriveFileId: priorDriveId } } });
  });

  await t.test('failed replacement binding preserves the prior logo and removes only the new asset', async st => {
    const before = attempts.length;
    const bind = st.mock.method(storage, 'bindAsset', async () => ({ count: 0 }));
    const response = await request('/tenants/me/logo', {}, [logo], admin);
    bind.mock.restore();
    assert.equal(response.status, 409);
    await assertRemoved(attempts[before]);
    assert.equal((await db.tenant.findUnique({ where: { id: tenant.id } })).logo, tenant.logo);
    const retained = await db.storageAsset.findUnique({ where: { id: prior.id } });
    assert.equal(retained.tenantId, tenant.id);
    assert.equal(retained.driveFileId, priorDriveId);
    assert.deepEqual(await fs.readFile(retained.localPath), png);
  });

  await t.test('successful replacement binds the new logo and retains prior file identity and settings', async () => {
    const before = attempts.length;
    const response = await request('/tenants/me/logo', {}, [logo], admin);
    assert.equal(response.status, 200);
    const current = await db.tenant.findUnique({ where: { id: tenant.id } });
    const replacement = await db.storageAsset.findUnique({ where: { id: attempts[before].saved.storageAssetId } });
    assert.equal(current.logo, replacement.originalUrl);
    assert.equal(replacement.tenantId, tenant.id);
    assert.equal(current.settings.keep, 'existing-policy');
    assert.equal(current.settings.logoDriveFileId, null, 'the new local logo must not claim the old remote identity');
    const retained = await db.storageAsset.findUnique({ where: { id: prior.id } });
    assert.equal(retained.driveFileId, priorDriveId);
    assert.equal(retained.tenantId, tenant.id);
    assert.deepEqual(await fs.readFile(retained.localPath), png);
    assert.equal(await db.storageAsset.count({ where: { tenantId: tenant.id } }), 3);
    const download = await fetch(`${base}/files?url=${encodeURIComponent(current.logo)}`, { headers: { Authorization: `Bearer ${token(admin)}` } });
    assert.equal(download.status, 200);
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), png);
  });
});
