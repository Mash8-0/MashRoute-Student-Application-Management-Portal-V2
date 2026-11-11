import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { revenueAPI, universityAPI, agentAPI, userAPI } from '../../api/endpoints';
import { Button } from '../ui/button';
import { toast } from '../ui/toast';
import { money, PAYMENT_CATEGORIES, COMPANY_REVENUE_CATEGORIES, label } from '../../lib/revenue';
import FinanceApprovalRequest, { needsSecondApproval } from '../workspace/FinanceApprovalRequest';
import { useModal } from '../../hooks/useModal';

const input = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const field = (labelText, children) => <label className="text-xs"><span className="mb-1 block font-medium text-muted-foreground">{labelText}</span>{children}</label>;

// The one place a Tenant Admin confirms how a verified/paid transaction splits
// into company revenue vs. money owed to the university vs. agent/staff earnings.
// Used both right after Mark Paid / Verify (mode="confirm") and retroactively
// for already-verified transactions that don't have a breakdown yet (mode="record").
export default function PaymentRevenueBreakdownModal({ sourceType, sourceId, studentName, invoiceLabel, defaultAmount, currency = 'MYR', mode = 'record', onClose, onSaved }) {
  const modal = useModal({ onClose, label: 'Payment revenue breakdown' });
  const [saving, setSaving] = useState(false);
  const [approvalRequest, setApprovalRequest] = useState(null);
  const [universities, setUniversities] = useState([]);
  const [agents, setAgents] = useState([]);
  const [staff, setStaff] = useState([]);
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const [form, setForm] = useState({
    amountReceived: defaultAmount != null ? String(defaultAmount) : '',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentCategory: 'OTHER',
    companyRevenueCategory: 'OTHER_INCOME',
    universityPayable: '', directCost: '',
    agentId: '', agentCommission: '',
    staffId: '', staffIncentive: '',
    otherExpense: '', refundAmount: '',
    acknowledgeLoss: false,
  });
  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    universityAPI.list({ limit: 200 }).then((res) => setUniversities(res.data.data || [])).catch(() => {});
    agentAPI.list({ limit: 200, status: 'ACTIVE' }).then((res) => setAgents(res.data.data || [])).catch(() => {});
    userAPI.list({ limit: 200, role: 'STAFF' }).then((res) => setStaff(res.data.data || [])).catch(() => {});
  }, []);

  useEffect(() => {
    setPreviewLoading(true);
    const timer = setTimeout(() => {
      revenueAPI.preview(sourceType, sourceId, {
        amountReceived: form.amountReceived || undefined, universityPayable: form.universityPayable || undefined, directCost: form.directCost || undefined,
        agentId: form.agentId || undefined, agentCommission: form.agentCommission || undefined,
        staffId: form.staffId || undefined, staffIncentive: form.staffIncentive || undefined,
        otherExpense: form.otherExpense || undefined, refundAmount: form.refundAmount || undefined,
      }).then((res) => setPreview(res.data.data)).catch(() => setPreview(null)).finally(() => setPreviewLoading(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [sourceType, sourceId, form.amountReceived, form.universityPayable, form.directCost, form.agentId, form.agentCommission, form.staffId, form.staffIncentive, form.otherExpense, form.refundAmount]);

  const isLoss = preview?.isLoss;
  const canSubmit = !saving && preview && (!isLoss || form.acknowledgeLoss);

  const save = async () => {
    if (!form.amountReceived) return toast.error('Amount received is required');
    setSaving(true);
    const payload = {
      amountReceived: form.amountReceived, paymentDate: form.paymentDate, paymentCategory: form.paymentCategory, companyRevenueCategory: form.companyRevenueCategory,
      universityPayable: form.universityPayable || 0, directCost: form.directCost || 0,
      agentId: form.agentId || null, agentCommission: form.agentCommission === '' ? undefined : form.agentCommission,
      staffId: form.staffId || null, staffIncentive: form.staffIncentive === '' ? undefined : form.staffIncentive,
      otherExpense: form.otherExpense || 0, refundAmount: form.refundAmount || 0, acknowledgeLoss: form.acknowledgeLoss,
    };
    try {
      if (mode === 'confirm-payment') await revenueAPI.confirmPayment(sourceId, payload);
      else await revenueAPI.record(sourceType, sourceId, payload);
      toast.success('Revenue recorded');
      await onSaved?.();
      onClose();
    } catch (err) {
      if (needsSecondApproval(err)) setApprovalRequest({ kind: 'RECORD_LEGACY_REVENUE', payload: { sourceType, sourceId, input: payload }, label: `Record revenue allocation · ${money(payload.amountReceived, currency)}. Payment verification is separate from this posting.` });
      else toast.error(err.response?.data?.message || 'Could not record revenue');
    } finally {
      setSaving(false);
    }
  };

  const suggestedAgentRate = form.agentId && form.agentCommission === '' && preview?.agentCommission;
  const suggestedStaffRate = form.staffId && form.staffIncentive === '' && preview?.staffIncentive;

  return (
    <div {...modal} className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm">
      <div className="max-h-[94vh] w-full max-w-2xl overflow-auto rounded-2xl border border-border bg-background shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-background/95 px-5 py-4">
          <div>
            <p className="font-semibold">Payment Revenue Breakdown</p>
            <p className="text-xs text-muted-foreground">{studentName ? `${studentName} · ` : ''}{invoiceLabel || 'Payment'}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}><X className="h-4 w-4" /></Button>
        </div>

        <div className="space-y-5 p-5">
          {approvalRequest && <FinanceApprovalRequest key={JSON.stringify(approvalRequest)} request={approvalRequest} onClose={() => setApprovalRequest(null)} />}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {field('Amount Received *', <input className={input} type="number" min="0" step="0.01" value={form.amountReceived} onChange={(e) => set('amountReceived', e.target.value)} />)}
            {field('Payment Date', <input className={input} type="date" value={form.paymentDate} onChange={(e) => set('paymentDate', e.target.value)} />)}
            {field('Payment Category', <select className={input} value={form.paymentCategory} onChange={(e) => set('paymentCategory', e.target.value)}>{PAYMENT_CATEGORIES.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select>)}
          </div>

          <div className="grid grid-cols-2 gap-3">
            {field('University / External Payable', <input className={input} type="number" min="0" step="0.01" value={form.universityPayable} onChange={(e) => set('universityPayable', e.target.value)} placeholder="0.00" />)}
            {field('Other Direct Cost', <input className={input} type="number" min="0" step="0.01" value={form.directCost} onChange={(e) => set('directCost', e.target.value)} placeholder="0.00" />)}
          </div>

          <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-sm">
            <span className="text-muted-foreground">Gross Company Revenue</span>
            <p className="text-xl font-bold text-primary">{previewLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : money(preview?.grossRevenue, currency)}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {field('Assigned Agent', <select className={input} value={form.agentId} onChange={(e) => set('agentId', e.target.value)}><option value="">— None —</option>{agents.map((a) => <option key={a.id} value={a.id}>{a.displayName}</option>)}</select>)}
            {field('Agent Commission', <input className={input} type="number" min="0" step="0.01" value={form.agentCommission} onChange={(e) => set('agentCommission', e.target.value)} placeholder={suggestedAgentRate ? `Suggested: ${money(suggestedAgentRate, currency)}` : '0.00'} disabled={!form.agentId} />)}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {field('Assigned Staff', <select className={input} value={form.staffId} onChange={(e) => set('staffId', e.target.value)}><option value="">— None —</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>)}</select>)}
            {field('Staff Incentive', <input className={input} type="number" min="0" step="0.01" value={form.staffIncentive} onChange={(e) => set('staffIncentive', e.target.value)} placeholder={suggestedStaffRate ? `Suggested: ${money(suggestedStaffRate, currency)}` : '0.00'} disabled={!form.staffId} />)}
          </div>

          <div className="grid grid-cols-2 gap-3">
            {field('Other Expenses', <input className={input} type="number" min="0" step="0.01" value={form.otherExpense} onChange={(e) => set('otherExpense', e.target.value)} placeholder="0.00" />)}
            {field('Refund / Adjustment', <input className={input} type="number" min="0" step="0.01" value={form.refundAmount} onChange={(e) => set('refundAmount', e.target.value)} placeholder="0.00" />)}
          </div>

          {field('Company Revenue Category', <select className={input} value={form.companyRevenueCategory} onChange={(e) => set('companyRevenueCategory', e.target.value)}>{COMPANY_REVENUE_CATEGORIES.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select>)}

          <div className={`rounded-lg border px-3 py-2 text-sm ${isLoss ? 'border-destructive/30 bg-destructive/5' : 'border-emerald-500/30 bg-emerald-500/5'}`}>
            <span className="text-muted-foreground">Net Company Revenue</span>
            <p className={`text-xl font-bold ${isLoss ? 'text-destructive' : 'text-emerald-600'}`}>{previewLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : money(preview?.netRevenue, currency)}</p>
          </div>

          {isLoss && (
            <label className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs">
              <input type="checkbox" className="mt-0.5" checked={form.acknowledgeLoss} onChange={(e) => set('acknowledgeLoss', e.target.checked)} />
              <span className="flex items-start gap-1.5"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-destructive" />University payable, costs, commission, or expenses exceed what was received. Confirm this is intentionally recorded as a loss before saving.</span>
            </label>
          )}
        </div>

        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-border bg-background/95 px-5 py-4">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={!canSubmit}>{saving && <Loader2 className="h-4 w-4 animate-spin" />}Save Revenue Breakdown</Button>
        </div>
      </div>
    </div>
  );
}
