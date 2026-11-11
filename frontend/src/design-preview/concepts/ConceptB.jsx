import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Skeleton } from '../../components/ui/loading';
import { cn } from '../../lib/utils';
import { CATEGORIES, attentionRecords } from '../ui/Attention';
import CashPanel from '../ui/CashPanel';
import CommissionRow from '../ui/CommissionRow';
import { CurrencySelect, ErrorBanner, PeriodControl, StatusLine } from '../ui/ContextBar';
import Expandable from '../ui/Expandable';
import { Figure, Change } from '../ui/Hero';
import { HeroAmount, Amount } from '../ui/Money';
import StatusPill from '../ui/StatusPill';
import { useMediaQuery } from '../ui/hooks';
import { minorUnits, money, plural, shortDate, sumAmounts } from '../ui/format';
import { FinanceHeader, SectionTabs } from './Chrome';
import { QueueState } from './QueueParts';

// CONCEPT B — Claims first.
// The page opens on the work: ready commissions grouped by university (the one grouping the live payload supports in full),
// each group carrying the signals an admin needs before contacting that university. Profit and period totals stay in a compact
// summary beside the queue (above it on small screens).

function buildGroups(view, query) {
  const needle = query.trim().toLowerCase();
  const match = (row) => !needle || [row.studentName, row.studentLatinName, row.applicationReference, row.componentLabel, row.universityName].some((value) => value?.toLowerCase().includes(needle));
  const byUniversity = new Map();
  for (const row of view.ready.filter(match)) {
    if (!byUniversity.has(row.universityId)) byUniversity.set(row.universityId, { id: row.universityId, name: row.universityName, rows: [] });
    byUniversity.get(row.universityId).rows.push(row);
  }
  const signalsFor = (id) => {
    const out = [];
    for (const claim of view.claims.filter((item) => item.universityId === id)) {
      if (claim.status === 'DRAFT') out.push({ key: claim.id, tone: 'neutral', label: 'Draft claim', detail: claim.reference, amount: claim.billed, onClick: (a) => a.act('Submit draft claim') });
      else if (minorUnits(claim.outstanding) > 0n) {
        if (claim.daysOverdue > 0) out.push({ key: claim.id, tone: 'danger', label: `Overdue ${plural(claim.daysOverdue, 'day')}`, detail: claim.reference, amount: claim.outstanding, onClick: (a) => a.showFollowUp({ kind: 'overdue', highlight: claim.id }) });
        else if (claim.partlyReceived) out.push({ key: claim.id, tone: 'warning', label: 'Partly received', detail: `${claim.reference} · due ${shortDate(claim.dueDate)}`, amount: claim.outstanding, onClick: (a) => a.act('Open claim') });
        else out.push({ key: claim.id, tone: 'info', label: 'Awaiting university', detail: `${claim.reference} · due ${shortDate(claim.dueDate)}`, amount: claim.outstanding, onClick: (a) => a.act('Open claim') });
      }
    }
    for (const receipt of view.attention.receipts.filter((item) => item.universityId === id)) out.push({ key: receipt.receiptId, tone: 'warning', label: 'Unallocated receipt', detail: receipt.reference, amount: receipt.unallocatedAmount, onClick: (a) => a.showFollowUp({ kind: 'receipts', highlight: receipt.receiptId }) });
    return out;
  };
  if (!needle) for (const claim of view.claims) if (!byUniversity.has(claim.universityId) && signalsFor(claim.universityId).length) byUniversity.set(claim.universityId, { id: claim.universityId, name: view.lookup.university(claim.universityId)?.name ?? 'University', rows: [] });
  return [...byUniversity.values()].map((group) => ({ ...group, subtotal: sumAmounts(group.rows, (row) => row.amount), signals: signalsFor(group.id) }))
    .sort((a, b) => (minorUnits(b.subtotal) > minorUnits(a.subtotal) ? 1 : minorUnits(b.subtotal) < minorUnits(a.subtotal) ? -1 : a.name.localeCompare(b.name)));
}

