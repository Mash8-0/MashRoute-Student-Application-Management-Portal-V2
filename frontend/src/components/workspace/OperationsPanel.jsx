import { useState } from 'react';
import api from '../../api/axios';
import { Button } from '../ui/button';

export default function OperationsPanel({ application, onSaved }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirm = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      await api.post(`/workspace/applications/${application.id}/registration`, {});
      await onSaved?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Registration could not be confirmed.');
    } finally { setBusy(false); }
  };
  return <details>
    <summary className="cursor-pointer font-medium">University registration</summary>
    <div className="mt-3 space-y-3 rounded border p-4">
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {application.registrationRecord ? <p className="text-sm">Registration confirmed{application.registrationRecord.reference ? ` · ${application.registrationRecord.reference}` : ''}.</p> : <><p className="text-sm text-muted-foreground">Confirm once the student has registered with the university.</p><Button loading={busy} loadingText="Saving…" onClick={confirm}>Confirm registration</Button></>}
    </div>
  </details>;
}
