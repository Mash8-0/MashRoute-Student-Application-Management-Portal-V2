import { useCallback, useRef } from 'react';
import { useQueryParams } from '../../hooks/useQueryParams';
import { ChevronLeft, ChevronRight, Wallet } from 'lucide-react';
import api from '../../api/axios';
import { useAuthStore } from '../../store/authStore';
import { useScopedQuery } from '../../hooks/useScopedQuery';
import { Button } from '../ui/button';
import { Skeleton, Spinner } from '../ui/loading';
import StatusBadge from '../common/StatusBadge';
import EmptyState from '../common/EmptyState';
import ErrorState from '../common/ErrorState';
import { formatStatusLabel } from '../../lib/utils';
import { financeDate, money, plural } from '../../lib/financeFormat';

// A person's own earnings: what is still to be paid, what has been paid, and each entitlement with its milestone and status.
// The payload carries no student or application references on purpose (personal earnings never expose case data), so each row
// is identified by its milestone and date. The company statement is a different view with a different job.
const PAGE_SIZE = 20;
const COLUMNS = 'md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)]';

const Cell = ({ label, align, children }) => <div role="cell" className={`min-w-0 ${align === 'end' ? 'md:text-right' : ''}`}>
  <span aria-hidden="true" className="block text-xs text-muted-foreground md:hidden">{label}</span>{children}
</div>;

export default function MyEarnings() {
  const user = useAuthStore((state) => state.user);
  const [params, update] = useQueryParams();
  const page = Math.max(1, Number.parseInt(params.get('page') || '1', 10) || 1);
  const fetchPage = useCallback((signal) => api.get('/finance/mine', { params: { page }, signal }).then((response) => response.data.data), [page]);
  const { data, error, loading, updating, reload } = useScopedQuery(`finance-mine:${user?.tenantId}:${user?.id}:${page}`, fetchPage, { cache: true });

  // Totals cover every page, so they stay on screen while another page loads rather than disappearing and reappearing.
  const totals = useRef(null);
  if (data) totals.current = { currencies: data.currencies || [], total: data.total || 0 };
  const known = totals.current;
  const total = known?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const goTo = (target) => update({ page: target <= 1 ? null : target });

  if (error && !known) return <ErrorState title="Your earnings could not be loaded" message={error.response?.data?.message || 'Check your connection and try again.'} onRetry={reload} retrying={loading} />;
  if (!known) return <div role="status" aria-label="Loading your earnings" className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-2"><Skeleton className="h-32 w-full rounded-xl" /><Skeleton className="h-32 w-full rounded-xl" /></div>
    <Skeleton className="h-56 w-full rounded-xl" />
  </div>;
  if (total === 0 && known.currencies.length === 0) return <EmptyState icon={Wallet} title="No earnings recorded yet"
    description="Entitlements appear here when an application you worked on reaches a payment milestone." />;

  const rows = data?.rows || [];
  return <div className="space-y-5" data-testid="my-earnings">
    {error && <ErrorState compact title="Could not refresh your earnings" message="The figures below are from your last successful load." onRetry={reload} retrying={loading} />}
    <section aria-label="Earnings totals" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {known.currencies.map((bucket) => <div key={bucket.currency} data-testid={`my-earnings-${bucket.currency}`} className="rounded-xl border border-border bg-card p-5 shadow-card">
        <h2 className="text-sm font-semibold">{bucket.currency}</h2>
        <dl className="mt-3 grid grid-cols-2 gap-4">
          <div><dt className="text-xs text-muted-foreground">Not yet paid</dt><dd className="financial-value mt-1 text-2xl font-semibold tracking-tight">{money(bucket.pending, bucket.currency)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Paid to you</dt><dd className="financial-value mt-1 text-2xl font-semibold tracking-tight">{money(bucket.paid, bucket.currency)}</dd></div>
        </dl>
      </div>)}
    </section>
    <section aria-label="Your entitlements" className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold">Entitlements <span className="font-normal text-muted-foreground">· {plural(total, 'entitlement')}</span></h2>
        {(updating || (loading && rows.length === 0)) && <span role="status" className="inline-flex items-center gap-2 text-xs text-muted-foreground"><Spinner />Updating…</span>}
      </div>
      <div role="table" aria-label="Your entitlements" aria-busy={loading || undefined}>
        <div role="row" className={`hidden gap-4 border-b border-border bg-muted/30 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground md:grid ${COLUMNS}`}>
          {['Milestone', 'Status', 'Amount', 'Paid', 'Not yet paid', 'Paid on / reference'].map((heading, index) => <div key={heading} role="columnheader" className={index >= 2 && index <= 4 ? 'text-right' : undefined}>{heading}</div>)}
        </div>
        <div role="rowgroup" className="divide-y divide-border">
          {rows.length === 0 && loading && Array.from({ length: 4 }, (_, index) => <div key={index} aria-hidden="true" className="px-4 py-4"><Skeleton className="h-5 w-48 max-w-full" /></div>)}
          {rows.length === 0 && !loading && data && total > 0 && <EmptyState title="Nothing on this page" description={`You have ${plural(total, 'entitlement')} across ${plural(pages, 'page')}.`}
            action={<Button variant="outline" size="sm" onClick={() => goTo(1)}>Go to the first page</Button>} />}
          {rows.map((row) => <div key={row.id} role="row" className={`grid grid-cols-2 gap-x-4 gap-y-2 px-4 py-3 text-sm md:items-center md:gap-4 ${COLUMNS}`}>
            <div role="cell" className="col-span-2 min-w-0 md:col-span-1">
              <p className="font-medium">{row.eligibilityMilestone ? formatStatusLabel(row.eligibilityMilestone) : 'Milestone pending'}</p>
              <p className="text-xs text-muted-foreground">Created {financeDate(row.createdAt)}</p>
            </div>
            <Cell label="Status"><StatusBadge status={row.status} /></Cell>
            <Cell label="Amount" align="end"><span className="financial-value block">{money(row.amount, row.currency)}</span>{Number(row.bonusAmount) > 0 && <span className="financial-value block text-xs text-muted-foreground">includes {money(row.bonusAmount, row.currency)} bonus</span>}</Cell>
            <Cell label="Paid" align="end"><span className="financial-value block">{money(row.amountPaid, row.currency)}</span></Cell>
            <Cell label="Not yet paid" align="end"><span className="financial-value block">{money(row.outstanding, row.currency)}</span></Cell>
            <Cell label="Paid on / reference">{row.paidAt || row.paymentReference ? <><span className="block">{row.paidAt ? financeDate(row.paidAt) : 'Paid'}</span>{row.paymentReference && <span className="block break-all text-xs text-muted-foreground">{row.paymentReference}</span>}</> : <span className="text-muted-foreground">—</span>}</Cell>
          </div>)}
        </div>
      </div>
      {pages > 1 && <nav aria-label="Earnings pages" className="flex items-center justify-between gap-3 border-t border-border px-4 py-3">
        <p className="text-xs text-muted-foreground">Page {page} of {pages} · {plural(total, 'entitlement')}</p>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => goTo(page - 1)} aria-label="Previous page"><ChevronLeft size={16} aria-hidden="true" /><span className="max-sm:sr-only">Previous</span></Button>
          <Button variant="outline" size="sm" disabled={page >= pages || loading} onClick={() => goTo(page + 1)} aria-label="Next page"><span className="max-sm:sr-only">Next</span><ChevronRight size={16} aria-hidden="true" /></Button>
        </div>
      </nav>}
    </section>
  </div>;
}
