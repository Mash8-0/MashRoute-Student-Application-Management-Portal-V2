import { useId, useMemo, useState } from 'react';
import { ArrowLeftRight, Building2, ChevronLeft, ChevronRight, GraduationCap } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useElementWidth } from '../../hooks/useElementWidth';
import { compactNumber, decimalAmount, kualaLumpurDay, minorUnits, money, shortDate, weekdayDate } from '../../lib/financeFormat';

// Cash in = solid indigo line with round markers; cash out = dashed slate line with square markers.
// Both encodings (line style + marker shape) mean colour is never the only signal. Exact values never depend on hover: a
// persistent readout follows the keyboard (←/→/Home/End), touch and pointer, and a table lists every day.
//
// Student payments to university (e.g. tuition paid direct) are kept strictly separate from agency cash and agency income.
const HEIGHT = 168;
const MARGIN = { top: 12, right: 14, bottom: 24, left: 46 };
const IN = 'hsl(var(--primary))', OUT = 'hsl(var(--chart-slate))';

const niceCeil = (value) => {
  if (value <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(value)), f = value / exp;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * exp;
};

function LineKey({ dashed }) {
  return <svg width="26" height="10" viewBox="0 0 26 10" aria-hidden="true" className="shrink-0">
    <line x1="1" y1="5" x2="25" y2="5" stroke={dashed ? OUT : IN} strokeWidth="2" strokeDasharray={dashed ? '6 4' : undefined} strokeLinecap={dashed ? 'butt' : 'round'} />
  </svg>;
}

