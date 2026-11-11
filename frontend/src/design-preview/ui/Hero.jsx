import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react';
import { Skeleton } from '../../components/ui/loading';
import { cn } from '../../lib/utils';
import { HeroAmount } from './Money';
import { money } from './format';

// Solid navy surface under every figure; the brand gradient is a 3 px accent on the top edge only.
export function Change({ value, comparison, goodWhenUp = true, onNavy = true, short = false, quiet = false }) {
  if (!value && quiet) return null;
  if (!value) return <span className={cn('text-xs', onNavy ? 'fp-muted' : 'text-muted-foreground')}>No comparable previous period</span>;
  const up = value.startsWith('+');
  const good = up === goodWhenUp;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return <span className="inline-flex flex-wrap items-center gap-x-1.5 text-xs">
    <span className={cn('inline-flex items-center gap-0.5 font-semibold', onNavy ? (good ? 'text-emerald-300' : 'text-amber-300') : (good ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'))}><Icon size={13} aria-hidden="true" />{value.replace('-', '−')}</span>
    <span className={cn(onNavy ? 'fp-muted' : 'text-muted-foreground', short && 'sr-only')}>vs {comparison}</span>
  </span>;
}

export function Figure({ label, value, currency, sub, change, comparison, goodWhenUp, onRecords, metric, loading, compact = false }) {
  return <button type="button" onClick={() => onRecords(metric)} disabled={loading}
    className={cn('group grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 rounded-lg px-3 text-left transition-colors hover:bg-white/5 disabled:cursor-wait', compact ? 'py-2.5' : 'py-3')}>
    <span className="min-w-0 text-sm font-medium">{label}</span>
    <span className="text-right">{loading ? <Skeleton className="ml-auto h-6 w-28 bg-white/15" /> : <span className="financial-value text-base font-semibold tabular-nums">{money(value, currency)}</span>}</span>
    {!compact && <span className="fp-muted col-span-2 break-words text-xs leading-4">{sub}</span>}
    <span className="min-w-0">{change !== undefined && <Change value={change} comparison={comparison} goodWhenUp={goodWhenUp} short={compact} quiet />}</span>
    <span className="fp-muted inline-flex items-center justify-end gap-1 self-end text-[11px]">Records<ArrowRight size={11} className="transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" /></span>
  </button>;
}

export default function Hero({ view, onRecords }) {
  const { currency, range, bucket, change, comparison, report } = view;
  const loading = !bucket;
  return <section aria-label="Profit summary" data-testid="hero" className="fp-hero">
    <div className="grid gap-5 p-5 pt-6 sm:p-7 sm:pt-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center lg:gap-8">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-[0.14em]">Net operating profit</p>
        <p className="fp-muted mt-1 text-sm" data-testid="hero-period">{range.title} · {range.note} · {currency}</p>
        <div className="mt-4 text-[clamp(2.1rem,5vw,3.4rem)] font-semibold leading-[1.05] tracking-[-0.03em]" data-testid="hero-profit">
          {loading ? <Skeleton className="h-12 w-3/4 max-w-sm bg-white/15" /> : <HeroAmount value={bucket.netOperatingProfit} currency={currency} codeClassName="fp-muted" />}
        </div>
        <div className="mt-3 min-h-5" data-testid="hero-change">{!loading && <Change value={change.profit} comparison={comparison} />}</div>
        <button type="button" onClick={() => onRecords('netOperatingProfit')} disabled={loading} className="fp-link mt-4 inline-flex items-center gap-1.5 rounded text-xs font-medium disabled:opacity-50">
          View the records behind this profit<ArrowRight size={13} aria-hidden="true" />
        </button>
      </div>
      <div className="min-w-0 divide-y divide-white/10 rounded-xl bg-white/[0.04] p-1.5 ring-1 ring-white/10" role="group" aria-label="What makes up the profit">
        <Figure label="Earned revenue" metric="companyRevenue" sub="Commission earned in the period" value={bucket?.companyRevenue} currency={currency} change={change.revenue} comparison={comparison} loading={loading} onRecords={onRecords} />
        <Figure label="Recognized expenses" metric="totalRecognizedExpenses" goodWhenUp={false} loading={loading} onRecords={onRecords} currency={currency} value={bucket?.totalRecognizedExpenses} change={change.expenses} comparison={comparison}
          sub={bucket ? `Direct ${money(bucket.directCosts, currency)} · Operating ${money(bucket.operatingExpenses, currency)}` : 'Direct costs and operating expenses'} />
      </div>
    </div>
    {report.updating && <span className="sr-only" role="status">Updating figures</span>}
  </section>;
}
