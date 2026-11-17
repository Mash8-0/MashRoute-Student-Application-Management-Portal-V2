import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, FolderOpen, Plus, RefreshCw, Search, SearchX, X } from 'lucide-react';
import { applicationAPI } from '../../api/endpoints';
import { useAuthStore } from '../../store/authStore';
import { useScopedQuery } from '../../hooks/useScopedQuery';
import { useQueryParams } from '../../hooks/useQueryParams';
import { useOpenRecord, useRestoreOnReturn } from '../../hooks/useReturnToList';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import RecordLink from '../../components/common/RecordLink';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import Expandable from '../../components/ui/Expandable';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Skeleton, Spinner } from '../../components/ui/loading';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select';
import { applicationStageLabel } from '../../lib/applicationFlow';
import { APPLICATION_STATUSES, cn, formatDate, formatStatusLabel } from '../../lib/utils';

// Search first: find an application by student, passport or reference, narrow it by stage, open it. Search, stage and page live in the
// address, so Back from a record returns to the same results, scroll position and row. "No applications yet" and "No matches" are
// different situations and say different things.
const PAGE_SIZE = 15;
const PRIORITY = { HIGH: ['High priority', 'bg-amber-500/10 text-amber-700 dark:text-amber-300'], URGENT: ['Urgent', 'bg-red-500/10 text-red-700 dark:text-red-300'] };

const Priority = ({ value }) => PRIORITY[value] ? <span className={cn('inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold', PRIORITY[value][1])}>{PRIORITY[value][0]}</span> : null;
const detailLine = (application) => [application.program || 'Course not selected', application.intake || application.intakeYear || 'Intake pending'].join(' · ');

export function getNextAction(application) {
  const status = application?.status;
  if (
    status === 'AWAITING_VERIFICATION' ||
    application?.missingPassport ||
    application?.issues?.some((i) => i.field === 'passport' || (i.label && i.label.toLowerCase().includes('passport')))
  ) {
    return 'Upload passport page';
  }
  if (status === 'DRAFT') return 'Complete and submit';
  if (status === 'SUBMITTED') return 'Awaiting review';
  if (status === 'SENT_TO_UNIVERSITY') return 'Waiting for university';
  if (status === 'AWAITING_OFFER_LETTER') return 'Chase offer letter';
  if (status === 'OFFER_LETTER_ISSUED') return 'Collect fees';
  if (status === 'EMGS_PROCESSING') return 'EMGS in progress';
  if (status === 'COMPLETED') return 'Complete';
  return formatStatusLabel(status);
}

function NextActionCell({ application }) {
  const nextAction = getNextAction(application);
  if (nextAction === 'Upload passport page') {
    return (
      <Link
        to={`/applications/${application.id}?tab=documents`}
        className="font-medium text-xs text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-indigo-300"
      >
        Upload passport page
      </Link>
    );
  }
  return <span className="text-xs text-muted-foreground">{nextAction}</span>;
}

function RequirementsCell({ application, expanded, onToggle }) {
  const reqs = application?.requirements || application?.conditions || application?.issues || [];
  if (!reqs.length) return null;
  const first = typeof reqs[0] === 'string' ? reqs[0] : reqs[0]?.description || reqs[0]?.label || reqs[0]?.name || 'Requirement';
  const rest = reqs.slice(1);
  const isOpen = expanded.has(application.id);

  return (
    <div className="mt-1">
      <span className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-300">
        <span>{first}</span>
        {rest.length > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggle(application.id);
            }}
            className="font-semibold text-xs text-primary hover:underline"
          >
            +{rest.length} more
          </button>
        )}
      </span>
      {rest.length > 0 && (
        <Expandable open={isOpen} id={`reqs-${application.id}`} label={`Requirements for ${application.referenceNo}`}>
          <ul className="mt-1 space-y-0.5 border-l border-border pl-2 text-xs text-muted-foreground">
            {rest.map((r, i) => (
              <li key={i}>{typeof r === 'string' ? r : r?.description || r?.label || r?.name}</li>
            ))}
          </ul>
        </Expandable>
      )}
    </div>
  );
}

