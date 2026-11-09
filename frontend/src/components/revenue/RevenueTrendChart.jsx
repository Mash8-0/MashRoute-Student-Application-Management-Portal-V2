import { useReducedMotion } from "framer-motion";
import { LoadingState } from "../ui/loading";
import { useEffect, useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Loader2, TrendingUp } from 'lucide-react';
import { revenueAPI } from '../../api/endpoints';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { money } from '../../lib/revenue';

const GRANULARITIES = [
  { value: 'DAILY', label: 'Daily' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly' },
];

export default function RevenueTrendChart({ filters }) {
  const reducedMotion = useReducedMotion();
  const [granularity, setGranularity] = useState('DAILY');
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    revenueAPI.trend({ ...filters, granularity }).then((res) => setData(res.data.data || [])).catch(() => setData([])).finally(() => setLoading(false));
  }, [filters, granularity]);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2 text-sm"><TrendingUp className="h-4 w-4 text-primary" /> Revenue Trend</CardTitle>
        <div className="flex gap-1 rounded-md border border-border p-0.5">
          {GRANULARITIES.map((g) => (
            <button key={g.value} onClick={() => setGranularity(g.value)} className={`rounded px-2 py-1 text-[11px] font-medium ${granularity === g.value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>{g.label}</button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <LoadingState label="Loading revenue trend…" variant="chart" />
        ) : !data.length ? (
          <div className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">No revenue recorded yet for this period.</div>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={data}>
              <defs>
                <linearGradient id="grossGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="netGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="period" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
              <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v} />
              <Tooltip formatter={(value) => money(value)} contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Area isAnimationActive={!reducedMotion} animationDuration={450} type="monotone" dataKey="grossRevenue" name="Gross Revenue" stroke="hsl(var(--primary))" fill="url(#grossGradient)" strokeWidth={2} />
              <Area isAnimationActive={!reducedMotion} animationDuration={450} type="monotone" dataKey="netRevenue" name="Net Revenue" stroke="#10b981" fill="url(#netGradient)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}
