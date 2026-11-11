import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { applicationAPI } from '../../api/endpoints';
import { toast } from '../ui/toast';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '../ui/dialog';
import ErrorState from '../common/ErrorState';

// Administrators can remove a workflow file (offer letter, EMGS or eVAL approval, eVisa). The stage that depended on it steps back
// to waiting for it, so the dialog says that before anything happens; the file's history is retained by the server.
export default function WorkflowFileDelete({ applicationId, kind, label, onDeleted }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const remove = async () => {
    setBusy(true);
    setError('');
    try {
      await applicationAPI.deleteWorkflowDocument(applicationId, kind);
      toast.success(`${label} deleted`);
      setOpen(false);
      await onDeleted?.();
    } catch (failure) {
      setError(failure.response?.data?.message || `${label} could not be deleted. Nothing was changed.`);
    } finally {
      setBusy(false);
    }
  };
  return <Dialog open={open} onOpenChange={(next) => { if (!busy) { setOpen(next); setError(''); } }}>
    <DialogTrigger asChild><Button variant="ghost" size="sm" className="h-8 gap-1.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Delete<span className="sr-only"> {label}</span></Button></DialogTrigger>
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>Delete {label}?</DialogTitle>
        <DialogDescription>The file is removed from this application and the step that depended on it waits for a new one. The server keeps the record that it existed.</DialogDescription>
      </DialogHeader>
      {error && <ErrorState compact title={error} />}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Keep file</Button>
        <Button variant="destructive" onClick={remove} loading={busy} loadingText="Deleting…">Delete file</Button>
      </div>
    </DialogContent>
  </Dialog>;
}
