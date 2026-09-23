import { useEffect, useState } from 'react';
import { Loader2, Eye, Receipt } from 'lucide-react';
import { revenueAPI } from '../../api/endpoints';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Button } from '../ui/button';
import { money, label } from '../../lib/revenue';

const STATUS_TONE = { CONFIRMED: 'bg-emerald-500/10 text-emerald-600', RECEIVED: 'bg-emerald-500/10 text-emerald-600', PENDING: 'bg-amber-500/10 text-amber-600', PARTIALLY_RECEIVED: 'bg-amber-500/10 text-amber-600', REFUNDED: 'bg-rose-500/10 text-rose-600', CANCELLED: 'bg-muted text-muted-foreground', ADJUSTED: 'bg-blue-500/10 text-blue-600' };

export default function RevenueTransactionTable({ filters, isAdmin, onOpen }) {
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => { setPage(1); }, [filters]);

  useEffect(() => {
    setLoading(true);
    revenueAPI.entries({ ...filters, page, limit: 15 }).then((res) => { setRows(res.data.data || []); setPagination(res.data.pagination); }).catch(() => setRows([])).finally(() => setLoading(false));
  }, [filters, page]);

  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2 text-sm"><Receipt className="h-4 w-4 text-primary" /> Revenue Transactions</CardTitle></CardHeader>
      <CardContent className="p-0">
        {loading ? (
          <div className="flex h-32 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
        ) : !rows.length ? (
          <div className="p-6 text-center text-sm text-muted-foreground">No revenue recorded yet.<br />Revenue information will appear here once a student payment is confirmed.</div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-border text-left text-[11px] uppercase text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Date</th>
                  <th className="px-4 py-2 font-medium">Student</th>
                  <th className="px-4 py-2 font-medium">University</th>
                  <th className="px-4 py-2 font-medium">Payment Type</th>
                  <th className="px-4 py-2 text-right font-medium">Collected</th>
                  {isAdmin && <th className="px-4 py-2 text-right font-medium">Gross Revenue</th>}
                  <th className="px-4 py-2 text-right font-medium">Agent/Staff Earning</th>
                  {isAdmin && <th className="px-4 py-2 text-right font-medium">Net Revenue</th>}
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium" />
                </tr></thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-b border-border/60 last:border-0 hover:bg-muted/30">
                      <td className="px-4 py-2.5 text-xs text-muted-foreground">{new Date(row.revenueDate).toLocaleDateString('en-MY', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                      <td className="px-4 py-2.5 font-medium">{row.student?.fullName || '—'}</td>
                      <td className="px-4 py-2.5">{row.university?.name || '—'}</td>
                      <td className="px-4 py-2.5 text-xs">{label(row.paymentCategory)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{money(row.amountReceived, row.currency)}</td>
                      {isAdmin && <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-primary">{money(row.grossRevenue, row.currency)}</td>}
                      <td className="px-4 py-2.5 text-right tabular-nums text-amber-600 dark:text-amber-400">{money((row.agentCommission ?? 0) || (row.staffIncentive ?? 0) || 0, row.currency)}</td>
                      {isAdmin && <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-emerald-600">{money(row.netRevenue, row.currency)}</td>}
                      <td className="px-4 py-2.5"><span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_TONE[row.status] || 'bg-muted text-muted-foreground'}`}>{label(row.status)}</span></td>
                      <td className="px-4 py-2.5 text-right"><Button variant="ghost" size="sm" onClick={() => onOpen(row)}><Eye className="h-3.5 w-3.5" /> View</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pagination && pagination.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
                <span>Page {pagination.page} of {pagination.totalPages}</span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                  <Button variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
