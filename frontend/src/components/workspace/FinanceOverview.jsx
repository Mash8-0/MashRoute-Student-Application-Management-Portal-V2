import { Fragment, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Building2, CheckCircle2, ChevronDown, Clock3, FileCheck2, History, Receipt, TrendingUp, Wallet } from 'lucide-react';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { LoadingState } from '../ui/loading';
import FinanceControls from './FinanceControls';
import CashFlowChart from './CashFlowChart';
import { approvalMatchesCurrency, decimalAmount, financeDate, formatAmount, formatMoney, minorUnits, percentageChange, recognizedExpenses, reportingPeriod } from '../../lib/financeDashboard';

const summaries = [
  { key: 'netOperatingProfit', title: 'Net operating profit', variant: 'profit', icon: TrendingUp },
  { key: 'companyRevenue', title: 'Earned revenue', variant: 'revenue', icon: ArrowUpRight },
  { key: 'totalRecognizedExpenses', title: 'Recognized expenses', variant: 'expenses', icon: Receipt },
  { key: 'commissionReceivable', title: 'Outstanding university commissions', variant: 'commissions', icon: Building2 },
];

function SummaryAmount({ value }) {
  const groups = formatAmount(value).split(',');
  return groups.map((group, index) => <Fragment key={index}>{index > 0 && <wbr />}<span className="whitespace-nowrap">{group}{index < groups.length - 1 ? ',' : ''}</span></Fragment>);
}

function SummaryCards({ report, filters, onRecords }) {
  const bucket = report?.currencies?.find(row => row.currency === filters.currency);
  const prior = report?.comparison?.currencies?.find(row => row.currency === filters.currency);
  const values = { ...bucket, totalRecognizedExpenses: recognizedExpenses(bucket) };
  const overdue = bucket?.overdueCommissionReceivable ?? decimalAmount((report?.aging || [])
    .filter(row => row.currency === filters.currency && (row.isOverdue ?? row.bucket !== 'Current'))
    .reduce((sum, row) => sum + minorUnits(row.outstanding), 0n));
  const support = {
    netOperatingProfit: 'Earned revenue minus recognized expenses',
    companyRevenue: 'Revenue earned during the selected period',
    totalRecognizedExpenses: bucket ? `Direct ${formatMoney(bucket.directCosts, filters.currency)} · Operating ${formatMoney(bucket.operatingExpenses, filters.currency)}` : 'Direct costs and operating expenses',
    commissionReceivable: bucket ? `${formatMoney(overdue, filters.currency)} overdue · unpaid claims` : 'Unpaid claimed commission, including overdue amounts',
  };
  return <section aria-label="Finance summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
    {summaries.map(({ key, title, variant, icon: Icon }, index) => {
      const change = bucket && prior && filters.from && key !== 'commissionReceivable'
        ? percentageChange(values[key], key === 'totalRecognizedExpenses' ? recognizedExpenses(prior) : prior[key]) : null;
      return <Card key={key} data-testid={`finance-summary-${key}`} className={`finance-summary-card finance-summary-${variant} finance-dashboard-enter flex min-w-0 flex-col`} style={{ '--finance-row-delay': `${index * 35}ms` }}>
        <article className="flex h-full min-w-0 flex-col">
          <button type="button" disabled={!bucket} onClick={() => onRecords(key)} aria-label={`View records for ${title}`} className="group flex h-full w-full min-w-0 flex-1 flex-col items-start rounded-xl p-5 text-left outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-wait sm:p-6">
            <span className="flex w-full items-start justify-between gap-3">
              <h3 className="finance-summary-label min-h-10 text-sm font-semibold leading-5">{title}</h3>
              <span className="finance-summary-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"><Icon size={18} aria-hidden="true" /></span>
            </span>
            <span className="finance-summary-detail mt-3 text-[11px] font-semibold uppercase tracking-[0.14em]">{filters.currency} <span className="font-normal normal-case tracking-normal">· {key === 'commissionReceivable' ? `as of ${financeDate(filters.to || report?.to || new Date())}` : 'selected period'}</span></span>
            <span className={`finance-summary-value financial-value mt-1 block w-full font-semibold tabular-nums ${bucket && formatAmount(values[key]).length > 15 ? 'finance-summary-value-long' : ''}`} data-testid="summary-amount">{bucket ? <SummaryAmount value={values[key]} /> : '—'}</span>
            <span className="finance-summary-detail mt-3 block text-xs leading-5">{support[key]}</span>
            <span className="finance-summary-action mt-auto flex w-full flex-wrap items-center justify-between gap-2 pt-4 text-xs font-medium">
              <span>{change ? `${change} vs previous period` : 'View records'}</span><ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" />
            </span>
          </button>
        </article>
      </Card>;
    })}
  </section>;
}

