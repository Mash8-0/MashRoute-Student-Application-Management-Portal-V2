import { useId, useMemo, useState } from 'react';
import { ArrowLeftRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useElementWidth } from './hooks';
import { compactNumber, money, shortDate, weekdayDate } from './format';

// Cash in = solid indigo line with round markers; cash out = dashed slate line with square markers.
// Both encodings (line style + marker shape) mean colour is never the only signal.
// Exact values never depend on hover: a persistent readout follows the keyboard (←/→/Home/End), touch and pointer,
// and the table twin below lists every day.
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

export default function CashPanel({ cash, currency, range, updating, className }) {
  const id = useId();
  const [wrapRef, width] = useElementWidth();
  const rows = cash.rows;
  const [picked, setPicked] = useState(null);
  const active = rows.length ? Math.min(picked ?? rows.length - 1, rows.length - 1) : 0;

  const model = useMemo(() => {
    if (!rows.length) return null;
    const points = rows.map((row) => ({ ...row, t: Date.parse(`${row.date}T00:00:00Z`), cin: Number(row.cashIn), cout: Number(row.cashOut) }));
    const top = niceCeil(Math.max(...points.map((p) => Math.max(p.cin, p.cout)), 1));
    return { points, top, t0: points[0].t, t1: points.at(-1).t };
  }, [rows]);

  const w = Math.max(width, 240), innerW = w - MARGIN.left - MARGIN.right, innerH = HEIGHT - MARGIN.top - MARGIN.bottom;
  const x = (p) => MARGIN.left + (model.t1 === model.t0 ? innerW / 2 : ((p.t - model.t0) / (model.t1 - model.t0)) * innerW);
  const y = (value) => MARGIN.top + innerH - (value / model.top) * innerH;
  const path = (key) => model.points.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ');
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
  const xTicks = model ? [...new Set([0, Math.floor((model.points.length - 1) / 3), Math.floor(((model.points.length - 1) * 2) / 3), model.points.length - 1])] : [];

  return <section aria-label="Cash in and out" data-testid="cash-panel" className={cn('rounded-2xl border border-border bg-card p-4 sm:p-5', className)}>
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
      <div className="min-w-0">
        <h3 className="text-base font-semibold">Cash in and out</h3>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">Money received and paid, by day, {range.label}. Transfers between company accounts cancel out.</p>
      </div>
      <span className="rounded-md border border-border bg-muted/40 px-2 py-1 text-[10px] font-semibold tracking-wider text-muted-foreground">{currency}</span>
    </div>

    <div className="mt-4 grid grid-cols-1 gap-3 border-b border-border/70 pb-4 min-[420px]:grid-cols-2" role="group" aria-label="Exact period totals">
      <div className="min-w-0" data-testid="cash-in-total">
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><LineKey />Cash in</p>
        <p className="financial-value mt-1 text-base font-semibold tabular-nums">{money(cash.in, currency)}</p>
      </div>
      <div className="min-w-0" data-testid="cash-out-total">
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><LineKey dashed />Cash out</p>
        <p className="financial-value mt-1 text-base font-semibold tabular-nums">{money(cash.out, currency)}</p>
      </div>
    </div>

    {model ? <>
      <div ref={wrapRef} role="group" tabIndex={0} onKeyDown={onKeyDown} aria-describedby={`${id}-readout`}
        aria-label={`Cash in and cash out by day in ${currency}, ${rows.length} days with activity. Use the left and right arrow keys to read each day.`}
        className={cn('mt-3 rounded-lg outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none', updating && 'opacity-60')}>
        <svg width={w} height={HEIGHT} viewBox={`0 0 ${w} ${HEIGHT}`} className="block max-w-full select-none" style={{ touchAction: 'pan-y' }} aria-hidden="true">
          {ticks.map((tick) => <g key={tick}>
            <line x1={MARGIN.left} x2={w - MARGIN.right} y1={y(tick)} y2={y(tick)} stroke="hsl(var(--border))" strokeWidth="1" />
            <text x={MARGIN.left - 8} y={y(tick) + 3.5} textAnchor="end" fontSize="10" style={{ fill: 'hsl(var(--muted-foreground))' }}>{compactNumber(tick)}</text>
          </g>)}
          {xTicks.map((i) => <text key={i} x={x(model.points[i])} y={HEIGHT - 6} textAnchor={i === 0 && model.points.length > 1 ? 'start' : i === model.points.length - 1 && model.points.length > 1 ? 'end' : 'middle'} fontSize="10" style={{ fill: 'hsl(var(--muted-foreground))' }}>{shortDate(model.points[i].date)}</text>)}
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
        <span className="flex items-center gap-1.5"><LineKey />Cash in <strong className="financial-value tabular-nums">{money(selected.cashIn, currency)}</strong></span>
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
            <thead className="sticky top-0 bg-card"><tr className="border-b border-border"><th className="px-3 py-2 font-medium">Date</th><th className="px-3 py-2 text-right font-medium">Cash in</th><th className="px-3 py-2 text-right font-medium">Cash out</th></tr></thead>
            <tbody>{rows.map((row) => <tr key={row.date} className="border-b border-border last:border-0"><th scope="row" className="whitespace-nowrap px-3 py-1.5 font-normal">{row.date}</th><td className="financial-value px-3 py-1.5 text-right tabular-nums">{money(row.cashIn, currency)}</td><td className="financial-value px-3 py-1.5 text-right tabular-nums">{money(row.cashOut, currency)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </> : <div data-testid="cash-empty" className="flex min-h-40 flex-col items-center justify-center gap-2 px-3 py-8 text-center">
      <span className="rounded-xl bg-primary/5 p-3 text-primary dark:text-indigo-300"><ArrowLeftRight className="h-5 w-5" aria-hidden="true" /></span>
      <p className="text-sm font-medium">No cash movements recorded for this period.</p>
      <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">Received and paid amounts appear here once they are recorded.</p>
    </div>}
  </section>;
}
