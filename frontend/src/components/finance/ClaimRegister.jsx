import { useMemo } from 'react';
import { useQueryParams } from '../../hooks/useQueryParams';
import { ChevronDown, FileCheck2, FileText } from 'lucide-react';
import { Button, buttonVariants } from '../ui/button';
import RecordLink from '../common/RecordLink';
import { LoadingState } from '../ui/loading';
import Expandable from '../ui/Expandable';
import EmptyState from '../common/EmptyState';
import ErrorState from '../common/ErrorState';
import StatusBadge from '../common/StatusBadge';
import { cn } from '../../lib/utils';
import { useOpenRecord, useRestoreOnReturn } from '../../hooks/useReturnToList';
import CommissionPanel, { summarizeCommission } from './CommissionPanel';
import { eligibleSince } from './commission';
import { daysBetween, decimalAmount, kualaLumpurToday, money, plural, shortDate, sumAmounts } from '../../lib/financeFormat';

// The register of commissions and claims: what can be claimed now (unpaid claimable balances),
// alongside the advance and final settlement claims with links to supporting records.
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

  // University claims matching currency
  const claims = useMemo(() => (workspace?.claims || []).filter((c) => c.currency === currency), [workspace, currency]);

  const toggle = (id) => { const next = new Set(expanded); if (next.has(id)) next.delete(id); else next.add(id); update({ x: [...next].join(',') || null }); };

  const university = (item) => item.universityName || workspace?.universities?.find((row) => row.id === item.universityId)?.name || 'University';
  const reference = (item) => item.applicationReference || workspace?.applications?.find((row) => row.id === item.applicationId)?.referenceNo || 'Application';

  return <section role="region" aria-label="Commissions ready to claim" data-testid="ready-queue" className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card">
    <header className="p-5 pb-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-base font-semibold">Ready to claim</h2>
        <p className="text-lg font-semibold tabular-nums" data-testid="ready-total">{workspace ? money(total, currency) : '—'}</p>
      </div>
      <p className="mt-1 text-xs leading-5 text-muted-foreground"><span data-testid="ready-count">{workspace ? `${plural(rows.length, 'commission')} ready` : 'Queue not loaded'}</span> · Earned, eligible commission waiting for a university claim. Shows unpaid claimable balances in {currency}.</p>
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
            const summary = summarizeCommission(item, contract);
            const days = item.since ? Math.max(0, daysBetween(item.since, today)) : null;
            const sr = <span className="sr-only"> for {reference(item)}</span>;
            const allowed = canAction('CREATE_CLAIM') && item.canCreateClaim !== false;
            return <li key={item.componentId} data-testid="ready-claim-row" data-component-id={item.componentId} className="border-b border-border last:border-b-0">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 px-4 py-4 sm:px-5">
                <p className="min-w-0 break-words text-sm font-semibold leading-5">{item.studentName || reference(item)}</p>
                <div className="text-right">
                  <p className="financial-value text-sm font-semibold tabular-nums" data-testid="row-amount">{money(item.amount, item.currency)}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Unpaid claimable balance</p>
                </div>
                <div className="col-span-2 min-w-0 space-y-1 text-xs text-muted-foreground sm:col-span-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <RecordLink to={`/applications/${item.applicationId}`} data-focus-key={`row:${item.componentId}`} className={cn(buttonVariants({ variant: 'link' }), 'h-auto p-0 text-xs font-medium')}
                      onOpen={() => openRecord(`/applications/${item.applicationId}`, { focusKey: `row:${item.componentId}`, from: 'Ready to claim' })}>{reference(item)}</RecordLink>
                    <span aria-hidden="true" className="max-sm:hidden">·</span>
                    <span className="min-w-0 max-sm:basis-full sm:contents"><span className="break-words">{item.componentLabel || 'University commission'}</span></span>
                    {summary.partial && <span className="inline-flex items-center rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">Partial</span>}
                  </p>
                  <p className="break-words">{university(item)}</p>
                  {/* Detailed lifecycle trace for claims & advances */}
                  {(summary.advanceCash > 0n || summary.received > 0n) && (
                    <p className="font-medium text-foreground/80 mt-1">
                      {summary.advanceCash > 0n && <span>Advance claim: {money(decimalAmount(summary.advanceCash), item.currency)} (received)</span>}
                      {summary.advanceCash > 0n && summary.received > 0n && <span> · </span>}
                      {summary.received > 0n && <span>Final claim: {money(decimalAmount(summary.received), item.currency)} (received)</span>}
                    </p>
                  )}
                  {summary.totalExpenses > 0n && (
                    <p className="text-[11px] text-muted-foreground">
                      Total earned {money(decimalAmount(summary.earned), item.currency)} − Expenses {money(decimalAmount(summary.totalExpenses), item.currency)} = Claimable {money(decimalAmount(summary.claimable), item.currency)}
                    </p>
                  )}
                  <div className="pt-0.5">
                    <RecordLink to={`/applications/${item.applicationId}?tab=documents`} data-focus-key={`docs:${item.componentId}`} className="text-primary hover:underline text-[11px] font-medium"
                      onOpen={() => openRecord(`/applications/${item.applicationId}?tab=documents`, { focusKey: `docs:${item.componentId}`, from: 'Ready to claim' })}>
                      View supporting records & documents →
                    </RecordLink>
                  </div>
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

    {/* University claims register: shows posted claims (advance, final, settled) with links to records */}
    {claims.length > 0 && (
      <div className="border-t border-border bg-muted/20 p-4 sm:p-5" data-testid="claims-register-submitted">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <FileCheck2 size={16} className="text-primary" aria-hidden="true" />
            University claims & settlements ({claims.length})
          </h3>
          <span className="text-xs text-muted-foreground">Linked to supporting records</span>
        </div>
        <ul className="space-y-2">
          {claims.map((claim) => (
            <li key={claim.id} className="rounded-lg border border-border bg-card p-3 text-xs flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-foreground">{claim.reference}</p>
                  <StatusBadge status={claim.status} />
                </div>
                <p className="text-muted-foreground mt-0.5">
                  {claim.universityName || 'University'} · Due {claim.dueDate ? shortDate(claim.dueDate) : 'Pending'}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="financial-value font-semibold tabular-nums text-sm">{money(claim.totalAmount || claim.amount || '0', currency)}</span>
                <Button asChild size="sm" variant="outline" className="h-7 text-xs">
                  <RecordLink to={`/finance?tab=invoices&claimId=${claim.id}`}>
                    <FileText size={12} className="mr-1" /> Supporting records
                  </RecordLink>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    )}
  </section>;
}