function Group({ group, view, actions, open, onToggle }) {
  const { currency, lookup } = view;
  const headingId = `group-${group.id}`;
  return <section aria-labelledby={headingId} data-testid="university-group" data-university-id={group.id} className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card">
    <header className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-3 border-b border-border bg-muted/30 p-4 sm:p-5">
        <button type="button" aria-expanded={open} aria-controls={`${headingId}-rows`} onClick={onToggle} className="-m-1 flex min-w-0 items-start gap-2 rounded-lg p-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <ChevronDown size={16} aria-hidden="true" className={cn('mt-0.5 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none', !open && '-rotate-90')} />
          <span className="min-w-0"><h3 id={headingId} className="break-words text-sm font-semibold leading-5">{group.name}</h3>
            <span className="mt-0.5 block text-xs text-muted-foreground">{group.rows.length ? `${plural(group.rows.length, 'commission')} ready` : 'Nothing ready to claim'}</span></span>
        </button>
        <p className="text-right text-sm font-semibold tabular-nums" data-testid="group-subtotal">{group.rows.length ? <Amount value={group.subtotal} currency={currency} /> : <span className="font-normal text-muted-foreground">—</span>}</p>
      {group.signals.length > 0 && <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-1 sm:row-start-2">
        {group.signals.map((signal) => <button key={signal.key} type="button" onClick={() => signal.onClick(actions)} data-testid="group-signal"
          className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-border bg-card px-2 py-1 text-left text-xs transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <StatusPill tone={signal.tone}>{signal.label}</StatusPill>
          <span className="inline-flex flex-wrap items-baseline gap-x-2"><span className="min-w-0 break-words text-muted-foreground">{signal.detail}</span><Amount value={signal.amount} currency={currency} className="font-medium" /></span>
        </button>)}
      </div>}
      {group.rows.length > 0 && <div className="col-span-2 flex justify-end sm:col-span-1 sm:col-start-2 sm:row-start-2 sm:self-start">
        <Button size="sm" variant="outline" onClick={() => actions.createClaim({ universityId: group.id, componentIds: group.rows.map((row) => row.componentId) })}>
          Create claim for {group.rows.length}<span className="sr-only"> commissions at {group.name}</span>
        </Button>
      </div>}
    </header>
    <Expandable open={open} id={`${headingId}-rows`} label={`Commissions for ${group.name}`}>
      {group.rows.length ? <ul>{group.rows.map((item) => <CommissionRow key={item.componentId} item={item} variant="b" contract={lookup.component(item.componentId)?.expectedAmount}
        open={actions.expanded.has(item.componentId)} onToggle={() => actions.toggleExpanded(item.componentId)}
        onCreateClaim={() => actions.createClaim({ universityId: item.universityId, componentIds: [item.componentId] })}
        onOpenApplication={(focusKey) => actions.openApplication(item.applicationId, focusKey)} />)}</ul>
        : <p className="px-5 py-4 text-xs text-muted-foreground">No commission is eligible for a claim here yet. The signals above are the open claim work.</p>}
    </Expandable>
  </section>;
}