function AttentionRecord({ children, title, detail, amount }) {
  return <article className="space-y-3 rounded-xl border border-border bg-card p-4">
    <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h4 className="break-words font-semibold">{title}</h4><p className="mt-1 text-sm text-muted-foreground">{detail}</p></div>{amount && <strong className="financial-value break-words text-sm tabular-nums">{amount}</strong>}</div>
    <div className="flex flex-wrap gap-2">{children}</div>
  </article>;
}

function NeedsAttention({ workspace, currency, userId, canAction, onAction, onEdit }) {
  const [active, setActive] = useState(null);
  const trigger = useRef(null);
  const launchingAction = useRef(false);
  const attention = workspace?.needsAttention || {};
  const claims = (attention.overdueClaims || []).filter(row => row.currency === currency);
  const approvals = (attention.pendingApprovals || workspace?.controls?.approvals || []).filter(row => approvalMatchesCurrency(row, currency));
  const payments = (attention.unmatchedPayments || []).filter(row => row.currency === currency);
  const categories = [
    { key: 'claims', title: 'Overdue claims', description: 'Follow up with the university', count: claims.length, icon: Clock3, tone: 'text-destructive bg-destructive/10' },
    { key: 'approvals', title: 'Pending approvals', description: 'Financial actions awaiting review', count: approvals.length, icon: FileCheck2, tone: 'text-warning bg-warning/10' },
    { key: 'payments', title: 'Unmatched payments', description: 'University receipts awaiting allocation', count: payments.length, icon: ArrowDownLeft, tone: 'text-primary bg-primary/10' },
  ];
  const launch = (kind, preset) => { launchingAction.current = true; setActive(null); onAction(kind, preset, trigger.current); };
  return <>
    <Card className="min-w-0" role="region" aria-label="Needs attention">
      <CardHeader><div className="flex items-center justify-between gap-2"><CardTitle>Needs attention</CardTitle><span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold tabular-nums">{claims.length + approvals.length + payments.length}</span></div><CardDescription className="text-xs">Current work · {currency}</CardDescription></CardHeader>
      <CardContent className="space-y-2">
        {categories.map(({ key, title, description, count, icon: Icon, tone }) => <button key={key} type="button" aria-label={title} onClick={event => { trigger.current = event.currentTarget; launchingAction.current = false; setActive(key); }} className="flex w-full items-center gap-3 rounded-xl border border-transparent p-3 text-left transition-colors hover:border-border hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${count ? tone : 'bg-muted text-muted-foreground'}`}><Icon size={17} aria-hidden="true" /></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{title}</span><span className="mt-0.5 block text-xs leading-4 text-muted-foreground">{description}</span></span>
          <span className="text-lg font-semibold tabular-nums">{count}</span><ArrowRight size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>)}
        {!claims.length && !approvals.length && !payments.length && <p className="flex items-center gap-2 px-3 pt-3 text-xs text-muted-foreground"><CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />No items need attention in {currency}.</p>}
        <p className="px-3 pt-3 text-[11px] leading-5 text-muted-foreground">Updated {financeDate(workspace?.asOf || new Date())}. These are current balances, independent of the reporting period.</p>
      </CardContent>
    </Card>
    <Dialog open={!!active} onOpenChange={open => !open && setActive(null)}>
      <DialogContent className="max-h-[85vh] overflow-y-auto data-[state=closed]:animate-none sm:max-w-2xl" overlayClassName="data-[state=closed]:animate-none" onKeyDownCapture={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setActive(null); } }} onCloseAutoFocus={event => { event.preventDefault(); if (!launchingAction.current) trigger.current?.focus(); }}>
        <DialogHeader><DialogTitle>{categories.find(category => category.key === active)?.title || 'Needs attention'}</DialogTitle><DialogDescription>Current {currency} records · {financeDate(workspace?.asOf || new Date())}. Actions follow your finance permissions.</DialogDescription></DialogHeader>
        {active === 'claims' && (claims.length ? claims.map(claim => <AttentionRecord key={claim.id} title={claim.reference} detail={`${claim.universityName || workspace?.universities?.find(row => row.id === claim.universityId)?.name || 'University'} · Due ${financeDate(claim.dueDate)} · Overdue`} amount={formatMoney(claim.outstanding, currency)}>
          {canAction('CLAIM_STATUS') && claim.canReview !== false && <Button size="sm" onClick={() => launch('CLAIM_STATUS', { claimId: claim.id })}>Review claim</Button>}
          {(claim.applicationIds || []).map(id => <Button key={id} asChild variant="outline" size="sm"><Link to={`/applications/${id}`}>{workspace?.applications?.find(row => row.id === id)?.referenceNo || 'Open application'}</Link></Button>)}
          {!canAction('CLAIM_STATUS') && <p className="text-xs text-muted-foreground">Read-only access. An authorized reviewer can update this claim.</p>}
        </AttentionRecord>) : <p className="py-6 text-sm text-muted-foreground">No overdue claims in {currency}.</p>)}
        {active === 'approvals' && <FinanceControls controls={{ ...workspace?.controls, approvals }} userId={userId} onAction={launch} onEdit={request => { launchingAction.current = true; setActive(null); onEdit(request, trigger.current); }} />}
        {active === 'payments' && (payments.length ? payments.map(receipt => <AttentionRecord key={receipt.receiptId} title={receipt.reference || 'University receipt'} detail={`${receipt.universityName || 'University receipt'} · ${financeDate(receipt.effectiveAt || receipt.receivedAt || receipt.createdAt)} · ${receipt.reconciledAt ? 'Bank reconciled' : 'Bank reconciliation pending'}`} amount={formatMoney(receipt.unallocatedAmount, currency)}>
          <p className="w-full text-xs text-muted-foreground">Remaining amount to match to an approved claim. Bank reconciliation is a separate check.</p>
          {canAction('ALLOCATE_RECEIPT') && receipt.canAllocate !== false && <Button size="sm" onClick={() => launch('ALLOCATE_RECEIPT', { receiptId: receipt.receiptId })}>Allocate receipt</Button>}
          {!receipt.reconciledAt && canAction('RECONCILE_RECEIPT') && receipt.canReconcile !== false && <Button size="sm" variant="outline" onClick={() => launch('RECONCILE_RECEIPT', { receiptId: receipt.receiptId })}>Reconcile receipt</Button>}
          {!canAction('ALLOCATE_RECEIPT') && <p className="text-xs text-muted-foreground">Read-only access. An authorized recorder can allocate this receipt.</p>}
        </AttentionRecord>) : <p className="py-6 text-sm text-muted-foreground">No unmatched university payments in {currency}.</p>)}
      </DialogContent>
    </Dialog>
  </>;
}

