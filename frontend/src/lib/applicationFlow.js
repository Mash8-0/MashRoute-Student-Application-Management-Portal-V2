export const APPLICATION_REVIEW_STEPS = [
  'Submit application', 'Admin review', 'Send to university', 'Offer letter',
  'EMGS payment', 'EMGS processing', 'Visa & arrival', 'EMGS after arrival',
];

export const WORKFLOW_OPTIONS = [
  ['DRAFT', 'Draft', 'Application'],
  ['INTERNAL_REVIEW', 'Application submitted · admin review', 'Application'],
  ['READY_TO_SUBMIT', 'Application accepted', 'Application'],
  ['AWAITING_VERIFICATION', 'Awaiting verification', 'Application'],
  ['SUBMITTED_TO_UNIVERSITY', 'Sent to university', 'Application'],
  ['UNDER_UNIVERSITY_REVIEW', 'Awaiting offer letter', 'Application'],
  ['CONDITIONAL_OFFER', 'Conditional offer', 'Application'],
  ['FULL_OFFER_ISSUED', 'Offer letter issued', 'Application'],
  ['EMGS_PAYMENT', 'EMGS payment', 'EMGS & arrival'],
  ['EMGS_PROCESSING', 'EMGS processing', 'EMGS & arrival'],
  ['AWAITING_EVISA', 'Awaiting eVisa', 'EMGS & arrival'],
  ['EVISA_APPROVED', 'eVisa approved', 'EMGS & arrival'],
  ['UNDER_ARRIVAL', 'Preparing arrival', 'EMGS & arrival'],
  ['ARRIVAL_COMPLETED', 'Arrival completed', 'EMGS & arrival'],
  ['POST_ARRIVAL_EMGS', 'EMGS after arrival', 'EMGS & arrival'],
  ['COMPLETED', 'Completed', 'EMGS & arrival'],
  ['ACTION_REQUIRED', 'Corrections requested', 'Other statuses'],
  ['REJECTED', 'Rejected', 'Other statuses'],
  ['WITHDRAWN', 'Withdrawn', 'Other statuses'],
  ['DEFERRED', 'Deferred', 'Other statuses'],
  ['OFFER_DECLINED', 'Offer declined', 'Other statuses'],
];
export function currentWorkflowStage(application) {
  if (application.workflowStage) return application.workflowStage;
  const flow = applicationProcess(application);
  if (flow.paused) return application.admissionStage;
  if (flow.step === 8) return 'COMPLETED';
  if (flow.step === 7) return 'POST_ARRIVAL_EMGS';
  if (flow.step === 6) return application.postEvalStatus || 'AWAITING_EVISA';
  if (flow.step === 5) return application.emgsSubmission ? 'EMGS_PROCESSING' : 'EMGS_PAYMENT';
  if (flow.step === 4) return 'FULL_OFFER_ISSUED';
  return application.admissionStage || 'DRAFT';
}

const process = {
  DRAFT: { step: 0, title: 'Submit application', description: 'Check the student and study details, then send the application to your tenant admin for review.', action: 'Submit application', next: 'INTERNAL_REVIEW', owner: 'Tenant admin, staff or agent' },
  ACTION_REQUIRED: { step: 0, title: 'Corrections requested', description: 'Update the requested details or documents, then submit the application again for admin review.', action: 'Resubmit application', next: 'INTERNAL_REVIEW', owner: 'Tenant admin, staff or agent' },
  INTERNAL_REVIEW: { step: 1, title: 'Review & accept application', description: 'Check the student details and uploaded documents. Accept the application when it is ready, or request corrections.', action: 'Accept application', next: 'READY_TO_SUBMIT', admin: true, owner: 'Tenant admin' },
  READY_TO_SUBMIT: { step: 2, title: 'Send to university', description: 'The tenant admin has accepted this application. Send it to the university, then mark it as sent.', action: 'Mark as sent to university', next: 'SUBMITTED_TO_UNIVERSITY', admin: true, owner: 'Tenant admin' },
  AWAITING_VERIFICATION: { step: 2, title: 'Awaiting verification', description: 'Finish checking the student details, then send the application to the university.', action: 'Mark as sent to university', next: 'SUBMITTED_TO_UNIVERSITY', admin: true, owner: 'Tenant admin' },
  SUBMITTED_TO_UNIVERSITY: { step: 3, title: 'Awaiting offer letter', description: 'The application has been sent to the university. Upload the offer letter when it arrives.', action: 'Record offer letter', next: 'FULL_OFFER_ISSUED', admin: true, owner: 'Tenant admin' },
  UNDER_UNIVERSITY_REVIEW: { step: 3, title: 'Awaiting offer letter', description: 'The application is with the university. Upload the offer letter when it arrives.', action: 'Record offer letter', next: 'FULL_OFFER_ISSUED', admin: true, owner: 'Tenant admin' },
  CONDITIONAL_OFFER: { step: 3, title: 'Conditional offer received', description: 'Complete the university’s conditions before recording the full offer letter.', action: 'Record full offer letter', next: 'FULL_OFFER_ISSUED', admin: true, owner: 'Tenant admin' },
  OFFER_DECLINED: { step: -1, title: 'Offer declined', description: 'The student’s decision is recorded in Activity.', paused: true },
  REJECTED: { step: -1, title: 'Application rejected', description: 'The reason for this decision is recorded in Activity.', paused: true },
  WITHDRAWN: { step: -1, title: 'Application withdrawn', description: 'The application and its documents remain available for reference.', paused: true },
  DEFERRED: { step: -1, title: 'Application deferred', description: 'Reopen the draft when the student is ready for the next intake.', action: 'Reopen draft', next: 'DRAFT', paused: true },
};
export const emgsPaymentCleared = application => ['FULLY_PAID', 'OVERPAID', 'NOT_REQUIRED'].includes(application.emgsPaymentStatus);

