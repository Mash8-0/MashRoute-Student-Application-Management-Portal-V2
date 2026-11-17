import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react';
import { Skeleton } from '../ui/loading';
import { cn } from '../../lib/utils';
import { amountOnly, financeDate, kualaLumpurToday, money } from '../../lib/financeFormat';
import { percentageChange, recognizedExpenses } from '../../lib/financeDashboard';
import { rangeLabel, PERIODS } from './periods';
import { useQueryParams } from '../../hooks/useQueryParams';

// The statement: one solid navy summary (net operating profit, earned revenue, recognized expenses, period, currency) with the
// brand gradient as a thin accent on its top edge, then the balances that are NOT period flows, kept visibly separate:
// cash in (period total), earned-awaiting-claim and owed-by-universities (balances through the end date).
function Amount({ value, currency, className, codeClassName, big }) {
  const groups = amountOnly(value).split(',');
  return <span className={cn('block min-w-0', className)} aria-label={money(value, currency)}>
    <span aria-hidden="true" className="block">
      <span className={cn('mr-2 align-baseline font-semibold tracking-[0.14em]', big ? 'text-[0.42em]' : 'text-[0.7em]', codeClassName)}>{currency}</span>
      <span data-testid="summary-amount">{groups.map((group, index) => <Fragment key={index}>{index > 0 && <wbr />}<span className="whitespace-nowrap">{group}{index < groups.length - 1 ? ',' : ''}</span></Fragment>)}</span>
    </span>
  </span>;
}

function Change({ value, comparison, goodWhenUp = true, short = false }) {
  if (!value) return <span className="on-navy-muted text-xs">No comparable previous period</span>;
  const up = value.startsWith('+'), good = up === goodWhenUp, Icon = up ? ArrowUpRight : ArrowDownRight;
  return <span className="inline-flex flex-wrap items-center gap-x-1.5 text-xs">
    <span className={cn('inline-flex items-center gap-0.5 font-semibold', good ? 'text-emerald-300' : 'text-amber-300')}><Icon size={13} aria-hidden="true" />{value.replace('-', '−')}</span>
    <span className={cn('on-navy-muted', short && 'sr-only')}>vs {comparison}</span>
  </span>;
}

function Figure({ metric, label, sub, value, currency, change, comparison, goodWhenUp, loading, onRecords }) {
  return <div data-testid={`finance-summary-${metric}`}>
    <button type="button" onClick={() => onRecords(metric)} disabled={loading} aria-label={`View records for ${label}`}
      className="group grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 rounded-lg px-3 py-3 text-left transition-colors hover:bg-white/5 disabled:cursor-wait">
      <span className="min-w-0 text-sm font-medium">{label}</span>
      <span className="text-right text-base font-semibold tabular-nums">{loading ? <Skeleton className="ml-auto h-6 w-28" /> : <Amount value={value} currency={currency} codeClassName="on-navy-muted" />}</span>
      <span className="on-navy-muted col-span-2 break-words text-xs leading-4">{sub}</span>
      <span className="min-w-0">{!loading && change !== undefined && (change ? <Change value={change} comparison={comparison} goodWhenUp={goodWhenUp} /> : null)}</span>
      <span className="on-navy-muted inline-flex items-center justify-end gap-1 self-end text-[11px]">Records<ArrowRight size={11} aria-hidden="true" /></span>
    </button>
  </div>;
}

function Balance({ metric, kind, label, value, currency, support, onRecords, loading }) {
  const body = <>
    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{kind}</p>
    <div className="mt-1 flex items-start justify-between gap-3 sm:block">
      <p className="text-sm font-medium">{label}</p>
      {loading ? <Skeleton className="h-6 w-28 sm:mt-2" /> : <p className="financial-value shrink-0 text-right text-base font-semibold tabular-nums sm:mt-1 sm:text-left sm:text-lg"><Amount value={value} currency={currency} /></p>}
    </div>
    <p className="mt-1 break-words text-xs leading-4 text-muted-foreground">{support}</p>
  </>;
  const shell = 'min-w-0 px-4 py-3.5 text-left sm:rounded-xl sm:border sm:border-border sm:bg-card';
  return <div data-testid={metric ? `finance-summary-${metric}` : 'finance-summary-cashIn'}>
    {onRecords ? <button type="button" disabled={loading} aria-label={`View records for ${label}`} onClick={() => onRecords(metric)} className={cn(shell, 'block w-full transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait')}>{body}</button> : <div className={shell}>{body}</div>}
  </div>;
}