function CommissionHistory({ item, label }) {
  const events = [...(item.timeline || [])].sort((a, b) => new Date(a.effectiveAt || a.date) - new Date(b.effectiveAt || b.date));
  return <section aria-label={`Commission history for ${label}`} className="finance-row-reveal border-t border-border bg-muted/30 p-5">
    <div className="mb-4 flex items-center gap-2 text-sm font-semibold"><History size={16} aria-hidden="true" />Advances, earnings, claims and settlements</div>
    <p className="mb-4 text-xs text-muted-foreground">Full history in date order. Each event has its own accounting effect; event amounts are not added as revenue.</p>
    {events.length ? <ol className="space-y-4 border-l border-border pl-5">{events.map((event, index) => <li key={event.eventId || event.id || `${event.kind}-${index}`} className="relative text-sm">
      <span className="absolute -left-[25px] top-1.5 h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
      <div className="flex flex-wrap items-start justify-between gap-2"><div><time dateTime={event.effectiveAt || event.date} className="text-xs text-muted-foreground">{financeDate(event.effectiveAt || event.date)}</time><p className="mt-0.5 font-medium">{event.title || event.kind?.replaceAll('_', ' ')}</p></div>{event.amount != null && <span className="financial-value font-semibold tabular-nums">{formatMoney(event.amount, event.currency || item.currency)}</span>}</div>
      <p className="mt-1 break-words text-xs text-muted-foreground">{event.reference}{event.reason ? ` · ${event.reason}` : ''}{event.posted === false || event.kind === 'CLAIM_DRAFT' ? ' · Not a financial posting' : ''}</p>
      {event.isBreakdown && <p className="mt-1 text-xs text-muted-foreground">Included in the earning above; no additional revenue or cash.</p>}
      {event.advanceAmount != null && <p className="mt-1 text-xs text-muted-foreground">Advance balance {formatMoney(event.advanceAmount, event.currency || item.currency)} · Cash received {formatMoney(event.cashMovement, event.currency || item.currency)}</p>}
      {event.kind === 'CLAIM_DRAFT' && event.currentStatus && <p className="mt-1 text-xs text-muted-foreground">Current claim status: {event.currentStatus.replaceAll('_', ' ').toLowerCase()}</p>}
    </li>)}</ol> : <p className="text-sm text-muted-foreground">No recorded history is available for this component.</p>}
  </section>;
}

