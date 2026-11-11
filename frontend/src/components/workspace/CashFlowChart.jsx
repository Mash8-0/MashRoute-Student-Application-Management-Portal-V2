import { Line, LineChart, ResponsiveContainer, CartesianGrid, XAxis, YAxis, Tooltip } from 'recharts';
import { CHART_COLORS } from '../../lib/chartTheme';

function cents(value) {
  const [whole, fraction = ''] = String(value || '0').split('.');
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0').slice(0, 2));
}

function exactMoney(value, currency) {
  return `${currency} ${(value / 100n).toLocaleString('en-MY')}.${String(value % 100n).padStart(2, '0')}`;
}

function CashTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return <div className="space-y-1 rounded-lg border border-border bg-popover p-3 text-xs text-popover-foreground shadow-card">
    <p className="font-semibold">{row.date}</p>
    <p>Cash in: {exactMoney(cents(row.exactIn), currency)}</p>
    <p>Cash out: {exactMoney(cents(row.exactOut), currency)}</p>
  </div>;
}

export default function CashFlowChart({ report, currency }) {
  if (!report) return null;
  const rows = (report.cashFlow || []).filter((row) => row.currency === currency);
  const data = rows.map((row) => ({ ...row, exactIn: row.cashIn, exactOut: row.cashOut, cashIn: Number(row.cashIn), cashOut: Number(row.cashOut) }));
  const totalIn = rows.reduce((sum, row) => sum + cents(row.cashIn), 0n);
  const totalOut = rows.reduce((sum, row) => sum + cents(row.cashOut), 0n);
  return <section aria-label="Recorded cash movements" className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5">
    <div><h3 className="font-semibold">Cash in and out</h3><p className="mt-1 text-xs text-muted-foreground">Recorded movements in the selected period · {currency} · transfers between company accounts cancel out.</p></div>
    <div className="flex flex-wrap gap-x-8 gap-y-3 text-sm" aria-label="Exact cash totals">
      <p className="financial-value flex flex-wrap items-center gap-2"><span aria-hidden="true" className="w-7 border-t-2 border-primary" />Cash in <strong>{exactMoney(totalIn, currency)}</strong></p>
      <p className="financial-value flex flex-wrap items-center gap-2"><span aria-hidden="true" className="w-7 border-t-2 border-dashed" style={{ borderColor: CHART_COLORS.slate }} />Cash out <strong>{exactMoney(totalOut, currency)}</strong></p>
    </div>
    {data.length ? <>
      <div className="h-56" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={CHART_COLORS.slate} strokeOpacity={0.15} strokeDasharray="3 3" />
            <XAxis dataKey="date" tick={{ fill: CHART_COLORS.slate, fontSize: 11 }} tickFormatter={(date) => date.slice(5)} minTickGap={28} />
            <YAxis tick={{ fill: CHART_COLORS.slate, fontSize: 11 }} width={65} tickFormatter={(value) => new Intl.NumberFormat('en-MY', { notation: 'compact' }).format(value)} />
            <Tooltip content={<CashTooltip currency={currency} />} />
            <Line name="Cash in" dataKey="cashIn" stroke={CHART_COLORS.primary} strokeWidth={2} isAnimationActive={false} dot={{ r: 3 }} />
            <Line name="Cash out" dataKey="cashOut" stroke={CHART_COLORS.slate} strokeWidth={2} strokeDasharray="6 4" isAnimationActive={false} dot={{ r: 3 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="text-xs"><summary className="cursor-pointer font-medium text-primary">Exact daily values</summary><div className="mt-3 overflow-x-auto"><table className="w-full text-left"><caption className="sr-only">Cash movements by date in {currency}</caption><thead><tr className="border-b border-border"><th className="py-2">Date</th><th className="py-2 text-right">Cash in</th><th className="py-2 text-right">Cash out</th></tr></thead><tbody>{rows.map((row) => <tr key={row.date} className="border-b border-border last:border-0"><th scope="row" className="py-2 font-normal">{row.date}</th><td className="financial-value py-2 text-right">{exactMoney(cents(row.cashIn), currency)}</td><td className="financial-value py-2 text-right">{exactMoney(cents(row.cashOut), currency)}</td></tr>)}</tbody></table></div></details>
    </> : <p className="py-6 text-center text-sm text-muted-foreground">No cash movements recorded for this period.</p>}
  </section>;
}
