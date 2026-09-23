import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { revenueAPI } from '../../api/endpoints';
import { money } from '../../lib/revenue';

const METRICS = [
  { key: 'totalCollected', label: 'Total Collected', tone: 'text-foreground' },
  { key: 'grossRevenue', label: 'Gross Revenue', tone: 'text-primary' },
  { key: 'earnings', label: 'Agent / Staff Earnings', tone: 'text-amber-600 dark:text-amber-400' },
  { key: 'netRevenue', label: 'Net Revenue', tone: 'text-emerald-600 dark:text-emerald-400' },
];

// Compact financial summary strip for the Invoices & Payments tab. Replaces the
// old "Total Revenue Collected" banner, which conflated student payments with
// company revenue.
export default function RevenueSummaryStrip() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    revenueAPI.summary({}).then((res) => setSummary(res.data.data)).catch(() => setSummary(null)).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex items-center justify-center rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /></div>;
  if (!summary) return null;

  const earnings = (Number(summary.agentCommission) || 0) + (Number(summary.staffIncentive) || 0);
  const values = { ...summary, earnings };

  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4">
      {METRICS.map(({ key, label, tone }) => (
        <div key={key} className="bg-card px-4 py-3">
          <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
          <p className={`mt-0.5 text-lg font-bold tabular-nums ${tone}`}>{values[key] !== undefined ? money(values[key]) : '—'}</p>
        </div>
      ))}
    </div>
  );
}
