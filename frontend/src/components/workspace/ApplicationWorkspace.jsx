import { ArrowLeft, Check, Clock, Circle, PauseCircle } from 'lucide-react';
import { applicationProcess, currentWorkflowStage, emgsPaymentCleared } from '../../lib/applicationFlow';
import { Link } from 'react-router-dom';
import { formatDate } from '../../lib/utils';
import '../../styles/student-profile.css';
import '../../styles/applications.css';

export function WorkspaceHeader({ title, description, eyebrow = 'APPLICATION WORKSPACE', back, actions, avatar, badge }) {
  return <>
    {back && <Link className="application-back" to="/applications"><ArrowLeft size={14} /> All applications</Link>}
    <header className={`application-header${avatar ? ' application-student-header' : ''}`}>
      <div className="application-header-identity">{avatar}<div className="application-header-copy">{eyebrow && <p className="profile-eyebrow">{eyebrow}</p>}<div className="application-header-title"><h1>{title}</h1>{badge}</div><p className="application-description">{description}</p></div></div>
      {actions && <div className="application-header-actions">{actions}</div>}
    </header>
  </>;
}

const journey = [
  ['DRAFT', 'Draft'],
  ['INTERNAL_REVIEW', 'Application submitted'],
  ['READY_TO_SUBMIT', 'Application accepted'],
  ['AWAITING_VERIFICATION', 'Awaiting verification'],
  ['SUBMITTED_TO_UNIVERSITY', 'Sent to university'],
  ['UNDER_UNIVERSITY_REVIEW', 'Awaiting offer letter'],
  ['FULL_OFFER_ISSUED', 'Offer letter issued'],
  ['EMGS_PAYMENT', 'EMGS payment'],
  ['EMGS_PROCESSING', 'EMGS processing'],
  ['AWAITING_EVISA', 'Visa & arrival'],
  ['ARRIVAL_COMPLETED', 'Arrival completed'],
  ['POST_ARRIVAL_EMGS', 'EMGS after arrival'],
  ['COMPLETED', 'Completed'],
];
// The date each stage was reached, where the application records one (the offer, fees, EMGS and arrival dates the team asks for).
const STAGE_DATE = {
  DRAFT: 'createdAt', INTERNAL_REVIEW: 'submittedAt', READY_TO_SUBMIT: 'acceptedAt', FULL_OFFER_ISSUED: 'offerLetterUploadedAt',
  EMGS_PAYMENT: 'paymentVerifiedAt', EMGS_PROCESSING: 'emgsApprovalUploadedAt', AWAITING_EVISA: 'evisaUploadedAt',
  ARRIVAL_COMPLETED: 'arrivalDate', COMPLETED: 'completedAt',
};
// A stopped application is not "behind": it says what happened and what can be done, in a tone that matches.
const STOPPED_TONE = { REJECTED: 'border-red-500/40 bg-red-500/5 text-red-800 dark:text-red-200', OFFER_DECLINED: 'border-amber-500/40 bg-amber-500/5 text-amber-900 dark:text-amber-200', WITHDRAWN: 'border-amber-500/40 bg-amber-500/5 text-amber-900 dark:text-amber-200', DEFERRED: 'border-amber-500/40 bg-amber-500/5 text-amber-900 dark:text-amber-200' };
const when = (value) => value ? <small><time dateTime={String(value)}>{formatDate(value)}</time></small> : null;

export function ApplicationJourney({ application }) {
  const stage = currentWorkflowStage(application);
  const current = applicationProcess(application);
  const timelineStage = ({ CONDITIONAL_OFFER: 'FULL_OFFER_ISSUED', OFFER_ACCEPTED: 'FULL_OFFER_ISSUED', EVISA_APPROVED: 'AWAITING_EVISA', UNDER_ARRIVAL: 'AWAITING_EVISA' })[stage] || stage;
  const index = journey.findIndex(([key]) => key === timelineStage);
  const checks = [
    ['Offer letter uploaded', !!application.offerLetterUrl, application.offerLetterUploadedAt],
    ['Payment proof submitted', !!application.paymentProofUrl || ['PENDING_VERIFICATION', 'PARTIALLY_PAID', 'FULLY_PAID', 'OVERPAID'].includes(application.emgsPaymentStatus), application.paymentProofUploadedAt],
    [application.emgsPaymentStatus === 'NOT_REQUIRED' ? 'Payment not required' : 'Payment verified', emgsPaymentCleared(application), application.paymentVerifiedAt],
    ['Invoice issued', !!application.invoiceIssuedAt, application.invoiceIssuedAt],
  ];
  return <section className="application-timeline-card" aria-label="Application workflow">
    <h3><Clock size={19} />Application workflow</h3>
    {current.paused && <p role="status" className={`mt-4 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs leading-5 ${STOPPED_TONE[stage] || STOPPED_TONE.WITHDRAWN}`}><PauseCircle size={16} className="mt-px shrink-0" aria-hidden="true" /><span><strong className="font-semibold">{current.title}.</strong> {current.description} Your admin can choose a step to resume.</span></p>}
    <ol className="application-timeline" aria-label="Application process">
      {journey.map(([key, title], item) => {
        const done = !current.paused && index > item;
        const active = !current.paused && index === item;
        return <li key={key} className={done ? 'is-complete' : active ? 'is-current' : ''} aria-current={active ? 'step' : undefined}>
          <span className="timeline-dot" aria-hidden="true">{done ? <Check size={14} /> : active ? <span /> : <Circle size={10} />}</span>
          <div><strong>{title}</strong>{active && <small>Current step</small>}{(done || active) && when(application[STAGE_DATE[key]])}{key === 'AWAITING_EVISA' && application.flightDate && <small>Flight <time dateTime={String(application.flightDate)}>{formatDate(application.flightDate)}</time></small>}
            {key === 'FULL_OFFER_ISSUED' && <ul className="workflow-document-checks" aria-label="Offer and payment records">{checks.map(([label, complete, date]) => <li key={label} className={complete ? 'is-saved' : ''}><span aria-label={complete ? 'Saved' : 'Pending'}>{complete ? <Check size={12} /> : <Circle size={12} />}</span><span>{label}{complete && date && <> · <time dateTime={String(date)}>{formatDate(date)}</time></>}</span></li>)}</ul>}
          </div>
        </li>;
      })}
    </ol>
  </section>;
}
