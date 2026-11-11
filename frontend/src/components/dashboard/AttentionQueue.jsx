import { useId, useMemo } from 'react';
import { CheckCircle2, ChevronDown, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import Expandable from '../ui/Expandable';
import { Skeleton, Spinner } from '../ui/loading';
import { buttonVariants } from '../ui/button';
import StatusBadge from '../common/StatusBadge';
import RecordLink from '../common/RecordLink';
import EmptyState from '../common/EmptyState';
import ErrorState from '../common/ErrorState';
import { STEPS } from '../students/profile';
import { useQueryParams } from '../../hooks/useQueryParams';
import { useOpenRecord, useRestoreOnReturn } from '../../hooks/useReturnToList';
import { cn } from '../../lib/utils';

// The first thing a tenant administrator sees: active applications whose student profile has gaps, furthest along first. A row says
// what is wrong in one line; opening it lists every missing document or section with a link that goes straight to it. Open rows
// live in the address (?open=), so Back from a student or application returns to the same rows, scroll position and focus.
const fixTo = (studentId, issue) => `/students/${studentId}/edit?step=${issue.step}&focus=${encodeURIComponent(issue.field)}`;
const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

function Row({ item, open, onToggle, onOpen }) {
  const id = useId();
  const [first, ...rest] = item.issues.length ? item.issues.map((issue) => issue.label) : item.warnings;
  const missing = item.issues.length;
  const subject = `${item.student.fullName}, ${item.referenceNo}`;
  return <li data-testid="attention-row" data-application-id={item.applicationId} className="border-b border-border last:border-b-0">
    <h3>
      <button type="button" aria-expanded={open} aria-controls={`${id}-panel`} data-focus-key={`attn:${item.applicationId}`} onClick={onToggle}
        className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 px-4 py-3.5 text-left outline-none transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5">
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="break-words text-sm font-semibold">{item.student.fullName}</span>
            <StatusBadge status={item.status} />
          </span>
          <span className="mt-0.5 block break-words text-xs text-muted-foreground">{[item.referenceNo, item.university, item.program].filter(Boolean).join(' · ')}</span>
          <span className="mt-1.5 flex items-start gap-1.5 break-words text-xs font-medium text-amber-700 dark:text-amber-300">
            <TriangleAlert size={13} className="mt-px shrink-0" aria-hidden="true" />
            <span>{first}{rest.length > 0 && <span className="font-normal text-muted-foreground"> · +{rest.length} more</span>}</span>
          </span>
        </span>
        <span className="flex items-center gap-3 pt-0.5">
          <span className="text-right text-xs text-muted-foreground"><span className="block text-sm font-semibold tabular-nums text-foreground">{missing ? plural(missing, 'item') : 'Review'}</span>{missing ? 'missing' : 'needed'}<span className="sr-only"> for {subject}</span></span>
          <ChevronDown size={16} aria-hidden="true" className={cn('shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none', open && 'rotate-180')} />
        </span>
      </button>
    </h3>
    <Expandable open={open} id={`${id}-panel`} label={`What is missing for ${subject}`}>
      <div className="space-y-3 px-4 pb-4 sm:px-5">
        <ul className="divide-y divide-border rounded-lg border border-border bg-muted/30 text-sm">
          {item.issues.map((issue) => <li key={issue.field} className="flex items-center justify-between gap-3 px-3 py-2.5">
            <span className="min-w-0"><span className="block font-medium">{issue.label}</span><span className="block text-xs text-muted-foreground">{STEPS[issue.step] || 'Student profile'}</span></span>
            <RecordLink to={fixTo(item.student.id, issue)} onOpen={() => onOpen(fixTo(item.student.id, issue), item)} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'shrink-0')}>Fix<span className="sr-only"> {issue.label}</span></RecordLink>
          </li>)}
          {item.warnings.map((warning) => <li key={warning} className="flex items-start gap-2 px-3 py-2.5 text-amber-800 dark:text-amber-200"><TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden="true" /><span>{warning}</span></li>)}
        </ul>
        <div className="flex flex-wrap gap-2">
          <RecordLink to={`/applications/${item.applicationId}`} onOpen={() => onOpen(`/applications/${item.applicationId}`, item)} className={buttonVariants({ variant: 'outline', size: 'sm' })}>Open application</RecordLink>
          <RecordLink to={`/students/${item.student.id}`} onOpen={() => onOpen(`/students/${item.student.id}`, item)} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Student profile</RecordLink>
        </div>
      </div>
    </Expandable>
  </li>;
}

export default function AttentionQueue({ state }) {
  const [params, update] = useQueryParams();
  const openRecord = useOpenRecord();
  const open = useMemo(() => new Set((params.get('open') || '').split(',').filter(Boolean)), [params]);
  const { data, error, loading, updating, reload } = state;
  useRestoreOnReturn(!!data);
  const toggle = (applicationId) => { const next = new Set(open); if (next.has(applicationId)) next.delete(applicationId); else next.add(applicationId); update({ open: [...next].join(',') || null }); };
  const onOpen = (to, item) => openRecord(to, { focusKey: `attn:${item.applicationId}`, from: 'Dashboard' });
  const total = data?.total;

  return <section aria-labelledby="attention-heading" data-testid="attention-queue" className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
    <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 border-b border-border px-4 py-4 sm:px-5">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h2 id="attention-heading" className="text-base font-semibold">Needs attention</h2>
          <span data-testid="attention-count" aria-label={total == null ? 'Not loaded' : plural(total, 'application')} className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold tabular-nums">{total ?? '—'}</span>
        </div>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">Active applications whose student profile is missing documents or details. Furthest along first.</p>
      </div>
      {updating && <span role="status" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Spinner />Updating…</span>}
    </header>
    {error && !data ? <div className="p-4"><ErrorState title="The queue could not be loaded" message={error.response?.data?.message || 'Check your connection and try again.'} onRetry={reload} retrying={loading} /></div>
      : !data ? <div role="status" aria-label="Loading the queue" className="space-y-px">{[0, 1, 2].map((row) => <div key={row} className="px-5 py-4"><Skeleton className="h-4 w-56 max-w-full" /><Skeleton className="mt-2 h-3 w-72 max-w-full" /></div>)}</div>
      : data.items.length === 0 ? <EmptyState icon={CheckCircle2} title="Nothing needs attention" description="Every active application has a complete student profile. New gaps will appear here as they are found."
        action={<div className="flex flex-wrap justify-center gap-2"><Link to="/applications/new" className={buttonVariants({ variant: 'outline', size: 'sm' })}>New application</Link><Link to="/students/new" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Add a student</Link></div>} />
      : <>
        {error && <div className="border-b border-border p-3"><ErrorState compact title="Could not refresh the queue" message="Showing the last successful list." onRetry={reload} retrying={loading} /></div>}
        <ul>{data.items.map((item) => <Row key={item.applicationId} item={item} open={open.has(item.applicationId)} onToggle={() => toggle(item.applicationId)} onOpen={onOpen} />)}</ul>
        {data.total > data.shown && <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground">Showing {data.shown} of {data.total} applications. Fix the first ones and the rest move up.</p>}
      </>}
  </section>;
}
