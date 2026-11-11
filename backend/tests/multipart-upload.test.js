const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { setTimeout: delay } = require('node:timers/promises');

// Exercise the real public route and its disk storage/error handlers. Every
// complete request omits required signup data, so no DB/provider call is made.
test('public multipart uploads reject failures and clean temporary files', { timeout: 30000 }, async t => {
  const originalCwd = process.cwd();
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'mashroute-multipart-'));
  const uploads = path.join(directory, 'uploads/temp');
  await fs.mkdir(uploads, { recursive: true });
  process.chdir(directory);

  const express = require('express');
  const multipartUpload = require('../src/middleware/multipart');
  const app = express();
  app.get('/health', (req, res) => res.json({ ok: true }));
  app.use('/register-company', require('../src/modules/registration/registration.routes'));
  // The factory's implicit `dest` storage is used by payment/evidence routes.
  app.post('/single', multipartUpload({
    dest: uploads,
    fileFilter: (req, file, callback) => callback(file.mimetype === 'application/pdf'
      ? null : Object.assign(new Error('PDF required'), { statusCode: 400 }), true),
  }).single('file'), (req, res) => res.json({ file: req.file, body: req.body }));
  app.post('/storage-failure', multipartUpload({ storage: multipartUpload.diskStorage({
    destination: (req, file, callback) => callback(null, path.join(directory, 'missing-directory')),
  }) }).single('file'), (req, res) => res.sendStatus(201));
  app.use(require('../src/middleware/error.middleware'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await require('../src/config/database').$disconnect();
    require('../src/config/logger').close();
    process.chdir(originalCwd);
    await fs.rm(directory, { recursive: true, force: true });
  });
  t.afterEach(async () => {
    // Keep subsequent cases independent even if an earlier cleanup assertion
    // fails; the directory is owned solely by this test process.
    for (const name of await fs.readdir(uploads)) await fs.rm(path.join(uploads, name), { force: true });
  });

  const boundary = 'mashroute-synthetic-multipart-boundary';
  function filePart(field, content, filename = 'synthetic.pdf') {
    return Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="${filename}"\r\nContent-Type: application/pdf\r\n\r\n`),
      Buffer.isBuffer(content) ? content : Buffer.from(content),
      Buffer.from('\r\n'),
    ]);
  }
  function multipart(parts, complete = true) {
    return Buffer.concat([...parts, ...(complete ? [Buffer.from(`--${boundary}--\r\n`)] : [])]);
  }
  async function submit(body, contentType = `multipart/form-data; boundary=${boundary}`, route = '/register-company') {
    const response = await fetch(base + route, {
      method: 'POST', headers: { 'Content-Type': contentType }, body,
      signal: AbortSignal.timeout(5000),
    });
    return { status: response.status, body: await response.json() };
  }
  async function until(predicate, message) {
    const deadline = Date.now() + 4000;
    while (Date.now() < deadline) {
      if (await predicate()) return;
      await delay(20);
    }
    assert.fail(message);
  }
  async function cleanAndResponsive() {
    await until(async () => (await fs.readdir(uploads)).length === 0, 'failed upload leaves no disk files');
    assert.deepEqual(await (await fetch(`${base}/health`)).json(), { ok: true });
  }
  function rejected(result) {
    assert.equal(result.status, 400);
    assert.equal(result.body.success, false);
  }

  await t.test('accepted named fields reach validation and clean up after rejection', async () => {
    const result = await submit(multipart([
      filePart('logo', '%PDF-1.4\nsynthetic logo'),
      filePart('verificationDoc', '%PDF-1.4\nsynthetic verification'),
    ]));
    assert.equal(result.status, 400);
    assert.match(result.body.message, /Missing required field/);
    await cleanAndResponsive();
  });

  await t.test('unexpected field removes previously completed disk uploads', async () => {
    const result = await submit(multipart([
      filePart('logo', '%PDF-1.4\nfirst file'), filePart('unexpected', 'second file'),
    ]));
    rejected(result);
    assert.equal(result.body.code, 'LIMIT_UNEXPECTED_FILE');
    await cleanAndResponsive();
  });

  await t.test('duplicate named field enforces maxCount and removes the first file', async () => {
    const result = await submit(multipart([filePart('logo', 'first'), filePart('logo', 'second')]));
    rejected(result);
    assert.equal(result.body.code, 'LIMIT_UNEXPECTED_FILE');
    await cleanAndResponsive();
  });

  await t.test('oversized file returns 413 and removes partial disk content', async () => {
    const result = await submit(multipart([filePart('logo', Buffer.alloc(10 * 1024 * 1024 + 1, 0x61))]));
    assert.equal(result.status, 413);
    assert.equal(result.body.success, false);
    assert.equal(result.body.field, 'file');
    await cleanAndResponsive();
  });

  await t.test('missing multipart boundary is handled without terminating the server', async () => {
    rejected(await submit(Buffer.from('malformed multipart body'), 'multipart/form-data'));
    await cleanAndResponsive();
  });

  await t.test('truncated multipart removes completed and unfinished files', async () => {
    const result = await submit(multipart([
      filePart('logo', 'completed first file'), filePart('verificationDoc', Buffer.alloc(128 * 1024, 0x62)),
    ], false));
    rejected(result);
    await cleanAndResponsive();
  });

  await t.test('client disconnect removes an in-progress file and completed sibling', async () => {
    const request = http.request(`${base}/register-company`, {
      method: 'POST', headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` },
    });
    request.on('error', () => {}); // Expected ECONNRESET when the client aborts.
    const closed = new Promise(resolve => request.once('close', resolve));
    try {
      request.write(multipart([
        filePart('logo', 'completed first file'), filePart('verificationDoc', Buffer.alloc(128 * 1024, 0x63)),
      ], false));
      await until(async () => {
        const files = await fs.readdir(uploads);
        if (files.length !== 2) return false;
        const sizes = await Promise.all(files.map(name => fs.stat(path.join(uploads, name)).then(stat => stat.size)));
        return sizes.every(size => size > 0);
      }, 'both uploaded files must be on disk before aborting');
    } finally {
      request.destroy();
      await closed;
    }
    await cleanAndResponsive();
  });

  await t.test('dest single upload preserves successful bytes and standard file metadata', async () => {
    const bytes = '%PDF-1.4\nkeep this successful file';
    const result = await submit(multipart([filePart('file', bytes)]), undefined, '/single');
    assert.equal(result.status, 200);
    assert.equal(result.body.file.fieldname, 'file');
    assert.equal(result.body.file.originalname, 'synthetic.pdf');
    assert.equal(result.body.file.mimetype, 'application/pdf');
    assert.equal(result.body.file.size, Buffer.byteLength(bytes));
    assert.equal(await fs.readFile(result.body.file.path, 'utf8'), bytes);
    assert.equal((await fs.readdir(uploads)).length, 1);
  });

  await t.test('dest single upload cleans truncated disk writes', async () => {
    rejected(await submit(multipart([filePart('file', Buffer.alloc(128 * 1024, 0x64))], false), undefined, '/single'));
    await cleanAndResponsive();
  });

  await t.test('fileFilter rejects unsupported MIME types before disk writes', async () => {
    const part = filePart('file', 'synthetic').toString().replace('application/pdf', 'text/plain');
    rejected(await submit(multipart([Buffer.from(part)]), undefined, '/single'));
    await cleanAndResponsive();
  });

  await t.test('real storage failure remains a server error', async () => {
    const result = await submit(multipart([filePart('file', 'synthetic')]), undefined, '/storage-failure');
    assert.equal(result.status, 500);
    assert.equal(result.body.code, 'ENOENT');
    await cleanAndResponsive();
  });
});
