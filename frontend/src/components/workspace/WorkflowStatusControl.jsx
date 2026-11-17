import { useEffect, useState } from 'react';
import { ArrowRightLeft, CheckCircle2 } from 'lucide-react';
import api from '../../api/axios';
import { currentWorkflowStage, WORKFLOW_OPTIONS } from '../../lib/applicationFlow';
import { Button } from '../ui/button';
import { toast } from '../ui/toast';

export default function WorkflowStatusControl({ application, setStatus, onChanged, onCancel, onSaved }) {
  const current = currentWorkflowStage(application);
  const [selected, setSelected] = useState(current);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => { setSelected(current); }, [current, application.id, application.admissionVersion]);
  const save = async event => {
    event.preventDefault();
    if (saving || selected === current) return;
    setSaving(true); setError(''); setNotice('');
    try {
      // Stage advance must only happen AFTER a successful API save (no optimistic update).
      await api.post(`/workspace/applications/${application.id}/workflow-stage`, { stage: selected, version: application.admissionVersion });
      if (typeof setStatus === 'function') {
        setStatus(selected);
      }
      await onChanged?.();
      const message = `Current step updated to ${WORKFLOW_OPTIONS.find(([value]) => value === selected)?.[1] || selected}.`;
      setNotice(message);
      onSaved?.(message);
    } catch (err) {
      if (err.response?.data?.code === 'STALE_VERSION') await onChanged?.().catch(() => {});
      const errorMessage = err.response?.data?.message || 'The step could not be updated. Please try again.';
      setError(errorMessage);
      toast.error(errorMessage);
      // Keep current status if API fails
      setSelected(current);
    } finally { setSaving(false); }
  };
  return <section className="workflow-status-control" aria-label="Admin status control">
    <form onSubmit={save}>
      <div className="workflow-status-label"><ArrowRightLeft size={19} /><div><label htmlFor="application-workflow-status">Update status</label><p id="workflow-status-help">Move to any step, forward or back. Documents and payments stay saved.</p></div></div>
      <select id="application-workflow-status" aria-describedby="workflow-status-help" value={selected} disabled={saving} onChange={event => { setSelected(event.target.value); setError(''); setNotice(''); }}>
        {['Application', 'EMGS & arrival', 'Other statuses'].map(group => <optgroup key={group} label={group}>{WORKFLOW_OPTIONS.filter(option => option[2] === group).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</optgroup>)}
      </select>
      <Button type="submit" loading={saving} loadingText="Updating…" disabled={selected === current}>Update status</Button>
      {onCancel && <Button type="button" variant="ghost" disabled={saving} onClick={onCancel}>Cancel</Button>}
    </form>
    {error && <p className="workflow-status-error" role="alert">{error}</p>}
    {notice && <p className="workflow-status-notice" role="status"><CheckCircle2 size={15} />{notice}</p>}
  </section>;
}