function ReadyToClaim({ workspace, currency, canAction, onAction, pending }) {
  const [expanded, setExpanded] = useState(new Set());
  const [showAll, setShowAll] = useState(false);
  const rows = (workspace?.readyToClaim || []).filter(item => item.currency === currency);
  const total = decimalAmount(rows.reduce((sum, item) => sum + minorUnits(item.amount), 0n));
  return <Card role="region" aria-label="Commissions ready to claim" className="finance-ready-panel overflow-hidden">
    <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="space-y-1.5"><CardTitle>Ready to claim</CardTitle><CardDescription className="max-w-2xl text-xs leading-5">Earned and eligible commission awaiting a claim. Current work in {currency}, independent of the selected reporting period.</CardDescription></div>
      <div className="shrink-0"><p className="text-xs text-muted-foreground">{rows.length} ready · eligible now</p><p className="financial-value mt-1 break-words text-lg font-semibold tabular-nums">{formatMoney(total, currency)}</p></div>
    </CardHeader>
    {rows.length ? <>
      <div className="hidden grid-cols-[1.2fr_1fr_1fr_1fr_1.1fr] gap-4 border-y border-border bg-muted/40 px-6 py-3 text-xs font-medium text-muted-foreground lg:grid" aria-hidden="true"><span>University</span><span>Application</span><span>Commission type</span><span>Eligible amount</span><span>Next action</span></div>
      <ul>{(showAll ? rows : rows.slice(0, 5)).map(item => {
        const university = item.universityName || workspace?.universities?.find(row => row.id === item.universityId)?.name || 'University';
        const application = item.applicationReference || workspace?.applications?.find(row => row.id === item.applicationId)?.referenceNo || 'Open application';
        const component = item.componentLabel || workspace?.components?.find(row => row.id === item.componentId)?.label || 'University commission';
        const label = `${application} · ${component}`;
        const open = expanded.has(item.componentId);
        return <li key={item.componentId} data-testid="ready-claim-row" className="border-b border-border last:border-b-0">
          <div className="grid gap-4 p-5 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.2fr_1fr_1fr_1fr_1.1fr] lg:items-start">
            <div className="min-w-0"><p className="mb-1 text-xs text-muted-foreground lg:hidden">University</p><h4 className="break-words text-sm font-semibold">{university}</h4></div>
            <div className="min-w-0"><p className="mb-1 text-xs text-muted-foreground lg:hidden">Application</p><Link className="break-words text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" to={`/applications/${item.applicationId}`}>{application}</Link></div>
            <div className="min-w-0"><p className="mb-1 text-xs text-muted-foreground lg:hidden">Commission type</p><p className="break-words text-sm">{component}</p><p className="mt-1 flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400"><CheckCircle2 size={12} aria-hidden="true" />Eligible to claim</p></div>
            <div className="min-w-0"><p className="mb-1 text-xs text-muted-foreground lg:hidden">Eligible amount</p><p className="financial-value break-words text-sm font-semibold tabular-nums">{formatMoney(item.amount, item.currency)}</p></div>
            <div className="flex min-w-0 flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-1">
              {canAction('CREATE_CLAIM') && item.canCreateClaim !== false ? <Button size="sm" className="h-auto whitespace-normal py-2 text-left" disabled={pending} onClick={() => onAction('CREATE_CLAIM', { universityId: item.universityId, currency: item.currency, componentIds: [item.componentId] })}>Create university claim</Button> : <span className="text-xs text-muted-foreground">An authorized recorder can create this claim.</span>}
              <Button variant="ghost" size="sm" className="h-auto gap-1 px-1 py-2 text-primary" aria-label={`${open ? 'Hide' : 'Show'} history for ${label}`} aria-expanded={open} aria-controls={`commission-history-${item.componentId}`} onClick={() => setExpanded(previous => { const next = new Set(previous); if (open) next.delete(item.componentId); else next.add(item.componentId); return next; })}>History<ChevronDown size={14} aria-hidden="true" className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} /></Button>
            </div>
            <p className="text-xs leading-5 text-muted-foreground sm:col-span-2 lg:col-span-5">{item.reason}</p>
          </div>
          {open && <div id={`commission-history-${item.componentId}`}><CommissionHistory item={item} label={label} /></div>}
        </li>;
      })}</ul>
      {rows.length > 5 && <div className="border-t border-border p-3 text-center"><Button variant="ghost" onClick={() => setShowAll(value => !value)}>{showAll ? 'Show fewer commissions' : `Show all ${rows.length} ready commissions`}</Button></div>}
    </> : <div className="flex flex-col items-center gap-2 border-t border-border px-6 py-10 text-center"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary"><FileCheck2 size={20} aria-hidden="true" /></span><p className="mt-1 text-sm font-medium">No commissions are ready to claim in {currency}.</p><p className="max-w-md text-xs leading-5 text-muted-foreground">Once commission is earned and eligibility is approved, its next action will appear here.</p></div>}
  </Card>;
}

