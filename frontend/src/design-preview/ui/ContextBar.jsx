import { useState } from 'react';
import { CalendarDays, RefreshCw } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { RocketLoader, Spinner } from '../../components/ui/loading';
import { TODAY, CURRENCIES } from '../data/ledger.js';
import { PERIODS } from '../data/periods.js';
import { financeDate } from './format';
import Segmented from './Segmented';

export function CurrencySelect({ value, onChange, className }) {
  return <label className={`inline-flex items-center gap-2 text-sm ${className || ''}`}>
    <span className="text-muted-foreground max-sm:hidden">Currency</span>
    <select aria-label="Currency" value={value} onChange={(event) => onChange(event.target.value)}
      className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {CURRENCIES.map((code) => <option key={code}>{code}</option>)}
    </select>
  </label>;
}

// Same selection that sits behind the live page's date inputs, now with named presets first and custom dates on demand.
export function PeriodControl({ view, tone, fill, size, className, iconCustom = false }) {
  const { range, update } = view;
  const [custom, setCustom] = useState(false);
  const [dates, setDates] = useState({ from: range.from, to: range.to });
  return <div className="min-w-0">
    <div className="flex flex-wrap items-center gap-2">
      <Segmented label="Reporting period" tone={tone} fill={fill} size={size} className={className} value={range.value === 'custom' ? null : range.value} options={PERIODS}
        onChange={(value) => { setCustom(false); update({ period: value === 'this-month' ? null : value, from: null, to: null }); }} />
      <Button type="button" variant="outline" size="sm" className={`${size === 'sm' ? 'h-8' : 'h-9'} ${tone === 'onNavy' ? 'border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white' : ''} ${iconCustom && range.value !== 'custom' ? 'max-sm:w-9 max-sm:px-0' : ''}`} aria-expanded={custom}
        onClick={() => { setDates({ from: range.from, to: range.to }); setCustom((open) => !open); }}>
        <CalendarDays size={14} aria-hidden="true" /><span className={iconCustom && range.value !== 'custom' ? 'max-sm:sr-only' : ''}>{range.value === 'custom' ? range.label : 'Custom'}</span>
      </Button>
    </div>
    {custom && <form className="mt-2 flex flex-wrap items-end gap-2 rounded-lg border border-border bg-card p-3 text-foreground" aria-label="Custom reporting period"
      onSubmit={(event) => { event.preventDefault(); if (dates.from && dates.to && dates.from <= dates.to) { update({ period: 'custom', from: dates.from, to: dates.to }); setCustom(false); } }}>
      {['from', 'to'].map((key) => <label key={key} className="text-xs text-muted-foreground">{key === 'from' ? 'From' : 'Through'}
        <input type="date" required max={TODAY} value={dates[key]} onChange={(event) => setDates({ ...dates, [key]: event.target.value })} className="mt-1 block h-9 rounded-lg border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      </label>)}
      <Button type="submit" size="sm" className="h-9">Apply</Button>
    </form>}
  </div>;
}

// Quiet status: cached figures stay visible while a same-selection refresh runs; the rocket only appears for a first load
// that is slow enough to notice (RocketLoader waits 180 ms before showing).
export function StatusLine({ view }) {
  const { report, workspace, asOf } = view;
  const first = report.loading || workspace.loading;
  const refreshing = report.updating || workspace.updating;
  const failed = !first && (report.error || workspace.error) && !(report.data && workspace.data);
  return <div className="flex min-h-9 items-center gap-3 text-xs text-muted-foreground" data-testid="status-line">
    {first ? <RocketLoader label="Loading figures…" /> : failed ? <span role="status" className="inline-flex items-center gap-1.5 text-red-700 dark:text-red-300">Not updated</span> : refreshing ? <span role="status" className="inline-flex items-center gap-2"><Spinner />Updating…</span>
      : <span role="status" className="inline-flex items-center gap-1.5"><RefreshCw size={12} aria-hidden="true" />Updated {financeDate(asOf || TODAY)}</span>}
  </div>;
}

export function ErrorBanner({ view }) {
  const failed = view.report.error || view.workspace.error;
  if (!failed) return null;
  const hasData = view.report.data || view.workspace.data;
  const retry = () => { view.report.reload(); view.workspace.reload(); };
  return <div role="alert" data-testid="error-banner" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/5 px-4 py-3 text-sm">
    <div className="min-w-0"><p className="font-medium text-red-700 dark:text-red-300">{failed.message || 'Finance could not load.'}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{hasData ? 'Showing the last successful figures for this selection.' : 'No figures are shown for this selection until it loads.'}</p></div>
    <Button variant="outline" size="sm" onClick={retry}>Retry</Button>
  </div>;
}
