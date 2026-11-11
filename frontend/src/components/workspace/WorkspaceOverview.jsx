import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronRight, History } from 'lucide-react';
import api from '../../api/axios';
import { useScopedQuery } from '../../hooks/useScopedQuery';
import { LoadingState } from '../ui/loading';
import StatusBadge from '../common/StatusBadge';
import EmptyState from '../common/EmptyState';
import ErrorState from '../common/ErrorState';
import { STEPS } from '../students/profile';
import { cn, formatDate, formatStatusLabel } from '../../lib/utils';
import TasksPanel from './TasksPanel';

// A student's overview: how complete the profile is and exactly what is missing (each gap links to the field that fixes it),
// the applications, and the next action. The activity section is the dated trail of what changed on the profile.
const fixTo = (studentId, issue) => `/students/${studentId}/edit?step=${issue.step}&focus=${encodeURIComponent(issue.field)}`;
const SHOWN_GAPS = 3;

function Completion({ studentId, completion }) {
  const issues = completion.issues || [];
  return <div className="rounded-xl border border-border bg-card p-4 shadow-card" data-testid="profile-completion">
    <p className="text-sm text-muted-foreground">Profile completion</p>
    <p className="mt-1 text-2xl font-semibold tabular-nums">{completion.percent}%</p>
    <div role="progressbar" aria-label="Profile completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={completion.percent} className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
      <div className="h-full rounded-full bg-primary transition-[width] duration-200 motion-reduce:transition-none" style={{ width: `${completion.percent}%` }} />
    </div>
    {completion.isComplete
      ? <p className="mt-3 flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-300"><CheckCircle2 size={15} aria-hidden="true" />Profile complete</p>
      : <div className="mt-3 text-sm">
        <p className="font-medium">{issues.length || completion.missing.length} {(issues.length || completion.missing.length) === 1 ? 'requirement' : 'requirements'} to complete</p>
        <ul className="mt-1.5 space-y-1">
          {issues.slice(0, SHOWN_GAPS).map((issue) => <li key={issue.field}><Link to={fixTo(studentId, issue)} className="group flex items-center justify-between gap-2 rounded-md py-1 text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring dark:text-indigo-300"><span className="min-w-0 break-words">{issue.label}</span><ChevronRight size={14} className="shrink-0" aria-hidden="true" /><span className="sr-only">in {STEPS[issue.step]}</span></Link></li>)}
        </ul>
        {issues.length > SHOWN_GAPS && <Link to={`/students/${studentId}/edit?step=5`} className="mt-1 inline-block text-xs font-medium text-muted-foreground hover:text-foreground hover:underline">See all {issues.length}</Link>}
      </div>}
  </div>;
}

export default function WorkspaceOverview({ studentId, section = 'overview' }) {
  const fetchWorkspace = useCallback((signal) => api.get(`/workspace/students/${studentId}`, { signal }).then((response) => response.data.data), [studentId]);
  const { data, error, loading, reload } = useScopedQuery(`student-workspace:${studentId}`, fetchWorkspace);
  if (error && !data) return <ErrorState title="This workspace could not be loaded" message={error.response?.data?.message || 'Check your connection and try again.'} onRetry={reload} retrying={loading} />;
  if (!data) return <LoadingState label="Loading workspace…" variant="cards" rows={3} />;

  if (section === 'activity') {
    return data.activity.length === 0
      ? <EmptyState icon={History} title="No recorded profile activity" description="Changes to this student's profile appear here with the date they were made." />
      : <ol className="divide-y divide-border rounded-xl border border-border bg-card shadow-card">{data.activity.map((entry) => <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm">
        <span className="font-medium">{formatStatusLabel(entry.action)}</span>
        <time dateTime={entry.createdAt} className="text-xs tabular-nums text-muted-foreground">{new Date(entry.createdAt).toLocaleString()}</time>
      </li>)}</ol>;
  }

  const task = data.tasks[0];
  return <div className="space-y-5">
    <div className="grid gap-3 md:grid-cols-3">
      <Completion studentId={studentId} completion={data.completion} />
      <div className="rounded-xl border border-border bg-card p-4 shadow-card">
        <p className="text-sm text-muted-foreground">Active applications</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums">{data.activeApplicationCount}</p>
        <Link to="?tab=applications" replace className="mt-3 inline-block text-sm text-primary hover:underline dark:text-indigo-300">View applications</Link>
      </div>
      <div className="rounded-xl border border-border bg-card p-4 shadow-card">
        <p className="text-sm text-muted-foreground">Next action</p>
        <p className="mt-1 break-words font-semibold">{task?.title || 'Set the next action below'}</p>
        <p className="mt-0.5 text-sm tabular-nums text-muted-foreground">{task?.dueAt ? `Due ${formatDate(task.dueAt)}` : 'No due date set'}</p>
      </div>
    </div>
    {data.applications.length > 0 && <ul className="space-y-2">{data.applications.map((application) => <li key={application.id}>
      <Link to={`/applications/${application.id}`} className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-border bg-card p-4 shadow-card outline-none transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring')}>
        <span className="min-w-0"><span className="block break-words font-semibold">{application.university?.name || 'University selection needed'}</span><span className="block break-words text-sm text-muted-foreground">{application.program || 'Programme selection needed'}</span></span>
        <StatusBadge status={application.admissionStage} />
      </Link>
    </li>)}</ul>}
    <TasksPanel studentId={studentId} />
  </div>;
}
