import { useState } from 'react';
import { ArrowLeft, ArrowRight, FileText } from 'lucide-react';
import RouteLine, { JOURNEY } from '../../../components/brand/RouteLine';
import StatusBadge from '../../../components/common/StatusBadge';
import { Button } from '../../../components/ui/button';

// A working miniature of one application. Everything here is a fixed sample; it never reads tenant records.
// The visitor sets the pace: tap a stage, press ← / → (Home / End jump), or use Previous / Next. Nothing advances by itself.
const STUDENT = { name: 'Aisha Rahman', reference: 'SAMPLE-0001', programme: 'BSc (Hons) Computer Science', university: 'Sample University Malaysia', intake: 'September 2026' };

const STAGES = [
  { ...JOURNEY[0], stage: 'Application submitted', date: '12 May 2026', document: 'Passport copy', status: 'VERIFIED', statusLabel: 'Verified', next: 'A counsellor reviews the documents, then sends the application to the university.' },
  { ...JOURNEY[1], stage: 'Offer letter issued', date: '2 Jun 2026', document: 'Offer letter (PDF)', status: 'ISSUED', statusLabel: 'Issued to student', next: 'The student accepts the offer and the initial university fees are paid and verified.' },
  { ...JOURNEY[2], stage: 'EMGS processing', date: '24 Jun 2026', document: 'EMGS approval letter', status: 'PENDING', statusLabel: 'Waiting for EMGS', next: 'The admin confirms EMGS progress, then prepares the visa and arrival documents.' },
  { ...JOURNEY[3], stage: 'Arrival confirmed', date: '14 Sep 2026', document: 'Arrival confirmation', status: 'VERIFIED', statusLabel: 'Verified', next: 'Registration at the university is confirmed and the case can be completed.' },
];

export default function JourneyDemo({ headingRef }) {
  const [index, setIndex] = useState(0);
  const current = STAGES[index];
  const step = (delta) => setIndex((value) => Math.min(STAGES.length - 1, Math.max(0, value + delta)));

  return <section id="workflow" aria-labelledby="workflow-title" className="scroll-mt-20" data-testid="journey-demo">
    <div className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="workflow-title" ref={headingRef} tabIndex={-1} className="text-lg font-semibold tracking-tight outline-none">Follow one application</h2>
        <span className="rounded-full border border-border bg-muted/60 px-2.5 py-1 text-[11px] font-semibold text-foreground/70" data-testid="sample-label">Sample · synthetic student</span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Pick a stage to see what the team sees there.</p>

      <dl className="mt-4 grid gap-x-6 gap-y-2 rounded-xl bg-muted/40 p-4 text-sm sm:grid-cols-2">
        <div><dt className="text-xs text-muted-foreground">Student</dt><dd className="font-medium">{STUDENT.name}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Reference</dt><dd className="font-medium tabular-nums">{STUDENT.reference}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Programme</dt><dd className="font-medium">{STUDENT.programme}</dd></div>
        <div><dt className="text-xs text-muted-foreground">University · intake</dt><dd className="font-medium">{STUDENT.university} · {STUDENT.intake}</dd></div>
      </dl>

      <div className="mt-6 px-1">
        <RouteLine draw index={index} stops={JOURNEY} onSelect={(i) => setIndex(i)} label="Sample application stage" />
      </div>

      <div role="status" aria-live="polite" aria-label="Sample application details" data-testid="journey-panel" className="mt-6 space-y-4 rounded-xl border border-border p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Stage</p>
          <p className="text-xs text-muted-foreground tabular-nums">{current.date}</p>
        </div>
        <p className="-mt-3 text-base font-semibold" data-testid="journey-stage">{current.stage}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Document</p>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm font-medium" data-testid="journey-document"><FileText size={15} className="text-muted-foreground" aria-hidden="true" />{current.document}<StatusBadge status={current.status} label={current.statusLabel} /></p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Next step</p>
            <p className="mt-1 text-sm leading-6" data-testid="journey-next">{current.next}</p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <Button variant="outline" size="sm" onClick={() => step(-1)} disabled={index === 0}><ArrowLeft size={14} aria-hidden="true" />Previous stage</Button>
        <p className="text-xs text-muted-foreground">Stage {index + 1} of {STAGES.length}</p>
        <Button variant="outline" size="sm" onClick={() => step(1)} disabled={index === STAGES.length - 1}>Next stage<ArrowRight size={14} aria-hidden="true" /></Button>
      </div>
    </div>
  </section>;
}
