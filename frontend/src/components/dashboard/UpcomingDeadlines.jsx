import { Link } from 'react-router-dom';
import { Clock, AlertTriangle } from 'lucide-react';
import { Skeleton } from '../ui/loading';
import { cn, formatDate } from '../../lib/utils';

const PRIORITY_COLORS = {
  URGENT: 'text-destructive dark:text-red-400',
  HIGH: 'text-amber-700 dark:text-amber-300',
  MEDIUM: 'text-primary',
  LOW: 'text-muted-foreground',
};

function Row({ task }) {
  const isOverdue = task.dueAt && new Date(task.dueAt) < new Date();
  return (
    <li data-testid="deadline-row" className="border-b border-border last:border-b-0">
      <Link
        to={task.applicationId ? `/applications/${task.applicationId}` : `/students/${task.studentId}`}
        className="flex flex-wrap items-start gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{task.title}</span>
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
            {task.applicationId ? `Application · ${task.applicationRef || ''}` : `Student · ${task.studentRef || ''}`}
          </span>
        </span>
        <span className="shrink-0 flex items-center gap-2">
          <span className={cn('text-xs font-medium', PRIORITY_COLORS[task.priority], isOverdue && 'text-destructive dark:text-red-400')}>
            {isOverdue ? 'Overdue' : task.dueAt ? formatDate(task.dueAt) : 'No date'}
          </span>
          {isOverdue && <AlertTriangle size={14} className="text-destructive dark:text-red-400" aria-hidden="true" />}
        </span>
      </Link>
    </li>
  );
}

export default function UpcomingDeadlines({ state }) {
  const { data, error, loading, updating, reload } = state;
  const tasks = data?.items || [];

  return (
    <section aria-labelledby="deadlines-heading" data-testid="upcoming-deadlines" className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 border-b border-border px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 id="deadlines-heading" className="text-base font-semibold">Upcoming deadlines</h2>
            <span data-testid="deadlines-count" aria-label={data?.total == null ? 'Not loaded' : `${data.total} task${data.total === 1 ? '' : 's'}`} className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold tabular-nums">{data?.total ?? '—'}</span>
          </div>
          <p className="mt-0.5 text-xs leading-5 text-muted-foreground">Overdue work and deadlines in the next seven days, ordered by due date.</p>
        </div>
        {updating && <span role="status" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Clock size={12} aria-hidden="true" />Updating…</span>}
      </header>
      {error && !data ? (
        <div className="p-4">
          <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            Could not load deadlines. <button onClick={reload} disabled={loading} className="ml-2 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Retry</button>
          </div>
        </div>
      ) : !data ? (
        <div role="status" aria-label="Loading deadlines" className="space-y-px p-4">
          {[0, 1, 2].map((row) => (
            <div key={row} className="px-4 py-3"><Skeleton className="h-4 w-56 max-w-full" /><Skeleton className="mt-2 h-3 w-72 max-w-full" /></div>
          ))}
        </div>
      ) : (
        <>
          {error && <div className="border-b border-border p-3"><div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">Could not refresh deadlines. Showing the last successful list. <button onClick={reload} disabled={loading} className="ml-2 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Retry</button></div></div>}
          {tasks.length === 0
            ? <div className="flex items-center justify-center p-8 text-sm text-muted-foreground">No upcoming deadlines</div>
            : <ul className="divide-y divide-border">{tasks.map((task) => <Row key={task.id} task={task} />)}</ul>}
          {data.total > data.shown && <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground">Showing {data.shown} of {data.total} tasks. <Link to="/tasks?view=deadlines" className="underline">View all</Link></p>}
        </>
      )}
    </section>
  );
}