export default function FinanceOverview({ report, workspace, filters, onRecords, onAction, onEdit, canAction, pending, userId }) {
  const bucket = report?.currencies?.find(row => row.currency === filters.currency);
  return <Fragment>
    <SummaryCards report={report} filters={filters} onRecords={onRecords} />
    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
      <p>Period totals: {reportingPeriod(filters, report)}. Outstanding balances: through the end date.</p>
      {bucket && <button type="button" onClick={() => onRecords('earnedUnbilled')} className="finance-balance-link inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-left font-medium text-primary hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><Wallet size={14} aria-hidden="true" />Earned, awaiting claim <span className="financial-value tabular-nums">{formatMoney(bucket.earnedUnbilled, filters.currency)}</span><ArrowRight size={13} aria-hidden="true" /></button>}
    </div>
    <div className="grid min-w-0 items-stretch gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(270px,1fr)]">
      {report ? <CashFlowChart report={report} currency={filters.currency} /> : <Card><CardContent className="pt-6"><LoadingState label="Loading cash movements…" variant="chart" /></CardContent></Card>}
      {workspace ? <NeedsAttention workspace={workspace} currency={filters.currency} userId={userId} canAction={canAction} onAction={onAction} onEdit={onEdit} /> : <Card role="region" aria-label="Needs attention"><CardHeader><CardTitle>Needs attention</CardTitle><CardDescription>Current work is unavailable. Use Retry finance above to load it.</CardDescription></CardHeader></Card>}
    </div>
    {workspace ? <ReadyToClaim workspace={workspace} currency={filters.currency} canAction={canAction} onAction={onAction} pending={pending} /> : <Card role="region" aria-label="Commissions ready to claim"><CardHeader><CardTitle>Ready to claim</CardTitle><CardDescription>The queue could not be loaded. Use Retry finance above.</CardDescription></CardHeader></Card>}
  </Fragment>;
}
