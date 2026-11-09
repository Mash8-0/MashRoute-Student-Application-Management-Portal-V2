const prisma = require('../../config/database');
const access = require('../../security/access');

// Changing a workflow position never verifies a payment or removes an uploaded file.
const stages = {
  DRAFT: ['Draft', 'DRAFT', 'DRAFT'],
  INTERNAL_REVIEW: ['Application submitted · admin review', 'SUBMITTED', 'INTERNAL_REVIEW'],
  READY_TO_SUBMIT: ['Application accepted', 'ACCEPTED', 'READY_TO_SUBMIT'],
  AWAITING_VERIFICATION: ['Awaiting verification', 'AWAITING_VERIFICATION', 'READY_TO_SUBMIT'],
  SUBMITTED_TO_UNIVERSITY: ['Sent to university', 'SENT_TO_UNIVERSITY', 'SUBMITTED_TO_UNIVERSITY'],
  UNDER_UNIVERSITY_REVIEW: ['Awaiting offer letter', 'AWAITING_OFFER_LETTER', 'UNDER_UNIVERSITY_REVIEW'],
  CONDITIONAL_OFFER: ['Conditional offer', 'AWAITING_OFFER_LETTER', 'CONDITIONAL_OFFER'],
  FULL_OFFER_ISSUED: ['Offer letter issued', 'OFFER_LETTER_ISSUED', 'FULL_OFFER_ISSUED'],
  EMGS_PAYMENT: ['EMGS payment', 'OFFER_LETTER_ISSUED', 'FULL_OFFER_ISSUED'],
  EMGS_PROCESSING: ['EMGS processing', 'EMGS_PROCESSING', 'FULL_OFFER_ISSUED'],
  AWAITING_EVISA: ['Awaiting eVisa', 'EMGS_PROCESSING', 'FULL_OFFER_ISSUED'],
  EVISA_APPROVED: ['eVisa approved', 'EMGS_PROCESSING', 'FULL_OFFER_ISSUED'],
  UNDER_ARRIVAL: ['Preparing arrival', 'EMGS_PROCESSING', 'FULL_OFFER_ISSUED'],
  ARRIVAL_COMPLETED: ['Arrival completed', 'EMGS_PROCESSING', 'FULL_OFFER_ISSUED'],
  POST_ARRIVAL_EMGS: ['EMGS after arrival', 'EMGS_PROCESSING', 'FULL_OFFER_ISSUED'],
  COMPLETED: ['Completed', 'COMPLETED', 'FULL_OFFER_ISSUED'],
  ACTION_REQUIRED: ['Corrections requested', 'AWAITING_VERIFICATION', 'ACTION_REQUIRED'],
  REJECTED: ['Rejected', 'REJECTED', 'REJECTED'],
  WITHDRAWN: ['Withdrawn', null, 'WITHDRAWN'],
  DEFERRED: ['Deferred', null, 'DEFERRED'],
  OFFER_DECLINED: ['Offer declined', null, 'OFFER_DECLINED'],
};
const visaStages = ['AWAITING_EVISA', 'EVISA_APPROVED', 'UNDER_ARRIVAL', 'ARRIVAL_COMPLETED'];
const emgsStages = ['EMGS_PROCESSING', ...visaStages, 'POST_ARRIVAL_EMGS', 'COMPLETED'];
function currentStage(app) {
  if (app.workflowStage) return app.workflowStage;
  if (['REJECTED', 'WITHDRAWN', 'DEFERRED', 'OFFER_DECLINED'].includes(app.admissionStage)) return app.admissionStage;
  if (app.status === 'COMPLETED') return 'COMPLETED';
  if (app.emgsSubmission) {
    if (app.postEvalStatus === 'ARRIVAL_COMPLETED') return 'POST_ARRIVAL_EMGS';
    if (app.emgsPercentage >= 70) return app.postEvalStatus || 'AWAITING_EVISA';
    return 'EMGS_PROCESSING';
  }
  return app.admissionStage;
}

