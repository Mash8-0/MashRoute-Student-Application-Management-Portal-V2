import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { Skeleton } from '../ui/loading';
import { cn, formatStatusLabel } from '../../lib/utils';

// Where every application is, in the order the work moves. Each stage is a link to the applications in it; stages with nothing
// in them stay visible (and quiet) so the shape of the flow never changes between days.
const FLOW = [
  'DRAFT',
  'SUBMITTED',
  'ACCEPTED',
  'AWAITING_VERIFICATION',
  'SENT_TO_UNIVERSITY',
  'AWAITING_OFFER_LETTER',
  'OFFER_LETTER_ISSUED',
  'EMGS_PROCESSING',
  'COMPLETED',
  'REJECTED',
];

export default function Pipeline({ byStatus, loading }) {
  const counts = new Map((byStatus || []).map((row) => [row.status, row._count?.status ?? 0]));
  const known = FLOW.reduce((sum, stage) => sum + (counts.get(stage) || 0), 0);
  const other = [...counts].filter(([stage]) => !FLOW.includes(stage));
  const otherCount = other.reduce((sum, [, count]) => sum + count, 0);
  const tiles = [
    ...FLOW.map((stage) => [stage, counts.get(stage) || 0, formatStatusLabel(stage)]),
    ...(otherCount ? [['', otherCount, 'Other stages']] : []),
  ];
  const totalApplications = known + otherCount;
  const isEleven = tiles.length > 10;

  return (
    <section
      aria-labelledby="pipeline-heading"
      data-testid="pipeline"
      className="overflow-hidden rounded-2xl border border-border bg-card shadow-card transition-all"
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1.5 border-b border-border/60 px-5 py-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 id="pipeline-heading" className="text-base font-semibold tracking-tight text-foreground">
              Admissions pipeline
            </h2>
            {!loading && totalApplications > 0 && (
              <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary dark:bg-primary/20 dark:text-indigo-300">
                {totalApplications} in flow
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            <span className="tabular-nums font-semibold text-foreground">
              {loading ? '—' : totalApplications.toLocaleString()}
            </span>{' '}
            applications across stages in this tenant
          </p>
        </div>
        <div className="shrink-0">
          {loading ? (
            <span className="text-xs text-muted-foreground">Loading…</span>
          ) : (
            <Link
              to="/applications"
              className="link-target inline-flex items-center gap-1 text-xs font-semibold text-primary transition-colors hover:underline dark:text-indigo-300"
            >
              All applications <ChevronRight size={14} aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>

      {/* Pipeline Stages Grid with Connected Route Band */}
      <div className="p-4 sm:p-5">
        <ul
          className={cn(
            'grid grid-cols-2 gap-2 sm:grid-cols-5 relative z-10',
            isEleven ? 'xl:grid-cols-11' : 'xl:grid-cols-10'
          )}
        >
          {tiles.map(([stage, count, label], index) => {
            const isFirst = index === 0;
            const isLast = index === tiles.length - 1;
            const hasItems = count > 0;

            return (
              <li key={label} className="relative flex min-w-0 flex-col">
                {/* Route Band: decoration line and dot strictly above the content */}
                <div
                  data-testid="pipeline-route-band"
                  className="pointer-events-none relative mb-2.5 flex h-5 shrink-0 items-center justify-center"
                  aria-hidden="true"
                >
                  {/* Connecting track line */}
                  <div
                    className={cn(
                      'absolute top-1/2 h-0.5 -translate-y-1/2 transition-colors',
                      isFirst ? 'left-1/2 right-0' : isLast ? 'left-0 right-1/2' : 'left-0 right-0',
                      hasItems
                        ? '[background:var(--brand-gradient)] opacity-90'
                        : 'bg-border dark:bg-border/60'
                    )}
                  />

                  {/* Stage Node Marker */}
                  <div
                    className={cn(
                      'relative h-3.5 w-3.5 rounded-full border-2 border-card shadow-sm transition-transform',
                      hasItems
                        ? '[background:var(--brand-gradient)] ring-2 ring-primary/30 scale-110'
                        : 'bg-muted-foreground/30'
                    )}
                  />
                </div>

                {/* Stage Tile Content */}
                {loading ? (
                  <Skeleton className="h-[76px] rounded-xl" />
                ) : (
                  <>
                    {stage ? (
                      <Link
                        to={`/applications?status=${stage}`}
                        aria-label={`${label}: ${count} ${count === 1 ? 'application' : 'applications'}`}
                        className={cn(
                          'group relative flex flex-1 flex-col justify-between rounded-xl border p-2.5 outline-none transition-all focus-visible:ring-2 focus-visible:ring-ring',
                          hasItems
                            ? 'border-primary/40 bg-primary/[0.03] shadow-sm hover:border-primary hover:bg-primary/[0.07] dark:bg-primary/[0.08] dark:border-primary/50'
                            : 'border-border/70 bg-card hover:border-border hover:bg-muted/40'
                        )}
                      >
                        <span
                          title={label}
                          className={cn(
                            'block text-[11px] font-medium leading-tight text-center line-clamp-2 transition-colors',
                            hasItems ? 'text-foreground font-semibold' : 'text-muted-foreground'
                          )}
                        >
                          {label}
                        </span>

                        <div className="mt-2 flex items-center justify-center gap-1.5">
                          <span
                            className={cn(
                              'text-xl font-bold tracking-tight tabular-nums transition-colors',
                              hasItems
                                ? 'text-primary dark:text-indigo-400'
                                : 'text-muted-foreground/50 font-medium'
                            )}
                          >
                            {count.toLocaleString()}
                          </span>
                          {hasItems && (
                            <span className="h-1.5 w-1.5 rounded-full [background:var(--brand-gradient)]" />
                          )}
                        </div>
                      </Link>
                    ) : (
                      <div className="relative flex flex-1 flex-col justify-between rounded-xl border border-border/60 bg-muted/20 p-2.5">
                        <span className="block text-[11px] font-medium leading-tight text-muted-foreground text-center line-clamp-2">
                          {label}
                        </span>
                        <div className="mt-2 flex items-center justify-center">
                          <span className="text-xl font-medium tabular-nums text-muted-foreground/50">
                            {count.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Helper Footer */}
      <div className="border-t border-border/40 px-5 py-2.5 bg-muted/10">
        <p className="text-[11px] text-muted-foreground text-center">
          Select any stage to filter applications in that status. Use <kbd className="rounded border border-border bg-muted px-1 py-0.5 font-mono text-[10px]">Tab</kbd> to navigate, <kbd className="rounded border border-border bg-muted px-1 py-0.5 font-mono text-[10px]">Enter</kbd> to open.
        </p>
      </div>
    </section>
  );
}