function Queue({ view, actions }) {
  const [query, setQuery] = useState('');
  const phone = useMediaQuery('(max-width: 639px)');
  const groups = useMemo(() => buildGroups(view, query), [view, query]);
  const param = view.params.get('g');
  const open = useMemo(() => (param != null ? new Set(param.split(',').filter(Boolean)) : new Set(phone ? groups.slice(0, 1).map((group) => group.id) : groups.map((group) => group.id))), [param, phone, groups]);
  const { ready, readyTotal, currency, update } = view;
  const toggle = (id) => { const next = new Set(open); if (next.has(id)) next.delete(id); else next.add(id); update({ g: [...next].join(',') || '-' }); };
  return <section aria-label="Claim queue" data-testid="ready-queue" className="min-w-0 space-y-4 xl:col-start-1 xl:row-span-4 xl:row-start-1">
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">Ready to claim</h2><StatusLine view={view} /></div>
      <p className="text-xs leading-5 text-muted-foreground"><span data-testid="ready-count">{view.workspace.data ? plural(ready.length, 'commission') : 'Queue not loaded'}</span> · <span data-testid="ready-total">{view.workspace.data ? money(readyTotal, currency) : '—'}</span> · grouped by university. Current work in {currency}, not limited by the reporting period.</p>
      <label className="relative block w-full sm:max-w-sm">
        <span className="sr-only">Search the queue</span>
        <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search student or application"
          className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-9 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        {query && <button type="button" aria-label="Clear search" onClick={() => setQuery('')} className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><X size={14} aria-hidden="true" /></button>}
      </label>
    </div>
    <QueueState view={view}>
      {groups.length ? <div className="space-y-4">{groups.map((group) => <Group key={group.id} group={group} view={view} actions={actions} open={open.has(group.id)} onToggle={() => toggle(group.id)} />)}</div>
        : <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground" data-testid="queue-no-match">No commissions match “{query}”. <button type="button" className="font-medium text-primary underline-offset-4 hover:underline dark:text-indigo-300" onClick={() => setQuery('')}>Clear the search</button></div>}
    </QueueState>
  </section>;
}

function Summary({ view, actions, wide }) {
  const [open, setOpen] = useState(false);
  const { bucket, currency, range, change, comparison } = view;
  const loading = !bucket;
  const expanded = wide || open;
  return <section aria-label="Period summary" data-testid="hero" className="fp-hero min-w-0 xl:col-start-2 xl:row-start-1">
    {wide ? <div className="px-5 pt-6"><h2 className="text-xs font-semibold uppercase tracking-[0.14em]">Net operating profit</h2><p className="fp-muted mt-1 text-xs" data-testid="hero-period">{range.title} · {range.note} · {currency}</p></div>
      : <button type="button" aria-expanded={open} aria-controls="summary-body" onClick={() => setOpen(!open)} className="block w-full px-4 pb-4 pt-5 text-left focus-visible:outline-none">
        <span className="flex items-center justify-between gap-3"><span className="text-xs font-semibold uppercase tracking-wider">Net operating profit</span>
          <span className="fp-muted inline-flex items-center gap-1 text-xs">{open ? 'Hide' : 'Period & detail'}<ChevronDown size={15} aria-hidden="true" className={cn('transition-transform duration-200 motion-reduce:transition-none', open && 'rotate-180')} /></span></span>
        <span className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1"><span className="text-[1.75rem] font-semibold leading-tight tracking-[-0.03em]" data-testid="hero-profit">{loading ? <Skeleton className="h-8 w-40 bg-white/15" /> : <HeroAmount value={bucket.netOperatingProfit} currency={currency} codeClassName="fp-muted" />}</span>
          {!loading && <Change value={change.profit} comparison={comparison} />}</span>
        <span className="fp-muted mt-1 block text-xs" data-testid="hero-period">{range.title} · {range.note}</span>
      </button>}
    <Expandable open={expanded} id="summary-body" label="Period summary details">
      <div className="space-y-4 px-4 pb-5 pt-2 sm:px-5">
        <PeriodControl view={view} tone="onNavy" fill size="sm" className="grid grid-cols-4" />
        {wide && <div>
          <div className="text-[2rem] font-semibold leading-[1.1] tracking-[-0.03em]" data-testid="hero-profit">{loading ? <Skeleton className="h-9 w-48 bg-white/15" /> : <HeroAmount value={bucket.netOperatingProfit} currency={currency} codeClassName="fp-muted" />}</div>
          <div className="mt-2 min-h-5">{!loading && <Change value={change.profit} comparison={comparison} />}</div>
        </div>}
        <div className="-mx-1.5 divide-y divide-white/10 rounded-xl bg-white/[0.04] p-1 ring-1 ring-white/10">
          <Figure compact label="Earned revenue" metric="companyRevenue" sub="Commission earned" value={bucket?.companyRevenue} currency={currency} change={change.revenue} comparison={comparison} loading={loading} onRecords={actions.showRecords} />
          <Figure compact label="Recognized expenses" metric="totalRecognizedExpenses" goodWhenUp={false} sub="" value={bucket?.totalRecognizedExpenses} currency={currency} change={change.expenses} comparison={comparison} loading={loading} onRecords={actions.showRecords} />
        </div>
        <div className="space-y-1.5 px-1 text-xs"><div className="flex justify-between gap-3"><span className="fp-muted">Owed by universities</span><span className="financial-value tabular-nums">{bucket ? money(bucket.commissionReceivable, currency) : '—'}</span></div>
          <div className="flex justify-between gap-3"><span className="fp-muted">Earned, awaiting claim</span><span className="financial-value tabular-nums">{bucket ? money(bucket.earnedUnbilled, currency) : '—'}</span></div></div>
      </div>
    </Expandable>
  </section>;
}

function FollowUps({ view, actions }) {
  const records = attentionRecords(view);
  return <section aria-label="Follow-ups" data-testid="attention-panel" className="min-w-0 rounded-2xl border border-border bg-card xl:col-start-2 xl:row-start-2">
    <header className="flex items-center justify-between gap-3 px-5 pb-2 pt-4"><h3 className="text-base font-semibold">Follow-ups</h3><span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold tabular-nums" data-testid="attention-count" aria-label={view.workspace.data ? `${view.attentionCount} items` : 'Not loaded'}>{view.workspace.data ? view.attentionCount : '—'}</span></header>
    <ul className="px-2 pb-2">{CATEGORIES.map(({ key, title, icon: Icon, tone }) => <li key={key}>
      <button type="button" onClick={() => actions.showFollowUp({ kind: key })} className="flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', view.workspace.data && records[key].length ? tone : 'bg-muted text-muted-foreground')}><Icon size={17} aria-hidden="true" /></span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{title}</span><span className="mt-0.5 block text-xs text-muted-foreground">{!view.workspace.data ? 'Not loaded' : records[key].length ? <Amount value={sumAmounts(records[key], (row) => row.amount)} currency={view.currency} /> : `None in ${view.currency}`}</span></span>
        <span className="text-lg font-semibold tabular-nums">{view.workspace.data ? records[key].length : '—'}</span><ChevronRight size={14} aria-hidden="true" className="shrink-0 text-muted-foreground" />
      </button></li>)}</ul>
  </section>;
}

export default function ConceptB({ view, actions }) {
  const wide = useMediaQuery('(min-width: 1280px)');
  return <div className="space-y-5" data-concept="b">
    <FinanceHeader view={view} actions={actions} tagline="Claims first: what you can claim today, by university.">
      <CurrencySelect value={view.currency} onChange={(currency) => view.update({ currency: currency === 'MYR' ? null : currency })} />
    </FinanceHeader>
    <SectionTabs onOther={actions.other} />
    <ErrorBanner view={view} />
    <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_23rem] xl:grid-rows-[auto_auto_auto_1fr] xl:items-start">
      <Summary view={view} actions={actions} wide={wide} />
      <Queue view={view} actions={actions} />
      <FollowUps view={view} actions={actions} />
      <CashPanel cash={view.cash} currency={view.currency} range={view.range} updating={view.report.updating} className="xl:col-start-2 xl:row-start-3" />
    </div>
  </div>;
}
