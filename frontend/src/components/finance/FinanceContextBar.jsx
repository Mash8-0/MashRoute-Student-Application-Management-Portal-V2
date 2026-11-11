import { useState } from 'react';
import { CalendarDays, RefreshCw } from 'lucide-react';
import { Button } from '../ui/button';
import { RocketLoader, Spinner } from '../ui/loading';
import Segmented from '../ui/Segmented';
import { financeDate, kualaLumpurToday } from '../../lib/financeFormat';
import { PERIODS } from './periods';

// Period, currency and a quiet status line. Named presets come first; custom dates stay available (the same `from` / `through`
// the page always had). Cached figures stay on screen while a same-selection refresh runs; the rocket only appears for a first
// load that is slow enough to notice (RocketLoader waits 180 ms before showing).
export default function FinanceContextBar({ filters, range, onChange, loading, updating, asOf, onRefresh, children }) {
  const [custom, setCustom] = useState(false);
  const [dates, setDates] = useState({ from: range.from, to: range.to });
  const today = kualaLumpurToday();
  return <div role="region" aria-label="Reporting period" data-testid="finance-reporting-period" className="space-y-3">
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented label="Reporting period" value={range.value === 'custom' || range.value === 'all' ? null : range.value} options={PERIODS}
            onChange={(value) => { setCustom(false); onChange({ period: value === 'this-month' ? null : value, from: null, to: null }); }} />
          <Button type="button" variant="outline" size="sm" className={`h-9 ${range.value !== 'custom' && range.value !== 'all' ? 'max-sm:w-9 max-sm:px-0' : ''}`} aria-expanded={custom}
            onClick={() => { setDates({ from: range.from, to: range.to }); setCustom((open) => !open); }}>
            <CalendarDays size={14} aria-hidden="true" /><span className={range.value !== 'custom' && range.value !== 'all' ? 'max-sm:sr-only' : ''}>{range.value === 'custom' ? range.label : range.value === 'all' ? 'All time' : 'Custom'}</span>
          </Button>
        </div>
        {custom && <form className="mt-2 flex flex-wrap items-end gap-2 rounded-lg border border-border bg-card p-3" aria-label="Custom reporting period"
          onSubmit={(event) => { event.preventDefault(); if (dates.from && dates.to && dates.from <= dates.to) { onChange({ period: 'custom', from: dates.from, to: dates.to }); setCustom(false); } }}>
          {['from', 'to'].map((key) => <label key={key} className="text-xs text-muted-foreground">{key === 'from' ? 'From' : 'Through'}
            <input type="date" required max={today} value={dates[key]} onChange={(event) => setDates({ ...dates, [key]: event.target.value })} className="mt-1 block h-9 rounded-lg border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </label>)}
          <Button type="submit" size="sm" className="h-9">Apply</Button>
          <Button type="button" variant="ghost" size="sm" className="h-9" onClick={() => { setCustom(false); onChange({ period: 'all', from: null, to: null }); }}>All time</Button>
        </form>}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <label className="inline-flex items-center gap-2 text-sm">
          <span className="text-muted-foreground max-sm:hidden">Currency</span>
          <select aria-label="Currency" value={filters.currency} onChange={(event) => onChange({ currency: event.target.value === 'MYR' ? null : event.target.value })}
            className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><option>MYR</option><option>BDT</option></select>
        </label>
        <div className="flex min-h-9 items-center gap-2 text-xs text-muted-foreground" data-testid="status-line">
          {loading ? <RocketLoader label="Loading figures…" /> : updating ? <span role="status" className="inline-flex items-center gap-2"><Spinner />Updating…</span>
            : <span role="status" className="inline-flex items-center gap-1.5"><RefreshCw size={12} aria-hidden="true" />Updated {financeDate(asOf || new Date())}</span>}
          <Button type="button" variant="ghost" size="sm" disabled={loading || updating} onClick={onRefresh} aria-label="Refresh balances"><RefreshCw size={14} aria-hidden="true" /><span className="max-sm:sr-only">Refresh balances</span></Button>
        </div>
      </div>
    </div>
    {children}
  </div>;
}
