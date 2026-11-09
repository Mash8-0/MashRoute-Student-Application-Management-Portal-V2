import test from 'node:test';
import assert from 'node:assert/strict';
import { applicationProcess } from '../src/lib/applicationFlow.js';

test('the complete lifecycle is derived from real approval, payment and arrival records', () => {
  const base = { admissionStage: 'FULL_OFFER_ISSUED', status: 'OFFER_LETTER_ISSUED' };
  assert.equal(applicationProcess({ admissionStage: 'DRAFT' }).next, 'INTERNAL_REVIEW');
  assert.equal(applicationProcess({ admissionStage: 'INTERNAL_REVIEW' }).admin, true);
  assert.equal(applicationProcess({ admissionStage: 'SUBMITTED_TO_UNIVERSITY' }).next, 'FULL_OFFER_ISSUED');
  assert.equal(applicationProcess(base).step, 4);
  assert.equal(applicationProcess({ ...base, invoiceIssuedAt: '2026-01-01', status: 'EMGS_PROCESSING' }).step, 4, 'An invoice alone cannot start EMGS tracking');
  assert.equal(applicationProcess({ ...base, emgsPaymentStatus: 'FULLY_PAID' }).command, 'submission');
  const emgs = { ...base, emgsSubmission: { reference: 'EMGS-1' }, emgsPercentage: 35 };
  assert.equal(applicationProcess(emgs).step, 5);
  assert.equal(applicationProcess({ ...emgs, emgsPercentage: 75 }).command, 'emgs', 'Legacy progress has a path to reconciliation before arrival');
  assert.equal(applicationProcess({ ...emgs, emgsPercentage: 70 }).step, 6);
  assert.equal(applicationProcess({ ...emgs, emgsPercentage: 70, postEvalStatus: 'ARRIVAL_COMPLETED' }).step, 7);
  assert.equal(applicationProcess({ ...emgs, emgsPercentage: 100, postEvalStatus: 'ARRIVAL_COMPLETED', status: 'COMPLETED' }).step, 8);
  assert.equal(applicationProcess({ ...emgs, admissionStage: 'WITHDRAWN' }).paused, true, 'Closed decisions take priority over historic EMGS evidence');
});


test('an admin-selected step takes precedence over retained history and financial records', () => {
  const history = { admissionStage: 'FULL_OFFER_ISSUED', status: 'COMPLETED', emgsSubmission: { reference: 'EMGS-1' }, emgsPercentage: 100, postEvalStatus: 'ARRIVAL_COMPLETED', emgsPaymentStatus: 'FULLY_PAID', offerLetterUrl: '/offer.pdf' };
  assert.equal(applicationProcess({ ...history, workflowStage: 'INTERNAL_REVIEW', admissionStage: 'INTERNAL_REVIEW' }).step, 1);
  assert.equal(applicationProcess({ ...history, workflowStage: 'SUBMITTED_TO_UNIVERSITY' }).next, 'FULL_OFFER_ISSUED');
  assert.equal(applicationProcess({ ...history, workflowStage: 'EMGS_PROCESSING' }).step, 5);
  assert.equal(applicationProcess({ ...history, workflowStage: 'AWAITING_EVISA' }).step, 6);
  assert.equal(applicationProcess({ ...history, workflowStage: 'POST_ARRIVAL_EMGS' }).step, 7);
  assert.equal(applicationProcess({ ...history, workflowStage: 'FULL_OFFER_ISSUED' }).action, 'Continue EMGS processing');
  assert.equal(applicationProcess({ ...history, workflowStage: 'REJECTED' }).paused, true);
});