export default function FinanceStatement({ report, filters, range, onRecords, cashIn, readyTotal, draftTotal, workspaceLoaded, onChange }) {
  const [, update] = useQueryParams();
  const currency = filters.currency;
  const bucket = report?.currencies?.find((row) => row.currency === currency) ?? null;
  const prior = report?.comparison?.currencies?.find((row) => row.currency === currency) ?? null;
  const loading = !bucket;
  const comparison = report?.comparison ? rangeLabel(String(report.comparison.from).slice(0, 10), String(report.comparison.to).slice(0, 10)) : null;
  const change = bucket && prior && filters.from ? {
    profit: percentageChange(bucket.netOperatingProfit, prior.netOperatingProfit),
    revenue: percentageChange(bucket.companyRevenue, prior.companyRevenue),
    expenses: percentageChange(recognizedExpenses(bucket), recognizedExpenses(prior)),
  } : null;
  const expenses = recognizedExpenses(bucket);
  const end = financeDate(range.to);
  const overdue = bucket?.overdueCommissionReceivable;

  const handlePeriodChange = (val) => {
    if (onChange) onChange({ period: val === 'this-month' ? null : val, from: null, to: null });
    else update({ period: val === 'this-month' ? null : val, from: null, to: null });
  };

  const handleCurrencyChange = (curr) => {
    if (onChange) onChange({ currency: curr === 'MYR' ? null : curr });
    else update({ currency: curr === 'MYR' ? null : curr });
  };

  return <section aria-label="Finance summary" className="space-y-3" data-testid="finance-summary">
    <div className="navy-surface navy-accent relative overflow-hidden rounded-2xl shadow-card" data-testid="finance-statement">
      {/* Thin brand gradient accent bar on top border */}
      <div className="route-accent w-full" aria-hidden="true" style={{ height: '3px', background: 'var(--brand-gradient)' }} />
      <div className="grid gap-5 p-5 pt-6 sm:p-7 sm:pt-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center lg:gap-8">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em]">Net operating profit</h2>
            {/* Interactive period and currency controls */}
            <div className="flex items-center gap-1.5" data-testid="statement-controls">
              <label htmlFor="statement-period-select" className="sr-only">Reporting period</label>
              <select
                id="statement-period-select"
                aria-label="Statement reporting period"
                value={range.value === 'custom' || range.value === 'all' ? range.value : (range.value || 'this-month')}
                onChange={(e) => handlePeriodChange(e.target.value)}
                className="h-7 rounded border border-white/20 bg-white/10 px-2 text-xs font-medium text-inherit outline-none transition hover:bg-white/15 focus:ring-1 focus:ring-white/40"
              >
                {PERIODS.map((p) => <option key={p.value} value={p.value} className="bg-slate-900 text-white">{p.label}</option>)}
                <option value="all" className="bg-slate-900 text-white">All time</option>
              </select>
              <label htmlFor="statement-currency-select" className="sr-only">Currency</label>
              <select
                id="statement-currency-select"
                aria-label="Statement currency"
                value={currency}
                onChange={(e) => handleCurrencyChange(e.target.value)}
                className="h-7 rounded border border-white/20 bg-white/10 px-2 text-xs font-medium text-inherit outline-none transition hover:bg-white/15 focus:ring-1 focus:ring-white/40"
              >
                <option value="MYR" className="bg-slate-900 text-white">MYR</option>
                <option value="BDT" className="bg-slate-900 text-white">BDT</option>
              </select>
            </div>
          </div>
          <p className="on-navy-muted mt-1 text-sm" data-testid="hero-period">{range.title} · {range.note} · {currency}</p>
          <div className="mt-4" data-testid="finance-summary-netOperatingProfit">
            <div className="text-[clamp(2.1rem,5vw,3.4rem)] font-semibold leading-[1.05] tracking-[-0.03em]" data-testid="hero-profit">
              {loading ? <Skeleton className="h-12 w-3/4 max-w-sm" /> : <Amount value={bucket.netOperatingProfit} currency={currency} big codeClassName="on-navy-muted" />}
            </div>
          </div>
          {/* Ready to claim directly below the profit figure with link to /finance?tab=claims */}
          <div className="mt-2 text-sm" data-testid="hero-ready-to-claim">
            <Link to="/finance?tab=claims" className="on-navy-link inline-flex items-center gap-1.5 text-xs font-semibold hover:underline">
              <span>Ready to claim: {loading || readyTotal == null ? '—' : money(readyTotal, currency)}</span>
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-2.5 min-h-5">{!loading && (change ? <Change value={change.profit} comparison={comparison} /> : <span className="on-navy-muted text-xs">{filters.from ? 'No comparable previous period' : 'All time · no comparison'}</span>)}</div>
          <button type="button" onClick={() => onRecords('netOperatingProfit')} disabled={loading} aria-label="View records for Net operating profit" className="on-navy-link mt-3 inline-flex min-h-8 items-center gap-1.5 rounded text-xs font-medium hover:underline disabled:opacity-50">View records<ArrowRight size={13} aria-hidden="true" /></button>
        </div>
        <div className="min-w-0 divide-y divide-white/10 rounded-xl bg-white/[0.04] p-1.5 ring-1 ring-white/10" role="group" aria-label="What makes up the profit">
          <Figure metric="companyRevenue" label="Earned revenue" sub="Commission earned in the period" value={bucket?.companyRevenue} currency={currency} change={change?.revenue} comparison={comparison} loading={loading} onRecords={onRecords} />
          <Figure metric="totalRecognizedExpenses" label="Recognized expenses" goodWhenUp={false} loading={loading} onRecords={onRecords} currency={currency} value={expenses} change={change?.expenses} comparison={comparison}
            sub={bucket ? `Direct ${money(bucket.directCosts, currency)} (student) · Operating ${money(bucket.operatingExpenses, currency)} (company)` : 'Direct costs and company operating expenses'} />
        </div>
      </div>
      <p className="on-navy-muted border-t border-white/10 px-5 py-3 text-[11px] leading-5 sm:px-7" data-testid="finance-period-note">Period totals: {range.label}. Net operating profit accounts for both student direct expenses and company operational expenses. Balances below are as at {end}.</p>
    </div>

    <div className="grid min-w-0 overflow-hidden rounded-xl border border-border bg-card max-sm:divide-y max-sm:divide-border sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:border-0 sm:bg-transparent" data-testid="balances">
      <Balance metric="cashMovement" kind="Period total" label="Cash in" value={cashIn} currency={currency} loading={loading} onRecords={onRecords} support="Money received, all sources · click for journal records" />
      <Balance metric="earnedUnbilled" kind={`Balance · ${end}`} label="Earned, awaiting claim" value={bucket?.earnedUnbilled} currency={currency} loading={loading} onRecords={onRecords}
        support={!workspaceLoaded ? 'Ready and draft amounts load with the queue' : range.to === kualaLumpurToday() ? `${money(readyTotal, currency)} ready · ${money(draftTotal, currency)} in draft claims` : 'Earned but not yet on a posted claim'} />
      <Balance metric="commissionReceivable" kind={`Balance · ${end}`} label="Outstanding university commissions" value={bucket?.commissionReceivable} currency={currency} loading={loading} onRecords={onRecords}
        support={bucket ? `${money(overdue, currency)} overdue · unpaid claims` : 'Unpaid claimed commission, including overdue amounts'} />
    </div>
  </section>;
}
