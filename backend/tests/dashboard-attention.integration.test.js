const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID: id } = require('node:crypto');

test('dashboard attention lists active applications with the exact missing documents, scoped to the company', {
  skip: process.env.MASHROUTE_INTEGRATION !== '1', timeout: 60000,
}, async t => {
  assert.match(process.env.DATABASE_URL, /^postgresql:\/\/[^/]*@127\.0\.0\.1:55439\/mashroute_test(?:\?|$)/);
  const db = require('../src/config/database');
  const { attention } = require('../src/modules/analytics/attention');
  const tag = id();
  t.after(() => db.$disconnect());
  const tenant = await db.tenant.create({ data: { name: 'Attention synthetic', slug: tag, email: `${tag}@example.invalid`, status: 'ACTIVE' } });
  const other = await db.tenant.create({ data: { name: 'Other synthetic', slug: `${tag}-other`, email: `${tag}-other@example.invalid`, status: 'ACTIVE' } });
  const university = await db.university.create({ data: { tenantId: tenant.id, name: 'Attention University', country: 'Malaysia' } });
  const student = (tenantId, fullName, extra = {}) => db.student.create({ data: { tenantId, fullName, ...extra } });
  const application = (tenantId, studentId, status, suffix) => db.application.create({ data: { tenantId, studentId, universityId: university.id, referenceNo: `ATT-${tag.slice(0, 8)}-${suffix}`, program: 'Accounting', intake: 'January 2027', status } });
  const upload = (studentId, type) => db.document.create({ data: { tenantId: tenant.id, studentId, type, status: 'UPLOADED', originalName: `${type}.pdf`, fileName: `${type}-${id()}.pdf`, fileUrl: `https://example.invalid/${type}` } });

  const gaps = await student(tenant.id, 'Gaps Student');
  const complete = await student(tenant.id, 'Complete Student', { sourceType: 'DIRECT_STUDENT' });
  for (const type of ['PASSPORT', 'PASSPORT_FULL_SCAN', 'PHOTO', 'TRANSCRIPT']) await upload(complete.id, type);
  const finished = await student(tenant.id, 'Finished Student');
  const foreign = await student(other.id, 'Foreign Student');
  await application(tenant.id, gaps.id, 'SENT_TO_UNIVERSITY', 'a');
  await application(tenant.id, gaps.id, 'SUBMITTED', 'b');
  await application(tenant.id, complete.id, 'SUBMITTED', 'c');
  await application(tenant.id, finished.id, 'COMPLETED', 'd');
  await application(other.id, foreign.id, 'SUBMITTED', 'e');

  await t.test('only active applications with gaps are listed, later stages first, with exact missing items', async () => {
    const result = await attention(tenant.id);
    assert.equal(result.total, 2, 'one student with two active applications; complete and finished students are not listed');
    assert.deepEqual(result.items.map((item) => item.status), ['SENT_TO_UNIVERSITY', 'SUBMITTED']);
    const first = result.items[0];
    assert.equal(first.student.fullName, 'Gaps Student');
    assert.equal(first.university, 'Attention University');
    assert.ok(first.issues.some((issue) => issue.field === 'documents.PASSPORT' && issue.label === 'Upload Passport Information Page' && issue.step === 5));
    assert.ok(first.issues.some((issue) => issue.field === 'sourceType'));
    assert.deepEqual(first.issues, result.items[1].issues, 'the same student gets the same answer on each application');
    assert.ok(first.percent < 100);
  });

  await t.test('another company never appears, and a platform operator without a company sees nothing', async () => {
    const result = await attention(tenant.id);
    assert.ok(result.items.every((item) => item.student.fullName !== 'Foreign Student'));
    assert.deepEqual((await attention(null)).items, []);
    assert.equal((await attention(other.id)).items[0].student.fullName, 'Foreign Student');
  });

  await t.test('uploading the missing document removes it from the list the next time', async () => {
    await db.student.update({ where: { id: gaps.id }, data: { sourceType: 'DIRECT_STUDENT' } });
    for (const type of ['PASSPORT', 'PASSPORT_FULL_SCAN', 'PHOTO', 'TRANSCRIPT']) await upload(gaps.id, type);
    assert.equal((await attention(tenant.id)).total, 0);
  });
});
