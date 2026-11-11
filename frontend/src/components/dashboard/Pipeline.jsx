import { Link } from 'react-router-dom';
import { Skeleton } from '../ui/loading';
import { cn, formatStatusLabel } from '../../lib/utils';

// Where every application is, in the order the work moves. Each stage is a link to the applications in it; stages with nothing
// in them stay visible (and quiet) so the shape of the flow never changes between days.
const FLOW = ['DRAFT', 'SUBMITTED', 'ACCEPTED', 'AWAITING_VERIFICATION', 'SENT_TO_UNIVERSITY', 'AWAITING_OFFER_LETTER', 'OFFER_LETTER_ISSUED', 'EMGS_PROCESSING', 'COMPLETED', 'REJECTED'];

export default function Pipeline({ byStatus, summary, loading }) {
  const counts = new Map((byStatus || []).map((row) => [row.status, row._count?.status ?? 0]));
  const known = FLOW.reduce((sum, stage) => sum + (counts.get(stage) || 0), 0);
  const other = [...counts].filter(([stage]) => !FLOW.includes(stage));
  const otherCount = other.reduce((sum, [, count]) => sum + count, 0);
  const tiles = [...FLOW.map((stage) => [stage, counts.get(stage) || 0, formatStatusLabel(stage)]), ...(otherCount ? [['', otherCount, 'Other stages']] : [])];
  return <section aria-labelledby="pipeline-heading" data-testid="pipeline" className="rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5">
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 id="pipeline-heading" className="text-base font-semibold">Pipeline</h2>
      <p className="text-xs text-muted-foreground">{loading ? 'Loading…' : <><span className="tabular-nums">{(known + otherCount).toLocaleString()}</span> applications{summary?.totalStudents != null && <> · <span className="tabular-nums">{summary.totalStudents.toLocaleString()}</span> students</>} · <Link to="/applications" className="link-target font-medium text-primary hover:underline dark:text-indigo-300">All applications</Link></>}</p>
    </div>
    <ul className="grid grid-cols-3 gap-2 md:grid-cols-5 xl:grid-cols-[repeat(11,minmax(0,1fr))]">
      {tiles.map(([stage, count, label]) => <li key={label}>
        {loading ? <Skeleton className="h-[62px] rounded-lg" /> : (() => {
          const body = <><span className="block text-[11px] font-medium leading-4 text-muted-foreground">{label}</span><span className={cn('mt-0.5 block text-xl font-semibold tabular-nums', count === 0 && 'font-medium text-muted-foreground')}>{count.toLocaleString()}</span></>;
          const style = 'block h-full rounded-lg border border-border px-2.5 py-2 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring';
          return stage ? <Link to={`/applications?status=${stage}`} aria-label={`${label}: ${count} ${count === 1 ? 'application' : 'applications'}`} className={cn(style, 'hover:border-primary/40 hover:bg-primary/5')}>{body}</Link> : <div className={cn(style, 'bg-muted/30')}>{body}</div>;
        })()}
      </li>)}
    </ul>
  </section>;
}
