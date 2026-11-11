const test = require('node:test'), assert = require('node:assert/strict');

// Companies awaiting approval or not approved can sign in, read their own status and sign out — and nothing else.
// Uses the disposable local database only (same guard as the other integration suites).
test('gated companies reach /auth/status and /auth/logout only; messages say what is true', { skip: process.env.MASHROUTE_INTEGRATION !== '1', timeout: 60000 }, async (t) => {
  assert.match(process.env.DATABASE_URL, /127\.0\.0\.1:55439\/mashroute_test/);
  process.env.OUTBOUND_MESSAGING_ENABLED = 'false'; process.env.NOTIFICATION_WORKER_ENABLED = 'false';
  const bcrypt = require('bcryptjs'), express = require('express'), cookieParser = require('cookie-parser');
  const prisma = require('../src/config/database');
  const app = express(); app.use(express.json()); app.use(cookieParser());
  app.use('/api/v1', require('../src/routes')); app.use(require('../src/middleware/error.middleware'));
  const server = app.listen(0, '127.0.0.1'); await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  const suffix = Date.now().toString(36), password = 'Gated!Synthetic2026', hash = await bcrypt.hash(password, 4);
  const made = [];
  t.after(async () => {
    for (const { user, tenant } of made) { await prisma.user.deleteMany({ where: { id: user.id } }); await prisma.tenant.deleteMany({ where: { id: tenant.id } }); }
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); await prisma.$disconnect();
  });
  const company = async (status, extra = {}) => {
    const tenant = await prisma.tenant.create({ data: { name: `Gated ${status} ${suffix}`, slug: `gated-${status.toLowerCase()}-${suffix}`, email: `gated-${status.toLowerCase()}-${suffix}@example.invalid`, status, ...extra } });
    const user = await prisma.user.create({ data: { email: `owner.${status.toLowerCase()}.${suffix}@example.invalid`, password: hash, firstName: 'Gated', lastName: status, role: 'TENANT_ADMIN', tenantId: tenant.id, isActive: true } });
    made.push({ user, tenant });
    const login = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: user.email, password }) });
    return { token: (await login.json()).data?.accessToken, user, tenant, loginStatus: login.status };
  };
  const call = (token, method, path) => fetch(`${base}${path}`, { method, headers: { authorization: `Bearer ${token}` } });

  const pending = await company('PENDING'), rejected = await company('REJECTED', { rejectionReason: 'Certificate unreadable' }), suspended = await company('SUSPENDED'), active = await company('ACTIVE');
  assert.equal(pending.loginStatus, 200); assert.equal(rejected.loginStatus, 200); assert.equal(active.loginStatus, 200);
  assert.equal(suspended.loginStatus, 403, 'a suspended company cannot sign in at all');

  const status = async (who) => { const response = await call(who.token, 'GET', '/auth/status'); return { code: response.status, body: await response.json() }; };
  const asPending = await status(pending);
  assert.equal(asPending.code, 200); assert.equal(asPending.body.data.tenant.status, 'PENDING'); assert.equal(asPending.body.data.tenant.id, pending.tenant.id);
  const asRejected = await status(rejected);
  assert.equal(asRejected.code, 200); assert.equal(asRejected.body.data.tenant.rejectionReason, 'Certificate unreadable');
  assert.equal((await status(active)).body.data.tenant.status, 'ACTIVE');

  for (const [who, message] of [[pending, 'awaiting approval'], [rejected, 'not approved']]) {
    for (const path of ['/auth/me', '/students', '/applications', '/finance/overview']) {
      const response = await call(who.token, 'GET', path);
      assert.equal(response.status, 403, `${path} stays closed to a gated company`);
      assert.match((await response.json()).message, new RegExp(message), 'the refusal says why');
    }
  }
  assert.equal((await call(pending.token, 'POST', '/auth/logout')).status, 200, 'a pending company can sign out (and so revoke its refresh token)');
  assert.equal((await call(null, 'GET', '/auth/status')).status, 401, 'no token, no status');

  // A company only ever sees its own record.
  assert.notEqual(asPending.body.data.tenant.id, asRejected.body.data.tenant.id);
});
