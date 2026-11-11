import { Skeleton } from '../../components/ui/loading';
import { Button } from '../../components/ui/button';
import { cn } from '../../lib/utils';
import { TODAY } from '../data/ledger.js';
import { AttentionPanel } from '../ui/Attention';
import CashPanel from '../ui/CashPanel';
import CommissionRow from '../ui/CommissionRow';
import { CurrencySelect, ErrorBanner, PeriodControl, StatusLine } from '../ui/ContextBar';
import Hero from '../ui/Hero';
import { Amount } from '../ui/Money';
import { financeDate, money, plural, sumAmounts } from '../ui/format';
import { FinanceHeader, SectionTabs } from './Chrome';
import { QueueState } from './QueueParts';

// CONCEPT A — Profit first.
// Reading order: how much did we earn → what can I claim → what needs me. The navy summary answers the first question
// before any scrolling; the ready queue and the attention list sit directly beneath it.

function Balances({ view }) {
  const { bucket, currency, range, claims, readyTotal } = view;
  const draft = sumAmounts(claims.filter((claim) => claim.status === 'DRAFT'), (claim) => claim.billed);
  const today = range.to === TODAY;
  const items = [
    { key: 'cash', kind: 'Period total', label: 'Cash in', value: view.cash.in, support: 'Money received, all sources' },
    { key: 'unbilled', kind: `Balance · ${financeDate(range.to)}`, label: 'Earned, awaiting claim', value: bucket?.earnedUnbilled,
      support: !today ? 'Earned but not yet on a posted claim' : view.workspace.data ? `${money(readyTotal, currency)} ready · ${money(draft, currency)} in draft claims` : 'Ready and draft amounts load with the queue' },
    { key: 'receivable', kind: `Balance · ${financeDate(range.to)}`, label: 'Owed by universities', value: bucket?.commissionReceivable, support: bucket ? `${money(bucket.overdueCommissionReceivable, currency)} overdue` : '' },
  ];
  return <section aria-label="Balances" data-testid="balances" className="grid min-w-0 overflow-hidden rounded-xl border border-border bg-card max-sm:divide-y max-sm:divide-border sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:border-0 sm:bg-transparent">
    {items.map((item) => <article key={item.key} className="min-w-0 px-4 py-3.5 sm:rounded-xl sm:border sm:border-border sm:bg-card">
      <div className="flex items-start justify-between gap-3 sm:block">
        <div className="min-w-0"><p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{item.kind}</p><p className="mt-1 text-sm font-medium">{item.label}</p></div>
        {bucket ? <p className="financial-value shrink-0 text-right text-base font-semibold tabular-nums sm:mt-1 sm:text-left sm:text-lg"><Amount value={item.value} currency={currency} /></p> : <Skeleton className="h-6 w-28 sm:mt-2" />}
      </div>
      <p className="mt-1 break-words text-xs leading-4 text-muted-foreground">{item.support}</p>
    </article>)}
  </section>;
}

function ReadyCard({ view, actions }) {
  const { ready, readyTotal, currency, lookup, params, update } = view;
  const showAll = params.get('all') === '1';
  const rows = showAll ? ready : ready.slice(0, 5);
  return <section aria-label="Commissions ready to claim" data-testid="ready-queue" className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card">
    <header className="p-5 pb-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-base font-semibold">Ready to claim</h2>
        <p className="text-lg font-semibold tabular-nums" data-testid="ready-total">{view.workspace.data ? <Amount value={readyTotal} currency={currency} /> : '—'}</p>
      </div>
      <p className="mt-1 text-xs leading-5 text-muted-foreground"><span data-testid="ready-count">{view.workspace.data ? `${plural(ready.length, 'commission')} ready` : 'Queue not loaded'}</span> · Earned, eligible commission waiting for a university claim. Current work in {currency}, not limited by the reporting period.</p>
    </header>
    <div className="border-t border-border">
      <QueueState view={view}>
        <ul>{rows.map((item) => <CommissionRow key={item.componentId} item={item} variant="a" contract={lookup.component(item.componentId)?.expectedAmount}
          open={actions.expanded.has(item.componentId)} onToggle={() => actions.toggleExpanded(item.componentId)}
          onCreateClaim={() => actions.createClaim({ universityId: item.universityId, componentIds: [item.componentId] })}
          onOpenApplication={(focusKey) => actions.openApplication(item.applicationId, focusKey)} />)}</ul>
        {ready.length > 5 && <div className="border-t border-border p-3 text-center"><Button variant="ghost" size="sm" onClick={() => update({ all: showAll ? null : '1' })}>{showAll ? 'Show fewer commissions' : `Show all ${ready.length} ready commissions`}</Button></div>}
      </QueueState>
    </div>
  </section>;
}

export default function ConceptA({ view, actions }) {
  return <div className="space-y-5" data-concept="a">
    <FinanceHeader view={view} actions={actions} tagline="Profit first: how the period is going, then the work it creates." />
    <SectionTabs onOther={actions.other} />
    <ErrorBanner view={view} />
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2" data-testid="context-bar">
      <PeriodControl view={view} iconCustom />
      <div className="flex flex-wrap items-center gap-x-4"><CurrencySelect value={view.currency} onChange={(currency) => view.update({ currency: currency === 'MYR' ? null : currency })} /><StatusLine view={view} /></div>
    </div>
    <Hero view={view} onRecords={actions.showRecords} />
    <Balances view={view} />
    <div className={cn('grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] xl:items-start')}>
      <ReadyCard view={view} actions={actions} />
      <AttentionPanel view={view} onAction={actions.act} onOpenApplication={actions.openApplication} />
    </div>
    <CashPanel cash={view.cash} currency={view.currency} range={view.range} updating={view.report.updating} />
  </div>;
}
