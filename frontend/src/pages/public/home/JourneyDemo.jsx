import { useState } from 'react';
import { ArrowLeft, ArrowRight, FileCheck2, FileText } from 'lucide-react';
import RouteLine, { JOURNEY } from '../../../components/brand/RouteLine';
import StatusBadge from '../../../components/common/StatusBadge';
import { Button } from '../../../components/ui/button';
import { useStaticMotion } from '../../../hooks/useStaticMotion';

export const STUDENT = {
  name: 'Aisha Rahman',
  reference: 'SAMPLE-0001',
  programme: 'BSc (Hons) Computer Science',
  university: 'Sample University Malaysia',
  intake: 'September 2026',
};

export const STAGES = [
  {
    ...JOURNEY[0],
    stage: 'Application submitted',
    date: '12 May 2026',
    document: 'Passport copy',
    status: 'VERIFIED',
    statusLabel: 'Verified',
    next: 'A counsellor reviews the documents, then sends the application to the university.',
    chapterTitle: 'One student. One clear starting point.',
    chapterBody: 'Identity, programme choice, ownership and documents come together before the application leaves the agency. Everyone starts from the same verified record.',
  },
  {
    ...JOURNEY[1],
    stage: 'Offer letter issued',
    date: '2 Jun 2026',
    document: 'Offer letter (PDF)',
    status: 'ISSUED',
    statusLabel: 'Issued to student',
    next: 'The student accepts the offer and the initial university fees are paid and verified.',
    chapterTitle: 'Turn a university decision into momentum.',
    chapterBody: 'The offer, its source file and the next fee action stay attached to the case. Staff no longer need to reconstruct what happened from an inbox.',
  },
  {
    ...JOURNEY[2],
    stage: 'EMGS processing',
    date: '24 Jun 2026',
    document: 'EMGS approval letter',
    status: 'PENDING',
    statusLabel: 'Waiting for EMGS',
    next: 'The admin confirms EMGS progress, then prepares the visa and arrival documents.',
    chapterTitle: 'Make progress visible, not assumed.',
    chapterBody: 'EMGS milestones, supporting evidence and blockers are recorded in sequence. The next action changes only after the workflow change is saved.',
  },
  {
    ...JOURNEY[3],
    stage: 'Arrival confirmed',
    date: '14 Sep 2026',
    document: 'Arrival confirmation',
    status: 'VERIFIED',
    statusLabel: 'Verified',
    next: 'Registration at the university is confirmed and the case can be completed.',
    chapterTitle: 'Carry the record all the way to campus.',
    chapterBody: 'Visa, flight and arrival details complete the same application history. The team can close the case with a record they can actually trace.',
  },
];

export default function JourneyDemo({ headingRef, index: controlledIndex, onIndexChange }) {
  const [internalIndex, setInternalIndex] = useState(0);
  const still = useStaticMotion();
  const index = controlledIndex ?? internalIndex;
  const current = STAGES[index];
  const select = (next) => {
    if (onIndexChange) onIndexChange(next);
    else setInternalIndex(next);
  };
  const step = (delta) => select(Math.min(STAGES.length - 1, Math.max(0, index + delta)));

  return <section id="workflow" aria-labelledby="workflow-title" className="journey-demo scroll-mt-24" data-testid="journey-demo">
    <div className="journey-card">
      <div className="journey-card-heading">
        <div>
          <p className="journey-kicker"><span aria-hidden="true" /> Interactive product preview</p>
          <h2 id="workflow-title" ref={headingRef} tabIndex={-1} className="outline-none">Follow one application</h2>
        </div>
        <span className="journey-sample" data-testid="sample-label">Sample · synthetic student</span>
      </div>
      <p className="journey-intro">Scroll the chapters or choose a milestone. The case stays with you.</p>

      <dl className="journey-student">
        <div><dt>Student</dt><dd>{STUDENT.name}</dd></div>
        <div><dt>Reference</dt><dd>{STUDENT.reference}</dd></div>
        <div className="journey-student-wide"><dt>Programme</dt><dd>{STUDENT.programme}</dd></div>
        <div className="journey-student-wide"><dt>University · intake</dt><dd>{STUDENT.university} · {STUDENT.intake}</dd></div>
      </dl>

      <div className="journey-route">
        <RouteLine draw showComplete={still} index={index} stops={JOURNEY} onSelect={(next) => select(next)} label="Sample application stage" />
      </div>

      <div role="status" aria-live="polite" aria-label="Sample application details" data-testid="journey-panel" className="journey-panel">
        <div key={current.key} className="journey-panel-content">
          <div className="journey-stage-line">
            <p>Current stage</p>
            <time>{current.date}</time>
          </div>
          <p className="journey-stage-title" data-testid="journey-stage">{current.stage}</p>
          <div className="journey-detail-grid">
            <div>
              <p className="journey-label"><FileText size={13} aria-hidden="true" /> Document</p>
              <p className="journey-document" data-testid="journey-document"><FileCheck2 size={17} aria-hidden="true" /><span>{current.document}</span><StatusBadge status={current.status} label={current.statusLabel} /></p>
            </div>
            <div>
              <p className="journey-label">Next action</p>
              <p className="journey-next" data-testid="journey-next">{current.next}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="journey-controls">
        <Button variant="outline" size="sm" onClick={() => step(-1)} disabled={index === 0}><ArrowLeft size={14} aria-hidden="true" />Previous stage</Button>
        <p>Stage <span className="tabular-nums">{index + 1}</span> of <span className="tabular-nums">{STAGES.length}</span></p>
        <Button variant="outline" size="sm" onClick={() => step(1)} disabled={index === STAGES.length - 1}>Next stage<ArrowRight size={14} aria-hidden="true" /></Button>
      </div>
    </div>
  </section>;
}