async function changeStage(actor, tenantId, id, body) {
  if (!access.admin(actor)) access.fail('Only an admin can change the application step', 403);
  if (typeof body.stage !== 'string' || !Object.hasOwn(stages, body.stage)) access.fail('Choose a valid application step', 400);
  return prisma.$transaction(async tx => {
    const app = await access.application(actor, tenantId, id, tx);
    if (!Number.isInteger(body.version) || app.admissionVersion !== body.version)
      throw { statusCode: 409, code: 'STALE_VERSION', message: 'This application changed. Review its current step and try again.' };
    if (app.workflowStage === body.stage) return app;
    const [label, mappedStatus, admissionStage] = stages[body.stage];
    const status = mappedStatus || app.status;
    const now = new Date();
    const data = { workflowStage: body.stage, status, admissionStage, admissionVersion: { increment: 1 }, completedAt: body.stage === 'COMPLETED' ? now : null };
    if (['DRAFT', 'INTERNAL_REVIEW', 'ACTION_REQUIRED'].includes(body.stage)) data.isAccepted = false;
    else if (!['REJECTED', 'WITHDRAWN', 'DEFERRED', 'OFFER_DECLINED'].includes(body.stage)) {
      data.isAccepted = true;
      if (!app.acceptedAt) { data.acceptedAt = now; data.acceptedById = actor.id; }
    }
    if (emgsStages.includes(body.stage) && !app.emgsSubmission) data.emgsSubmission = {
      source: 'Admin status update', recordedById: actor.id, recordedAt: now.toISOString(),
      submittedAt: now.toISOString(), reference: null, evidenceDocumentId: null,
    };
    if (visaStages.includes(body.stage)) {
      data.postEvalStatus = body.stage;
      data.arrivalStatus = body.stage === 'ARRIVAL_COMPLETED' ? 'ARRIVED' : 'PLANNED';
    }
    if (body.stage === 'COMPLETED') { data.emgsPercentage = 100; data.progressPct = 100; }
    const updated = await tx.application.update({ where: { id, admissionVersion: body.version }, data });
    const from = currentStage(app);
    await tx.activityLog.create({ data: { tenantId: app.tenantId, userId: actor.id, entity: 'Application', entityId: id, action: 'WORKFLOW_STAGE_CHANGED', oldValue: { stage: from, status: app.status, emgsPercentage: app.emgsPercentage, postEvalStatus: app.postEvalStatus }, newValue: { stage: body.stage, status, emgsPercentage: updated.emgsPercentage, postEvalStatus: updated.postEvalStatus, source: 'Admin status selector' } } });
    await tx.statusHistory.create({ data: { applicationId: id, changedById: actor.id, fromStatus: app.status, toStatus: status, notes: `Admin changed step: ${stages[from]?.[0] || from} → ${label}` } });
    // Supersede only the old admissions follow-up. Payment and document tasks remain intact.
    await tx.paymentWorkflowTask.updateMany({ where: { applicationId: id, taskType: 'ADMISSIONS_NEXT_ACTION', status: 'PENDING' }, data: { status: 'COMPLETED', completedAt: now, completedById: actor.id } });
    if (!['COMPLETED', 'REJECTED', 'WITHDRAWN', 'DEFERRED', 'OFFER_DECLINED'].includes(body.stage)) {
      const title = { INTERNAL_REVIEW: 'Review and accept application', READY_TO_SUBMIT: 'Send application to university', SUBMITTED_TO_UNIVERSITY: 'Follow up on university offer letter', UNDER_UNIVERSITY_REVIEW: 'Follow up on university offer letter', FULL_OFFER_ISSUED: 'Arrange EMGS payment', POST_ARRIVAL_EMGS: 'Update EMGS after arrival' }[body.stage] || `Follow up: ${label}`;
      await tx.paymentWorkflowTask.create({ data: { id: `admissions:${id}:${updated.admissionVersion}`, tenantId: app.tenantId, studentId: app.studentId, applicationId: id, taskType: 'ADMISSIONS_NEXT_ACTION', title, ownerId: actor.id, createdById: actor.id, dueAt: new Date(now.getTime() + 3 * 86400000) } });
    }
    await tx.notificationEvent.create({ data: { tenantId: app.tenantId, applicationId: id, eventKey: `${id}:${updated.admissionVersion}:WORKFLOW_STAGE_CHANGED`, eventType: 'ADMISSIONS_CHANGED', payload: { stage: body.stage, actorId: actor.id } } });
    return updated;
  }, { isolationLevel: 'Serializable' });
}
module.exports = { changeStage, stages };