export default function CashPanel({ report, currency, periodLabel, className }) {
  const id = useId();
  const [wrapRef, width] = useElementWidth();
  const [picked, setPicked] = useState(null);
  const rows = useMemo(() => (report?.cashFlow || []).filter((row) => row.currency === currency), [report, currency]);
  const totals = useMemo(() => ({
    in: decimalAmount(rows.reduce((sum, row) => sum + minorUnits(row.cashIn), 0n)),
    out: decimalAmount(rows.reduce((sum, row) => sum + minorUnits(row.cashOut), 0n)),
  }), [rows]);
  const active = rows.length ? Math.min(picked ?? rows.length - 1, rows.length - 1) : 0;
  const hasActivity = rows.some((row) => minorUnits(row.cashIn) !== 0n || minorUnits(row.cashOut) !== 0n);

  // Student direct-to-university payment balance
  const bucket = report?.currencies?.find((row) => row.currency === currency);
  const directUniversityPayments = bucket?.directUniversityPayments || report?.directUniversityPayments || '0.00';

  // The line covers every day of the reporting period, with zero on days nothing moved, so a quiet stretch reads as quiet rather
  // than as a ramp between two events. Markers, the readout and keyboard stepping stay on the days that had activity.
  const model = useMemo(() => {
    if (!hasActivity) return null;
    const day = (date) => Date.parse(`${date}T00:00:00Z`);
    const points = rows.map((row) => ({ ...row, t: day(row.date), cin: Number(row.cashIn), cout: Number(row.cashOut) }));
    const first = rows[0].date, last = rows.at(-1).date;
    let start = kualaLumpurDay(report?.from) || first, end = kualaLumpurDay(report?.to) || last;
    if (first < start) start = first;
    if (last > end) end = last;
    const t0 = day(start), t1 = day(end), span = Math.round((t1 - t0) / 86400000) + 1;
    const byDate = new Map(points.map((point) => [point.date, point]));
    const series = span <= 400
      ? Array.from({ length: span }, (_, index) => { const t = t0 + index * 86400000, date = new Date(t).toISOString().slice(0, 10); return byDate.get(date) || { date, t, cin: 0, cout: 0 }; })
      : points;
    return { points, series, top: niceCeil(Math.max(...points.map((p) => Math.max(p.cin, p.cout)), 1)), t0: series[0].t, t1: series.at(-1).t };
  }, [rows, hasActivity, report?.from, report?.to]);

  const w = Math.max(width, 240), innerW = w - MARGIN.left - MARGIN.right, innerH = HEIGHT - MARGIN.top - MARGIN.bottom;
  const x = (p) => MARGIN.left + (model.t1 === model.t0 ? innerW / 2 : ((p.t - model.t0) / (model.t1 - model.t0)) * innerW);
  const y = (value) => MARGIN.top + innerH - (value / model.top) * innerH;
  const path = (key) => model.series.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ');
  const showMarkers = model && model.points.length <= 40;

  const move = (delta) => setPicked(Math.max(0, Math.min(rows.length - 1, active + delta)));
  const onKeyDown = (event) => {
    const next = { ArrowRight: () => move(1), ArrowLeft: () => move(-1), Home: () => setPicked(0), End: () => setPicked(rows.length - 1) }[event.key];
    if (next) { event.preventDefault(); next(); }
  };
  const onPointer = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - box.left + MARGIN.left;
    let best = 0, distance = Infinity;
    model.points.forEach((p, i) => { const d = Math.abs(x(p) - px); if (d < distance) { best = i; distance = d; } });
    setPicked(best);
  };

  const ticks = model ? [0, model.top / 2, model.top] : [];
  const selected = rows[active];
  const last = model ? model.series.length - 1 : 0;
  const xTicks = model ? [...new Set([0, Math.floor(last / 3), Math.floor((last * 2) / 3), last])] : [];

  return <section aria-label="Recorded cash movements" data-testid="cash-flow-chart" className={cn('rounded-2xl border border-border bg-card p-4 sm:p-5', className)}>
    {/* Agency Income and Cash Movement Header */}
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <Building2 size={16} className="text-primary" aria-hidden="true" />
          <h3 className="text-base font-semibold">Agency income & cash movements</h3>
        </div>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">Company cash received and paid, by day{periodLabel ? `, ${periodLabel}` : ''}. Transfers between company accounts cancel out.</p>
      </div>
      <span className="rounded-md border border-border bg-muted/40 px-2 py-1 text-[10px] font-semibold tracking-wider text-muted-foreground">{currency}</span>
    </div>

    {/* Agency Income & Cash Out Totals */}
    <div className="mt-4 grid grid-cols-1 gap-3 border-b border-border/70 pb-4 min-[420px]:grid-cols-2" role="group" aria-label="Agency income and cash totals">
      <div className="min-w-0" data-testid="cash-flow-cash-in">
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><LineKey />Agency income (Cash in)</p>
        <p className="financial-value mt-1 text-base font-semibold tabular-nums">{money(totals.in, currency)}</p>
      </div>
      <div className="min-w-0" data-testid="cash-flow-cash-out">
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><LineKey dashed />Cash out</p>
        <p className="financial-value mt-1 text-base font-semibold tabular-nums">{money(totals.out, currency)}</p>
      </div>
    </div>

    {model ? <>
      <div ref={wrapRef} tabIndex={0} role="group" aria-label={`Cash in and cash out by day in ${currency}. Use arrow keys to step between days.`}
        aria-describedby={`${id}-readout`} onKeyDown={onKeyDown}
        className="mt-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
        <svg width="100%" height={HEIGHT} viewBox={`0 0 ${w} ${HEIGHT}`} preserveAspectRatio="none" className="overflow-visible select-none">
          {ticks.map((tick) => <g key={tick}>
            <line x1={MARGIN.left} x2={w - MARGIN.right} y1={y(tick)} y2={y(tick)} stroke="hsl(var(--border))" strokeWidth="1" />
            <text x={MARGIN.left - 8} y={y(tick) + 3.5} textAnchor="end" fontSize="10" style={{ fill: 'hsl(var(--muted-foreground))' }}>{compactNumber(tick)}</text>
          </g>)}
          {xTicks.map((i) => <text key={i} x={x(model.series[i])} y={HEIGHT - 6} textAnchor={i === 0 && last > 0 ? 'start' : i === last && last > 0 ? 'end' : 'middle'} fontSize="10" style={{ fill: 'hsl(var(--muted-foreground))' }}>{shortDate(model.series[i].date)}</text>)}
          <line x1={x(model.points[active])} x2={x(model.points[active])} y1={MARGIN.top} y2={MARGIN.top + innerH} stroke="hsl(var(--muted-foreground))" strokeOpacity="0.55" strokeWidth="1" />
          <path d={path('cout')} fill="none" stroke={OUT} strokeWidth="2" strokeDasharray="6 4" strokeLinejoin="round" />
          <path d={path('cin')} fill="none" stroke={IN} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {model.points.map((p, i) => (showMarkers || i === active) && <g key={p.date}>
            <rect x={x(p) - (i === active ? 5 : 4)} y={y(p.cout) - (i === active ? 5 : 4)} width={i === active ? 10 : 8} height={i === active ? 10 : 8} rx="2" fill={OUT} stroke="hsl(var(--card))" strokeWidth="2" />
            <circle cx={x(p)} cy={y(p.cin)} r={i === active ? 5 : 4} fill={IN} stroke="hsl(var(--card))" strokeWidth="2" />
          </g>)}
          <rect x={MARGIN.left} y="0" width={innerW} height={HEIGHT} fill="transparent" onPointerDown={onPointer} onPointerMove={(event) => event.pointerType !== 'touch' && onPointer(event)} />
        </svg>
      </div>

      <div id={`${id}-readout`} role="status" aria-live="polite" data-testid="cash-readout" className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-muted/50 px-3 py-2 text-xs">
        <span className="font-semibold">{weekdayDate(selected.date)}</span>
        <span className="flex items-center gap-1.5"><LineKey />Agency income <strong className="financial-value tabular-nums">{money(selected.cashIn, currency)}</strong></span>
        <span className="flex items-center gap-1.5"><LineKey dashed />Cash out <strong className="financial-value tabular-nums">{money(selected.cashOut, currency)}</strong></span>
        <span className="ml-auto flex items-center gap-1">
          <button type="button" onClick={() => move(-1)} disabled={active === 0} aria-label="Previous day with activity" className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"><ChevronLeft size={14} aria-hidden="true" /></button>
          <button type="button" onClick={() => move(1)} disabled={active === rows.length - 1} aria-label="Next day with activity" className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"><ChevronRight size={14} aria-hidden="true" /></button>
        </span>
      </div>

      <details className="mt-2 text-xs">
        <summary className="cursor-pointer rounded py-1.5 font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-indigo-300">Exact daily values</summary>
        <div className="mt-1 max-h-56 overflow-auto rounded-lg border border-border">
          <table className="w-full text-left">
            <caption className="sr-only">Cash in and cash out by day in {currency}</caption>
            <thead className="sticky top-0 bg-card"><tr className="border-b border-border"><th className="px-3 py-2 font-medium">Date</th><th className="px-3 py-2 text-right font-medium">Agency cash in</th><th className="px-3 py-2 text-right font-medium">Cash out</th></tr></thead>
            <tbody>{rows.map((row) => <tr key={row.date} className="border-b border-border last:border-0"><th scope="row" className="whitespace-nowrap px-3 py-1.5 font-normal">{row.date}</th><td className="financial-value px-3 py-1.5 text-right tabular-nums">{money(row.cashIn, currency)}</td><td className="financial-value px-3 py-1.5 text-right tabular-nums">{money(row.cashOut, currency)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </> : <div data-testid="cash-flow-empty" className="flex min-h-40 flex-col items-center justify-center gap-2 px-3 py-8 text-center">
      <span className="rounded-xl bg-primary/5 p-3 text-primary dark:text-indigo-300"><ArrowLeftRight className="h-5 w-5" aria-hidden="true" /></span>
      <p className="text-sm font-medium">No cash movements recorded for this period.</p>
      <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">Received and paid amounts appear here once they are recorded.</p>
    </div>}

    {/* CLEAR VISUAL SEPARATOR */}
    <div className="my-6 border-t-2 border-dashed border-border" aria-hidden="true" />

    {/* SEPARATE SECTION: Student payments to university vs Agency income */}
    <div className="rounded-xl border border-border/80 bg-muted/20 p-4 sm:p-5" data-testid="student-university-payments-section">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h4 className="text-sm font-semibold flex items-center gap-2 text-foreground">
            <GraduationCap size={17} className="text-primary" aria-hidden="true" />
            Student payments to university vs Agency income
          </h4>
          <p className="text-xs text-muted-foreground mt-0.5">
            Payments made directly from students to university bank accounts are kept strictly separate from agency cash and agency income.
          </p>
        </div>
        <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          Zero impact on agency profit
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 mt-4">
        {/* Student payments to university card */}
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Student payments to university</p>
          <p className="financial-value mt-2 text-xl font-bold tabular-nums text-foreground" data-testid="student-direct-university-total">
            {money(directUniversityPayments, currency)}
          </p>
          <p className="mt-1.5 text-xs text-muted-foreground leading-4">
            Direct institutional fee remittance (tuition, EMGS fees paid direct). Bypasses agency accounts and is excluded from company income.
          </p>
        </div>

        {/* Agency income card */}
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Agency income</p>
          <p className="financial-value mt-2 text-xl font-bold tabular-nums text-foreground" data-testid="agency-income-total">
            {money(totals.in, currency)}
          </p>
          <p className="mt-1.5 text-xs text-muted-foreground leading-4">
            Earned university commissions, service fees and payments collected directly by the agency into company bank accounts.
          </p>
        </div>
      </div>
    </div>
  </section>;
}
