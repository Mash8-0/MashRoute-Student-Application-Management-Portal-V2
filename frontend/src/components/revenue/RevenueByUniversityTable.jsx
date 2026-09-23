import { useEffect, useState } from 'react';
import { Loader2, Landmark } from 'lucide-react';
import { revenueAPI } from '../../api/endpoints';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { money } from '../../lib/revenue';

export default function RevenueByUniversityTable({ filters }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    revenueAPI.byUniversity(filters).then((res) => setRows(res.data.data || [])).catch(() => setRows([])).finally(() => setLoading(false));
  }, [filters]);

  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2 text-sm"><Landmark className="h-4 w-4 text-primary" /> Revenue by University</CardTitle></CardHeader>
      <CardContent className="p-0">
        {loading ? (
          <div className="flex h-32 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
        ) : !rows.length ? (
          <div className="p-6 text-center text-sm text-muted-foreground">No revenue recorded yet. Revenue by university will appear here once payments are confirmed.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-border text-left text-[11px] uppercase text-muted-foreground">
                <th className="px-4 py-2 font-medium">University</th>
                <th className="px-4 py-2 text-right font-medium">Students</th>
                <th className="px-4 py-2 text-right font-medium">Collected</th>
                <th className="px-4 py-2 text-right font-medium">Gross Revenue</th>
                <th className="px-4 py-2 text-right font-medium">Commission</th>
                <th className="px-4 py-2 text-right font-medium">Net Revenue</th>
              </tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.universityId} className="border-b border-border/60 last:border-0 hover:bg-muted/30">
                    <td className="px-4 py-2.5 font-medium">{row.universityName}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{row.students}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{money(row.totalCollected)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-primary">{money(row.grossRevenue)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-amber-600 dark:text-amber-400">{money(row.commission)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-emerald-600">{money(row.netRevenue)}</td>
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
