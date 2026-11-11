import { useState } from 'react';
import api from '../../api/axios';
import { useAuthStore } from '../../store/authStore';
import { Button } from '../ui/button';

export const needsSecondApproval = error => error.response?.data?.code === 'FINANCE_SECOND_APPROVAL_REQUIRED' ||
  (error.response?.status === 409 && error.response?.data?.message?.includes('Second approval required'));

// This panel is offered only after a source action was rejected by the policy.
// A pending request is separate from execution; uncertain submissions reuse one ID.
export default function FinanceApprovalRequest({ request, onClose, onSubmitted }) {
  const user = useAuthStore(state => state.user);
  const currentScope = `${user?.tenantId}:${user?.id}`;
  const [scope] = useState(currentScope);
  const sourceId = request.payload.transactionId || request.payload.entitlementId || request.payload.sourceId || request.payload.revenueEntryId || request.payload.reference;
  const storageKey = `finance-source-review:${user?.tenantId}:${user?.id}:${request.kind}:${sourceId}`;
  const [job] = useState(() => {
    try {
      const previous = JSON.parse(sessionStorage.getItem(storageKey));
      if (previous?.key && previous.body) return previous;
    } catch { /* An invalid local entry is not an operation. */ }
    return { key: crypto.randomUUID(), label: request.label, body: { kind: request.kind, payload: request.payload } };
  });
  const [busy, setBusy] = useState(false), [uncertain, setUncertain] = useState(() => !!sessionStorage.getItem(storageKey)),
    [error, setError] = useState(''), [submitted, setSubmitted] = useState(false);
  const submit = async () => {
    if (busy || submitted) return;
    setBusy(true); setError('');
    try {
      let committed = false;
      if (uncertain) {
        try { await api.get(`/finance/ledger/operations/${job.key}`); committed = true; }
        catch (failure) { if (failure.response?.status !== 404) throw failure; }
      }
      if (!committed) {
        sessionStorage.setItem(storageKey, JSON.stringify(job));
        await api.post('/finance/ledger/actions/REQUEST_APPROVAL', job.body, { headers: { 'Idempotency-Key': job.key }, timeout: 25000 });
      }
      sessionStorage.removeItem(storageKey); setUncertain(false); setSubmitted(true);
      try { await onSubmitted?.(); } catch { setError('Request submitted; refresh this page to update its view.'); }
    } catch (failure) {
      if (failure.response && failure.response.status < 500) {
        sessionStorage.removeItem(storageKey); setUncertain(false);
        setError(failure.response.data?.message || 'The approval request could not be submitted.');
      } else {
        setUncertain(true);
        setError('Submission is unconfirmed. Check this request before trying again.');
      }
    } finally { setBusy(false); }
  };
  if (scope !== currentScope) return null;
  return <section aria-label="Second approval required" className="space-y-3 rounded-xl border border-warning/40 bg-card p-4 text-sm">
    <h3 className="font-semibold">{submitted ? 'Approval request submitted' : 'Second approval required'}</h3>
    <p>{job.label || 'Previously submitted financial action'}</p>
    <p className="text-muted-foreground">{submitted ? 'Another authorized person must review this request in Finance. The original payment or entitlement has not changed.' : 'This action has not been posted. Submit it to the Finance review queue for another authorized person to approve.'}</p>
    <p className="break-words"><span className="text-muted-foreground">Reason:</span> {job.body.payload.reason || job.body.payload.input?.reason || 'Review the proposed financial posting and its source evidence.'}</p>
    {uncertain && <p className="break-all text-xs">Request reference: {job.key}</p>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    <div className="flex flex-wrap gap-2">
      {!submitted && <Button size="sm" disabled={busy} onClick={submit}>{busy ? 'Checking…' : uncertain ? 'Check approval submission' : 'Submit for second approval'}</Button>}
      <Button size="sm" variant="outline" disabled={busy} onClick={onClose}>{submitted ? 'Close' : 'Cancel'}</Button>
    </div>
  </section>;
}