export default function Applications() {
  const user = useAuthStore((state) => state.user);
  const [params, update] = useQueryParams();
  const openRecord = useOpenRecord();
  const q = params.get('q') || params.get('search') || '';
  const status = params.get('status') || 'all';
  const university = params.get('university') || params.get('universityId') || 'all';
  const page = Math.max(1, Number.parseInt(params.get('page') || '1', 10) || 1);
  const canCreate = ['TENANT_ADMIN', 'STAFF', 'REGISTERED_AGENT', 'SUPER_ADMIN'].includes(user?.role);
  const [expandedReqs, setExpandedReqs] = useState(new Set());

  const toggleReq = (id) => {
    setExpandedReqs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // What is typed follows into the address after a short pause; Back and Clear filters flow the other way.
  const [typed, setTyped] = useState(q);
  useEffect(() => { setTyped(q); }, [q]);
  useEffect(() => {
    if (typed.trim() === q) return undefined;
    const timer = setTimeout(() => {
      const key = params.has('search') && !params.has('q') ? 'search' : 'q';
      update({ [key]: typed.trim() || null, page: null });
    }, 300);
    return () => clearTimeout(timer);
  }, [typed, q, update, params]);

  const fetchList = useCallback((signal) => applicationAPI.list({
    page,
    limit: PAGE_SIZE,
    search: q || undefined,
    status: status !== 'all' ? status : undefined,
    universityId: university !== 'all' ? university : undefined,
  }, { signal })
    .then((response) => ({ rows: response.data.data || [], pagination: response.data.pagination })), [page, q, status, university]);
  const { data, error, loading, updating, reload } = useScopedQuery(`applications:${user?.tenantId}:${user?.id}:${q}:${status}:${university}:${page}`, fetchList, { cache: true });
  useRestoreOnReturn(!!data);

  // Manual scroll restoration fallback across page reloads / navigation
  useEffect(() => {
    const scrollKey = `applications:scroll:${user?.id || 'anon'}`;
    const handleScroll = () => {
      const top = window.scrollY || document.getElementById('main-content')?.scrollTop || 0;
      sessionStorage.setItem(scrollKey, String(top));
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    const main = document.getElementById('main-content');
    main?.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      main?.removeEventListener('scroll', handleScroll);
    };
  }, [user?.id]);

  useEffect(() => {
    if (!data) return;
    const scrollKey = `applications:scroll:${user?.id || 'anon'}`;
    const saved = sessionStorage.getItem(scrollKey);
    if (saved && !window.history.state?.restore) {
      const top = Number(saved);
      if (top > 0) {
        requestAnimationFrame(() => {
          window.scrollTo(0, top);
          const main = document.getElementById('main-content');
          if (main) main.scrollTop = top;
        });
      }
    }
  }, [data, user?.id]);

  const [liveUpdate, setLiveUpdate] = useState(false);
  useEffect(() => {
    let timer;
    const refresh = () => { setLiveUpdate(true); reload(); clearTimeout(timer); timer = setTimeout(() => setLiveUpdate(false), 2500); };
    window.addEventListener('mashroute:statusChanged', refresh);
    window.addEventListener('mashroute:applicationCreated', refresh);
    return () => { clearTimeout(timer); window.removeEventListener('mashroute:statusChanged', refresh); window.removeEventListener('mashroute:applicationCreated', refresh); };
  }, [reload]);

  const rows = data?.rows || [];
  const pagination = data?.pagination;
  const filtered = Boolean(q) || status !== 'all' || (university !== 'all' && Boolean(university));
  const clear = () => { setTyped(''); update({ q: null, search: null, status: null, university: null, universityId: null, page: null }); };
  const open = (application) => openRecord(`/applications/${application.id}`, { focusKey: `app:${application.id}`, from: 'Applications' });
  const link = (application, children, className) => <RecordLink to={`/applications/${application.id}`} data-focus-key={`app:${application.id}`} onOpen={() => open(application)} className={className}>{children}</RecordLink>;
  const from = pagination ? (pagination.page - 1) * PAGE_SIZE + 1 : 0;
  const summary = useMemo(() => pagination ? (pagination.total === 0 ? '0 applications' : `${from}–${from + rows.length - 1} of ${pagination.total}`) : '—', [pagination, from, rows.length]);

  return <div className="space-y-5">
    <PageHeader title="Applications" description="Track every application from admin review through university, payment, EMGS and arrival."
      actions={canCreate && <Button asChild><Link to="/applications/new"><Plus className="h-4 w-4" aria-hidden="true" />New Application</Link></Button>} />

    <div className="flex flex-wrap items-center gap-2" role="search">
      <div className="relative min-w-48 max-w-lg flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input aria-label="Search applications" placeholder="Search by student, passport, or reference…" value={typed} onChange={(event) => setTyped(event.target.value)} className="h-10 pl-9" />
      </div>
      <Select value={status} onValueChange={(value) => update({ status: value === 'all' ? null : value, page: null })}>
        <SelectTrigger aria-label="Application status" className="h-10 w-48"><SelectValue placeholder="All statuses" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All statuses</SelectItem>
          {['DRAFT', ...APPLICATION_STATUSES].map((value) => <SelectItem key={value} value={value}>{value === 'DRAFT' ? 'Draft' : formatStatusLabel(value)}</SelectItem>)}
        </SelectContent>
      </Select>
      <Button variant="outline" size="sm" onClick={() => reload()} disabled={loading || updating} className="h-10"><RefreshCw className={cn('h-3.5 w-3.5', (loading || updating) && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" />Refresh</Button>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <strong className="font-semibold">{filtered ? 'Matching applications' : 'Application records'}</strong>
        <span className="tabular-nums text-muted-foreground" data-testid="application-count">{summary}</span>
        {filtered && <Button variant="ghost" size="sm" onClick={clear} className="h-8"><X size={13} aria-hidden="true" />Clear filters</Button>}
      </p>
      <span role="status" className="text-xs text-muted-foreground">{liveUpdate ? 'List updated' : updating ? <span className="inline-flex items-center gap-1.5"><Spinner />Updating…</span> : rows.length > 0 ? 'Open a record to continue its journey' : ''}</span>
    </div>

    {error && !data ? <ErrorState title="Applications could not be loaded" message="Please try again." retryLabel="Try again" onRetry={reload} retrying={loading} />
      : !data ? <div role="status" aria-label="Loading applications" className="space-y-2">{[0, 1, 2, 3, 4].map((row) => <Skeleton key={row} className="h-14 w-full rounded-xl" />)}</div>
        : rows.length === 0 ? (filtered
          ? <EmptyState icon={SearchX} title="No matches" description="No application matches this search and stage. Check the spelling, try a passport or reference number, or clear the filters." action={<Button variant="outline" size="sm" onClick={clear}>Clear filters</Button>} />
          : <EmptyState icon={FolderOpen} title="No applications yet" description="Create a draft for a student to begin. It will appear here as it moves through each stage." action={canCreate ? <Button asChild size="sm"><Link to="/applications/new">New Application</Link></Button> : null} />)
          : <>
            {error && <ErrorState compact title="Could not refresh the list" message="Showing the last results." retryLabel="Try again" onRetry={reload} retrying={loading} />}
            {/* The table needs about 900 px beside the sidebar, so it starts at xl; below that the cards carry the list. It scrolls inside its card rather than clipping. */}
            <div className="hidden overflow-x-auto rounded-xl border border-border bg-card shadow-card xl:block" data-testid="applications-table">
              <table className="w-full text-sm">
                <caption className="sr-only">Applications</caption>
                <thead><tr className="border-b border-border bg-muted/30 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {['Reference', 'Student', 'University', 'Programme and intake', 'Stage', 'Next action', 'Handled by', 'Created'].map((heading) => <th key={heading} scope="col" className="whitespace-nowrap px-4 py-3">{heading}</th>)}
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {rows.map((application) => <tr key={application.id} className="transition-colors hover:bg-muted/30">
                    <td className="whitespace-nowrap px-4 py-3">{link(application, application.referenceNo, 'font-mono text-xs font-semibold tabular-nums text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-indigo-300')}</td>
                    <td className="px-4 py-3"><p className="break-words font-medium">{application.student?.fullName || '—'}</p><p className="text-xs text-muted-foreground">{application.student?.nationality}</p></td>
                    <td className="px-4 py-3"><p>{application.university?.name || (typeof application.university === 'string' ? application.university : '—')}</p><p className="text-xs text-muted-foreground">{application.university?.country}</p></td>
                    <td className="px-4 py-3">
                      <p className="break-words">{application.program || '—'}</p>
                      <p className="text-xs text-muted-foreground">{[application.intake || application.intakeYear, application.campus || application.intakeRecord?.campusName || application.campusCode].filter(Boolean).join(' · ')}</p>
                      <RequirementsCell application={application} expanded={expandedReqs} onToggle={toggleReq} />
                    </td>
                    <td className="px-4 py-3"><div className="flex flex-col items-start gap-1"><StatusBadge status={application.status} label={applicationStageLabel(application)} /><Priority value={application.priority} /></div></td>
                    <td className="px-4 py-3"><NextActionCell application={application} /></td>
                    <td className="px-4 py-3">{application.agent ? `${application.agent.firstName} ${application.agent.lastName}` : <span className="text-muted-foreground">—</span>}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-muted-foreground">{formatDate(application.createdAt)}</td>
                  </tr>)}
                </tbody>
              </table>
            </div>
            <ul className="space-y-3 xl:hidden" data-testid="applications-cards">
              {rows.map((application) => <li key={application.id}>
                <div className="block rounded-xl border border-border bg-card p-4 shadow-card outline-none transition-colors hover:border-primary/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {link(application, application.referenceNo, 'font-mono text-[11px] font-semibold tabular-nums text-primary dark:text-indigo-300 underline-offset-4 hover:underline')}
                    <StatusBadge status={application.status} label={applicationStageLabel(application)} />
                  </div>
                  <div className="mt-2 block break-words text-base font-semibold">
                    {application.student?.fullName || 'Student application'}
                  </div>
                  <span className="block break-words text-sm text-muted-foreground">{application.university?.name || (typeof application.university === 'string' ? application.university : 'University not selected')}</span>
                  <span className="block break-words text-sm text-muted-foreground">{detailLine(application)}</span>
                  <RequirementsCell application={application} expanded={expandedReqs} onToggle={toggleReq} />
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                    <span className="text-muted-foreground">Next action:</span>
                    <NextActionCell application={application} />
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                    <span className="tabular-nums">{formatDate(application.createdAt)}</span>
                    <Priority value={application.priority} />
                  </div>
                </div>
              </li>)}
            </ul>
            {pagination?.totalPages > 1 && <nav aria-label="Application pages" className="flex items-center justify-between gap-3">
              <Button variant="outline" size="sm" onClick={() => update({ page: page - 1 <= 1 ? null : page - 1 })} disabled={!pagination.hasPrevPage || loading} aria-label="Previous page"><ChevronLeft size={16} aria-hidden="true" /><span className="max-sm:sr-only">Previous</span></Button>
              <span className="text-xs tabular-nums text-muted-foreground">Page {pagination.page} of {pagination.totalPages} · {pagination.total} total</span>
              <Button variant="outline" size="sm" onClick={() => update({ page: page + 1 })} disabled={!pagination.hasNextPage || loading} aria-label="Next page"><span className="max-sm:sr-only">Next</span><ChevronRight size={16} aria-hidden="true" /></Button>
            </nav>}
          </>}
  </div>;
}