export function applicationProcess(application) {
  const position = application.workflowStage;
  const stage = position || application.admissionStage || 'DRAFT';
  // A chosen position takes priority over retained documents and historic milestones.
  if (position && process[position]) return process[position];
  if (process[stage]?.paused) return process[stage];
  if (position === 'COMPLETED' || (!position && application.status === 'COMPLETED')) return { step: 8, title: 'Application completed', description: 'The application is marked complete. You can view its documents and history, or change the current step if an update is needed.', owner: 'Completed' };
  const visaPosition = ['AWAITING_EVISA', 'EVISA_APPROVED', 'UNDER_ARRIVAL'].includes(position);
  const afterArrival = ['ARRIVAL_COMPLETED', 'POST_ARRIVAL_EMGS'].includes(position);
  const inEmgs = position === 'EMGS_PROCESSING' || visaPosition || afterArrival || (!position && application.emgsSubmission);
  if (inEmgs) {
    if (![0, 5, 10, 15, 32, 35, 70, 80, 90, 100].includes(application.emgsPercentage || 0)) return { step: 5, title: 'Confirm EMGS progress', description: 'This application has a progress value from the previous workflow. Check the official update and choose the current percentage to continue.', action: 'Update EMGS progress', command: 'emgs', admin: true, owner: 'Tenant admin' };
    if (afterArrival || (!position && application.postEvalStatus === 'ARRIVAL_COMPLETED')) return { step: 7, title: 'Continue EMGS after arrival', description: 'Record medical, endorsement and final EMGS updates here until the application is complete.', action: 'Update EMGS progress', command: 'emgs', admin: true, owner: 'Tenant admin' };
    if (visaPosition || (!position && (application.emgsPercentage || 0) >= 70)) return { step: 6, title: 'Visa & arrival', description: 'Complete the visa documents, flight details and arrival confirmation below. EMGS processing continues after arrival.', action: 'Open arrival checklist', command: 'arrival', owner: 'Staff / agent uploads · tenant admin confirms' };
    return { step: 5, title: 'EMGS processing', description: 'Record official EMGS updates here. When eVAL is approved, the next step is visa and arrival.', action: 'Update EMGS progress', command: 'emgs', admin: true, owner: 'Tenant admin' };
  }
  if (['FULL_OFFER_ISSUED', 'OFFER_ACCEPTED', 'EMGS_PAYMENT'].includes(stage) || application.status === 'OFFER_LETTER_ISSUED' || application.status === 'EMGS_PROCESSING') {
    if (emgsPaymentCleared(application)) return { step: 5, title: application.emgsSubmission ? 'Continue EMGS processing' : 'Start EMGS processing', description: 'EMGS payment is cleared. Continue when the application is ready for EMGS.', action: application.emgsSubmission ? 'Continue EMGS processing' : 'Start EMGS processing', command: 'submission', admin: true, owner: 'Tenant admin' };
    return { step: 4, title: 'EMGS payment', description: 'The offer letter is ready. Set up the EMGS fee, submit payment proof, and have the tenant admin verify it.', action: 'Open EMGS payment', command: 'payment', owner: 'Tenant, staff or agent uploads · admin verifies' };
  }
  return process[stage] || process.DRAFT;
}

export function applicationStageLabel(application) {
  if (application.workflowStage) return WORKFLOW_OPTIONS.find(([value]) => value === application.workflowStage)?.[1] || 'Application';
  const flow = applicationProcess(application);
  if (flow.step >= 4 || flow.paused) return flow.title === 'Application completed' ? 'Completed' : flow.title;
  return { DRAFT: 'Draft', ACTION_REQUIRED: 'Corrections requested', INTERNAL_REVIEW: 'Awaiting admin review', READY_TO_SUBMIT: 'Application accepted', SUBMITTED_TO_UNIVERSITY: 'Awaiting offer letter', UNDER_UNIVERSITY_REVIEW: 'Awaiting offer letter', CONDITIONAL_OFFER: 'Conditional offer' }[application.admissionStage] || { SUBMITTED: 'Awaiting admin review', ACCEPTED: 'Application accepted', SENT_TO_UNIVERSITY: 'Awaiting offer letter', AWAITING_OFFER_LETTER: 'Awaiting offer letter' }[application.status] || 'Draft';
}
