// Synthetic review fixture only: one student with a long English name and two applications, in the named disposable preview tenant.
// Uses the same HTTP workflow as the portal and is safe to run twice (the student has a creation key, applications are matched by
// programme; a student created earlier under another name is renamed). Run against a local API that points at the disposable database:
//   MASHROUTE_REVIEW_FIXTURE=1 node backend/scripts/seed-review-student.js
const assert = require('node:assert/strict');
const base = process.env.MASHROUTE_API || 'http://127.0.0.1:3001/api/v1';

async function main() {
  assert.equal(process.env.MASHROUTE_REVIEW_FIXTURE, '1', 'Explicit disposable preview opt-in is required');
  assert.notEqual(process.env.NODE_ENV, 'production');
  let token;
  async function request(path, body, method = body ? 'POST' : 'GET') {
    const response = await fetch(base + path, {
      method,
      headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { 'Content-Type': 'application/json' }) },
      ...(body && { body: JSON.stringify(body) }),
    });
    const result = await response.json();
    assert.ok(response.ok, `${path}: ${response.status} ${result.message || ''}`);
    return result.data;
  }
  const auth = await request('/auth/login', { email: 'admin@mashroute.example', password: 'MashRoutePreview!2026' });
  assert.equal(auth.user.tenant?.slug, 'mashroute-upgrade-preview', 'Only the named synthetic preview tenant is permitted');
  token = auth.accessToken;

  const fullName = 'Mohammad Abdullah Al Mamun Chowdhury (Synthetic review)';
  let student = await request('/students', {
    fullName,
    sourceType: 'DIRECT_STUDENT',
    nationality: 'Bangladeshi',
    passportNumber: 'SYNTH-BN-0001',
    creationKey: 'review-bangla-student-v1', // kept as it was, so a database seeded earlier reuses the same student (it is renamed below)
  });
  if (student.fullName !== fullName) student = await request(`/students/${student.id}`, { fullName, revision: student.revision }, 'PATCH');
  const existing = await request(`/applications?studentId=${student.id}&limit=50`);
  const have = new Set(existing.map((row) => row.program));
  for (const [program, intake] of [['Diploma in Business', 'May 2027'], ['Bachelor of Accounting', 'September 2027']]) {
    if (have.has(program)) continue;
    await request('/applications', { studentId: student.id, universityId: 'preview-university', program, intake });
  }
  const applications = await request(`/applications?studentId=${student.id}&limit=50`);
  assert.equal(applications.length >= 2, true, 'the student has two applications');
  console.log(`Synthetic long-name student ${student.id} (${student.fullName}) with ${applications.length} applications.`);
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
