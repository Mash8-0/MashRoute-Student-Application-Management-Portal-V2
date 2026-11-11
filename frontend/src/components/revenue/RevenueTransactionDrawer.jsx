import { LoadingState } from "../ui/loading";
import { useEffect, useState } from 'react';
import { Loader2, X, History } from 'lucide-react';
import { revenueAPI } from '../../api/endpoints';
import { Button } from '../ui/button';
import { toast } from '../ui/toast';
import { money, label } from '../../lib/revenue';
import FinanceApprovalRequest, { needsSecondApproval } from '../workspace/FinanceApprovalRequest';
import { useModal } from '../../hooks/useModal';

function Row({ label: text, value, strong, tone }) {
  return (
    <div className="flex items-center justify-between border-b border-border/60 py-2 text-sm last:border-0">
      <span className="text-muted-foreground">{text}</span>
      <span className={`font-medium ${strong ? 'text-base font-bold' : ''} ${tone || ''}`}>{value ?? '—'}</span>
    </div>
  );
}

export default function RevenueTransactionDrawer({ id, isAdmin, onClose, onChanged }) {
  const modal = useModal({ onClose, label: 'Revenue transaction' });
  const [entry, setEntry] = useState(null);
  const [loading, setLoading] = useState(true);
  const [adjusting, setAdjusting] = useState(false);
  const [refundAmount, setRefundAmount] = useState('');
  const [approvalRequest, setApprovalRequest] = useState(null);

  const load = () => { setLoading(true); revenueAPI.entry(id).then((res) => setEntry(res.data.data)).catch(() => toast.error('Unable to load revenue detail')).finally(() => setLoading(false)); };
  useEffect(load, [id]);

  const submitRefund = async () => {
    if (!refundAmount) return;
    setAdjusting(true);
    try {
      await revenueAPI.adjust(id, { refundAmount, reason: 'Refund recorded from transaction detail' });
      toast.success('Refund recorded');
      setRefundAmount('');
      load();
      await onChanged?.();
    } catch (err) {
      if (needsSecondApproval(err)) setApprovalRequest({ kind: 'ADJUST_LEGACY_REVENUE', payload: { revenueEntryId: id, input: { refundAmount, reason: 'Refund recorded from transaction detail' } }, label: `Adjust recorded revenue · ${money(refundAmount, entry?.currency)}` });
      else toast.error(err.response?.data?.message || 'Could not record refund');
    } finally {
      setAdjusting(false);
    }
  };

  return (
    <div {...modal} className="fixed inset-0 z-[90] flex justify-end bg-black/60 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-md flex-col overflow-auto border-l border-border bg-background shadow-2xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-border bg-background/95 px-5 py-4">
          <p className="font-semibold">Transaction Detail</p>
          <Button variant="ghost" size="sm" aria-label="Close panel" onClick={onClose}><X className="h-4 w-4" /></Button>
        </div>
        {loading ? (
          <LoadingState label="Loading transaction…" variant="form" className="p-5" />
        ) : !entry ? (
          <div role="alert" className="space-y-3 p-5"><p className="text-sm text-muted-foreground">This transaction could not be loaded. Close this panel and try again.</p><Button variant="outline" onClick={onClose}>Close panel</Button></div>
        ) : (
          <div className="space-y-5 p-5">
            {approvalRequest && <FinanceApprovalRequest key={JSON.stringify(approvalRequest)} request={approvalRequest} onClose={() => setApprovalRequest(null)} />}
            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Student Information</p>
              <Row label="Student" value={entry.student?.fullName} strong />
              <Row label="Passport" value={entry.student?.passportNumber} />
              <Row label="University" value={entry.university?.name} />
            </div>

            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Payment Information</p>
              <Row label="Payment Category" value={label(entry.paymentCategory)} />
              <Row label="Payment Date" value={new Date(entry.paymentDate).toLocaleDateString()} />
              <Row label="Amount Received" value={money(entry.amountReceived, entry.currency)} strong />
              <Row label="Status" value={label(entry.status)} />
            </div>

            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Revenue Breakdown</p>
              {isAdmin && <Row label="University / External Payable" value={money(entry.universityPayable, entry.currency)} />}
              {isAdmin && <Row label="Other Direct Cost" value={money(entry.directCost, entry.currency)} />}
              <Row label="Gross Revenue" value={money(entry.grossRevenue, entry.currency)} tone="text-primary" strong />
              {entry.agent && <Row label={`Agent Commission (${entry.agent.name})`} value={money(entry.agentCommission, entry.currency)} tone="text-amber-600" />}
              {entry.staff && <Row label={`Staff Incentive (${entry.staff.name})`} value={money(entry.staffIncentive, entry.currency)} tone="text-amber-600" />}
              {isAdmin && <Row label="Other Expenses" value={money(entry.otherExpense, entry.currency)} />}
              {isAdmin && <Row label="Refund / Adjustment" value={money(entry.refundAmount, entry.currency)} />}
              {isAdmin && <Row label="Net Company Revenue" value={money(entry.netRevenue, entry.currency)} tone="text-emerald-600" strong />}
            </div>

            {isAdmin && (
              <div>
                <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Record Refund / Adjustment</p>
                <div className="flex gap-2">
                  <input type="number" min="0" step="0.01" className="h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm" placeholder="Refund amount" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} />
                  <Button size="sm" disabled={!refundAmount || adjusting} onClick={submitRefund}>{adjusting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Record</Button>
                </div>
              </div>
            )}

            {isAdmin && entry.auditHistory?.length > 0 && (
              <div>
                <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground"><History className="h-3.5 w-3.5" /> Audit History</p>
                <div className="space-y-2">
                  {entry.auditHistory.map((log) => (
                    <div key={log.id} className="rounded-lg border border-border bg-muted/20 p-2.5 text-xs">
                      <div className="flex justify-between font-medium"><span>{label(log.action)}</span><span className="text-muted-foreground">{new Date(log.createdAt).toLocaleString()}</span></div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
