import { ArrowLeft, Check } from 'lucide-react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { cn } from '../../lib/utils';
import { applicationDetail } from '../data/ledger.js';
import { Amount } from '../ui/Money';
import StatusPill from '../ui/StatusPill';
import { weekdayDate } from '../ui/format';

const CLAIM_LABEL = { DRAFT: ['neutral', 'Draft claim'], SUBMITTED: ['warning', 'Claim submitted'] };

// Stand-in for the real application workspace: just enough to prove the round trip from Finance and back,
// and to show a long Bangla name, a long programme title and the milestone route.
export default function ApplicationPeek() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const app = applicationDetail(id);
  const from = location.state?.from ?? 'Ready to claim';
  const back = () => (location.key !== 'default' ? navigate(-1) : navigate('/finance'));

  if (!app) return <div className="space-y-4"><h1 className="text-xl font-bold">Application not found</h1><Button variant="outline" onClick={back}>Back to Finance</Button></div>;
  const done = app.milestones.filter((milestone) => milestone.state === 'done');
  const current = done.at(-1);

  return <article className="space-y-6" data-testid="application-peek">
    <Button variant="ghost" size="sm" className="-ml-2" onClick={back} data-testid="back-to-finance"><ArrowLeft size={16} aria-hidden="true" />Back to Finance · {from}</Button>

    <header className="relative border-b border-border pb-5 before:absolute before:bottom-0 before:left-0 before:h-[3px] before:w-12 before:rounded-full before:[background:var(--brand-gradient)]">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary dark:text-indigo-300">Application workspace</p>
      <h1 className="mt-1 break-words text-xl font-bold tracking-tight sm:text-2xl" lang={app.student.nameLang}>{app.student.fullName}</h1>
      {app.student.latinName && <p className="mt-0.5 break-words text-sm text-muted-foreground">{app.student.latinName}</p>}
      <p className="mt-2 max-w-3xl break-words text-sm">{app.program}</p>
      <dl className="mt-4 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        {[['Reference', app.referenceNo], ['University', app.university.name], ['Intake', app.intake], ['Counsellor', app.agent]].map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words font-medium">{value}</dd></div>)}
      </dl>
    </header>

    <section aria-label="Current step and next action" className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><StatusPill tone="success">Registered</StatusPill><span className="text-xs text-muted-foreground">Current step: {current.label} · {weekdayDate(current.date)}</span></div>
          <p className="mt-2 text-sm font-medium">No blockers. Registration is confirmed, so the commission can be claimed from the university.</p></div>
        <Button onClick={back}>Back to the claim queue</Button>
      </div>
    </section>

    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <section aria-label="Milestones" className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-base font-semibold">Journey</h2>
        <ol className="mt-4 space-y-5 border-l border-border pl-6">
          {app.milestones.map((milestone) => <li key={milestone.label} className="relative">
            <span className={cn('absolute -left-[35px] top-0 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2', milestone.state === 'done' ? 'border-transparent text-white [background:var(--brand-gradient)]' : 'border-border bg-card')} aria-hidden="true">{milestone.state === 'done' && <Check size={12} strokeWidth={3} />}</span>
            <p className="text-sm font-medium">{milestone.label}<span className="sr-only"> — {milestone.state === 'done' ? 'done' : 'not yet'}</span></p>
            <p className="text-xs text-muted-foreground">{weekdayDate(milestone.date)} · {milestone.detail}</p>
          </li>)}
        </ol>
      </section>
      <section aria-label="Commission on this application" className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-base font-semibold">Commission</h2>
        <ul className="mt-3 divide-y divide-border">
          {app.commissions.map((commission) => {
            const [tone, label] = CLAIM_LABEL[commission.claimStatus] ?? ['success', 'Ready to claim'];
            return <li key={commission.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3 text-sm">
              <div className="min-w-0"><p className="break-words font-medium">{commission.label}</p><div className="mt-1"><StatusPill tone={commission.claimStatus ? tone : 'success'}>{commission.claimStatus ? label : 'Ready to claim'}</StatusPill></div></div>
              <div className="text-right"><Amount value={commission.unbilled} currency={commission.currency} className="font-semibold" /><p className="mt-0.5 text-xs text-muted-foreground">of <Amount value={commission.contract} currency={commission.currency} /></p></div>
            </li>;
          })}
        </ul>
      </section>
    </div>
  </article>;
}
