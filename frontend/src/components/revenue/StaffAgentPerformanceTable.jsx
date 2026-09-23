import { useEffect, useState } from 'react';
import { Loader2, Users } from 'lucide-react';
import { revenueAPI } from '../../api/endpoints';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { money } from '../../lib/revenue';

export default function StaffAgentPerformanceTable({ filters, onSelect }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    revenueAPI.byEarner(filters).then((res) => setRows(res.data.data || [])).catch(() => setRows([])).finally(() => setLoading(false));
  }, [filters]);

  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2 text-sm"><Users className="h-4 w-4 text-primary" /> Staff &amp; Agent Revenue Performance</CardTitle></CardHeader>
      <CardContent className="p-0">
        {loading ? (
          <div className="flex h-32 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
        ) : !rows.length ? (
          <div className="p-6 text-center text-sm text-muted-foreground">No staff or agent earnings recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-border text-left text-[11px] uppercase text-muted-foreground">
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-4 py-2 font-medium">Role</th>
                <th className="px-4 py-2 text-right font-medium">Students</th>
                <th className="px-4 py-2 text-right font-medium">Revenue Generated</th>
                <th className="px-4 py-2 text-right font-medium">Commission / Incentive</th>
                <th className="px-4 py-2 text-right font-medium">Paid</th>
                <th className="px-4 py-2 text-right font-medium">Pending</th>
                <th className="px-4 py-2 text-right font-medium">Company Net</th>
              </tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={`${row.role}-${row.id}`} onClick={() => onSelect?.(row)} className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-muted/30">
                    <td className="px-4 py-2.5 font-medium">{row.name}</td>
                    <td className="px-4 py-2.5"><span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] text-primary">{row.role}</span></td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{row.students}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-primary">{money(row.revenueGenerated)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-amber-600 dark:text-amber-400">{money(row.commission)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-emerald-600">{money(row.paidEarnings)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">{money(row.pendingEarnings)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-semibold">{money(row.companyNet)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
