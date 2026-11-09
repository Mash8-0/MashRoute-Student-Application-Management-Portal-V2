const test = require('node:test');
const assert = require('node:assert/strict');
const { readiness } = require('../src/modules/workspace/rules');

const context = {
  application: { id: 'app', universityId: 'university', program: 'Diploma in Hotel Management' },
  student: { fullName: 'Test Student', profile: {} },
};

test('direct admin review does not require configuring a university checklist', () => {
  const result = readiness(context);
  assert.equal(result.state, 'READY_FOR_INTERNAL_REVIEW');
  assert.deepEqual(result.missing, []);
  assert.equal(result.review.length, 0);
});

test('a selected checklist evaluates its actual required documents', () => {
  const result = readiness({ ...context, requirements: { version: 1, rules: { documentTypes: ['PASSPORT'] } } });
  assert.equal(result.state, 'ACTION_REQUIRED');
  assert.deepEqual(result.missing, ['Upload PASSPORT.']);
});

test('an existing checklist distinguishes reviewer assessment from full readiness', () => {
  const result = readiness({ ...context, requirements: { version: 1, rules: { reviewRequirements: ['Confirm course prerequisites'] } } });
  assert.equal(result.state, 'NEEDS_ADMISSIONS_REVIEW');
  assert.equal(result.missing.length, 0);
  assert.equal(result.review.length, 1);
  assert.equal(readiness({ ...context, requirements: { version: 1, rules: {} } }).state, 'READY_FOR_INTERNAL_REVIEW');
});
