import { useMemo } from 'react';
import { useQueryParams } from '../../hooks/useQueryParams';
import { ChevronDown } from 'lucide-react';
import { Button, buttonVariants } from '../ui/button';
import RecordLink from '../common/RecordLink';
import { LoadingState } from '../ui/loading';
import Expandable from '../ui/Expandable';
import EmptyState from '../common/EmptyState';
import ErrorState from '../common/ErrorState';
import { cn } from '../../lib/utils';
import { useOpenRecord, useRestoreOnReturn } from '../../hooks/useReturnToList';
import CommissionPanel from './CommissionPanel';
import { eligibleSince, summarize } from './commission';
import { daysBetween, kualaLumpurToday, money, plural, shortDate, sumAmounts } from '../../lib/financeFormat';

// The register of commissions that can be claimed now. One row per commission: who and which application, the type and
// university, the claimable balance (right-aligned, tabular) and the next action. Detail opens in place; the open rows, the
// scroll position and the focus all survive a round trip to the application.
export default function ClaimRegister({ workspace, state, currency, canAction, onAction, pending }) {
  const [params, update] = useQueryParams();
  const openRecord = useOpenRecord();
  const showAll = params.get('all') === '1';
  const expanded = useMemo(() => new Set((params.get('x') || '').split(',').filter(Boolean)), [params]);
  const today = kualaLumpurToday();

  const rows = useMemo(() => (workspace?.readyToClaim || []).filter((row) => row.currency === currency)
    .map((row) => ({ ...row, since: eligibleSince(row) }))
    .sort((a, b) => String(a.since || '').localeCompare(String(b.since || '')) || a.componentId.localeCompare(b.componentId)), [workspace, currency]);
  const total = sumAmounts(rows, (row) => row.amount);
  const visible = showAll ? rows : rows.slice(0, 5);
  useRestoreOnReturn(!!workspace);

  const toggle = (id) => { const next = new Set(expanded); if (next.has(id)) next.delete(id); else next.add(id); update({ x: [...next].join(',') || null }); };

  const university = (item) => item.universityName || workspace?.universities?.find((row) => row.id === item.universityId)?.name || 'University';
  const reference = (item) => item.applicationReference || workspace?.applications?.find((row) => row.id === item.applicationId)?.referenceNo || 'Application';

  return <section role="region" aria-label="Commissions ready to claim" data-testid="ready-queue" className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card">
    <header className="p-5 pb-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-base font-semibold">Ready to claim</h2>
        <p className="text-lg font-semibold tabular-nums" data-testid="ready-total">{workspace ? money(total, currency) : '—'}</p>
      </div>
      <p className="mt-1 text-xs leading-5 text-muted-foreground"><span data-testid="ready-count">{workspace ? `${plural(rows.length, 'commission')} ready` : 'Queue not loaded'}</span> · Earned, eligible commission waiting for a university claim. Current work in {currency}, not limited by the reporting period.</p>
    </header>
    <div className="border-t border-border">
      {!workspace && state?.loading ? <div className="p-5"><LoadingState label="Loading commissions…" rows={3} /></div>
        : !workspace ? <div className="p-5"><ErrorState title="The queue could not be loaded" message={state?.error?.response?.data?.message || state?.error?.message} onRetry={state?.reload} /></div>
        : !rows.length ? <EmptyState title={`No commissions are ready to claim in ${currency}.`} description="Once commission is earned and its eligibility is approved, its next action will appear here." />
        : <>
          <ul>{visible.map((item) => {
            const open = expanded.has(item.componentId);
            const label = `${reference(item)} · ${item.componentLabel || 'University commission'}`;
            const contract = workspace?.components?.find((row) => row.id === item.componentId)?.expectedAmount;
            const summary = summarize(item, contract);
            const days = item.since ? Math.max(0, daysBetween(item.since, today)) : null;
            const sr = <span className="sr-only"> for {reference(item)}</span>;
            const allowed = canAction('CREATE_CLAIM') && item.canCreateClaim !== false;
            return <li key={item.componentId} data-testid="ready-claim-row" data-component-id={item.componentId} className="border-b border-border last:border-b-0">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 px-4 py-4 sm:px-5">
                <p className="min-w-0 break-words text-sm font-semibold leading-5">{item.studentName || reference(item)}</p>
                <p className="financial-value text-right text-sm font-semibold tabular-nums" data-testid="row-amount">{money(item.amount, item.currency)}</p>
                <div className="col-span-2 min-w-0 space-y-1 text-xs text-muted-foreground sm:col-span-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <RecordLink to={`/applications/${item.applicationId}`} data-focus-key={`row:${item.componentId}`} className={cn(buttonVariants({ variant: 'link' }), 'h-auto p-0 text-xs font-medium')}
                      onOpen={() => openRecord(`/applications/${item.applicationId}`, { focusKey: `row:${item.componentId}`, from: 'Ready to claim' })}>{reference(item)}</RecordLink>
                    <span aria-hidden="true" className="max-sm:hidden">·</span>
                    <span className="min-w-0 max-sm:basis-full sm:contents"><span className="break-words">{item.componentLabel || 'University commission'}</span></span>
                    {summary.partial && <span className="inline-flex items-center rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">Partial</span>}
                  </p>
                  <p className="break-words">{university(item)}</p>
                  {days != null && <p data-testid="eligible-since">Eligible since {shortDate(item.since)} · {plural(days, 'day')}</p>}
                </div>
                <div className="col-span-2 flex flex-wrap items-center gap-1.5 sm:col-span-1 sm:col-start-2 sm:row-start-2 sm:justify-end sm:self-start">
                  {allowed ? <Button size="sm" variant="outline" disabled={pending} onClick={() => onAction('CREATE_CLAIM', { universityId: item.universityId, currency: item.currency, componentIds: [item.componentId] })}>Create university claim{sr}</Button>
                    : <span className="max-w-[16rem] text-xs text-muted-foreground">An authorized recorder can create this claim.</span>}
                  <Button size="sm" variant="ghost" aria-expanded={open} aria-controls={`commission-history-${item.componentId}`} onClick={() => toggle(item.componentId)} className="text-primary dark:text-indigo-300" aria-label={`${open ? 'Hide' : 'Show'} history for ${label}`}>
                    History<ChevronDown size={14} aria-hidden="true" className={cn('transition-transform duration-200 motion-reduce:transition-none', open && 'rotate-180')} />
                  </Button>
                </div>
              </div>
              <Expandable open={open} id={`commission-history-${item.componentId}`} label={`Commission history for ${label}`}>
                <CommissionPanel item={item} contract={contract} label={label} focusKey={`panel:${item.componentId}`}
                  onOpenApplication={() => openRecord(`/applications/${item.applicationId}`, { focusKey: `panel:${item.componentId}`, from: 'Ready to claim' })} />
              </Expandable>
            </li>;
          })}</ul>
          {rows.length > 5 && <div className="border-t border-border p-3 text-center"><Button variant="ghost" size="sm" onClick={() => update({ all: showAll ? null : '1' })}>{showAll ? 'Show fewer commissions' : `Show all ${rows.length} ready commissions`}</Button></div>}
        </>}
    </div>
  </section>;
}
