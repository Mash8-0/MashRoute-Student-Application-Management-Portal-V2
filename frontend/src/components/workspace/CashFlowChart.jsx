import { ArrowLeftRight } from 'lucide-react';
import { Line, LineChart, ResponsiveContainer, CartesianGrid, XAxis, YAxis, Tooltip } from 'recharts';
import { CHART_COLORS } from '../../lib/chartTheme';

function cents(value) {
  const raw = String(value || '0');
  const [whole, fraction = ''] = raw.replace(/^[+-]/, '').split('.');
  const amount = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0').slice(0, 2));
  return raw.startsWith('-') ? -amount : amount;
}

function exactMoney(value, currency) {
  const absolute = value < 0n ? -value : value;
  return `${currency} ${value < 0n ? '−' : ''}${(absolute / 100n).toLocaleString('en-MY')}.${String(absolute % 100n).padStart(2, '0')}`;
}

function CashTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return <div className="space-y-1 rounded-xl border border-border bg-popover p-3 text-xs text-popover-foreground shadow-card">
    <p className="font-semibold">{row.date}</p>
    <p className="financial-value">Cash in: {exactMoney(cents(row.exactIn), currency)}</p>
    <p className="financial-value">Cash out: {exactMoney(cents(row.exactOut), currency)}</p>
  </div>;
}

export default function CashFlowChart({ report, currency }) {
  if (!report) return null;
  const rows = (report.cashFlow || []).filter((row) => row.currency === currency);
  const data = rows.map((row) => ({ ...row, exactIn: row.cashIn, exactOut: row.cashOut, cashIn: Number(row.cashIn), cashOut: Number(row.cashOut) }));
  const totalIn = rows.reduce((sum, row) => sum + cents(row.cashIn), 0n);
  const totalOut = rows.reduce((sum, row) => sum + cents(row.cashOut), 0n);
  const hasActivity = rows.some((row) => cents(row.cashIn) !== 0n || cents(row.cashOut) !== 0n);

  return <section aria-label="Recorded cash movements" data-testid="cash-flow-chart" className="finance-cash-panel flex flex-col rounded-2xl border border-border bg-card p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-base font-semibold">Cash in and out</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Money received and paid in the selected period.</p>
      </div>
      <span className="rounded-md border border-border bg-muted/40 px-2 py-1 text-[10px] font-semibold tracking-wider text-muted-foreground">{currency}</span>
    </div>

    <div className="mt-5 grid grid-cols-2 gap-3 border-b border-border/70 pb-4" aria-label="Exact cash totals">
      <div className="min-w-0" data-testid="cash-flow-cash-in">
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><span aria-hidden="true" className="w-6 shrink-0 border-t-2 border-primary" />Cash in</p>
        <p className="finance-cash-value mt-1.5">{exactMoney(totalIn, currency)}</p>
      </div>
      <div className="min-w-0" data-testid="cash-flow-cash-out">
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><span aria-hidden="true" className="w-6 shrink-0 border-t-2 border-dashed" style={{ borderColor: CHART_COLORS.slate }} />Cash out</p>
        <p className="finance-cash-value mt-1.5">{exactMoney(totalOut, currency)}</p>
      </div>
    </div>

    {hasActivity ? <div className="mt-3 h-52 min-w-0" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 12, right: 10, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={CHART_COLORS.slate} strokeOpacity={0.15} strokeDasharray="3 3" />
          <XAxis dataKey="date" axisLine={false} tickLine={false} tickMargin={10} tick={{ fill: CHART_COLORS.slate, fontSize: 10 }} tickFormatter={(date) => date.slice(5)} minTickGap={28} />
          <YAxis axisLine={false} tickLine={false} tickMargin={8} tick={{ fill: CHART_COLORS.slate, fontSize: 10 }} width={48} tickFormatter={(value) => new Intl.NumberFormat('en-MY', { notation: 'compact' }).format(value)} />
          <Tooltip content={<CashTooltip currency={currency} />} />
          <Line name="Cash in" dataKey="cashIn" stroke={CHART_COLORS.primary} strokeWidth={2.5} isAnimationActive={false} dot={{ r: 3, strokeWidth: 2 }} activeDot={{ r: 5 }} />
          <Line name="Cash out" dataKey="cashOut" stroke={CHART_COLORS.slate} strokeWidth={2} strokeDasharray="6 4" isAnimationActive={false} dot={{ r: 3, strokeWidth: 2, strokeDasharray: 'none' }} activeDot={{ r: 5, strokeDasharray: 'none' }} />
        </LineChart>
      </ResponsiveContainer>
    </div> : <div data-testid="cash-flow-empty" className="flex min-h-48 flex-1 flex-col items-center justify-center gap-2 px-3 py-8 text-center">
      <span className="mb-1 rounded-xl bg-primary/5 p-3 text-primary"><ArrowLeftRight className="h-5 w-5" aria-hidden="true" /></span>
      <p className="text-sm font-medium">No cash movements recorded for this period.</p>
      <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">Received and paid amounts will appear here when recorded.</p>
    </div>}

    <div className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-3">
      <p className="text-[11px] leading-relaxed text-muted-foreground">Transfers between company accounts cancel out.</p>
      {rows.length > 0 && <details className="w-full text-xs">
        <summary className="cursor-pointer py-1 font-medium text-primary">Exact daily values</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left">
            <caption className="sr-only">Cash movements by date in {currency}</caption>
            <thead><tr className="border-b border-border"><th className="py-2">Date</th><th className="py-2 pl-3 text-right">Cash in</th><th className="py-2 pl-3 text-right">Cash out</th></tr></thead>
            <tbody>{rows.map((row) => <tr key={row.date} className="border-b border-border last:border-0"><th scope="row" className="whitespace-nowrap py-2 font-normal">{row.date}</th><td className="financial-value py-2 pl-3 text-right">{exactMoney(cents(row.cashIn), currency)}</td><td className="financial-value py-2 pl-3 text-right">{exactMoney(cents(row.cashOut), currency)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>}
    </div>
  </section>;
}
