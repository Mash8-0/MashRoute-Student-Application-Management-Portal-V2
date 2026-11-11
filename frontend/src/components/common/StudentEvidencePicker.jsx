import { useCallback } from 'react';
import { documentAPI } from '../../api/endpoints';
import { useAuthStore } from '../../store/authStore';
import { useScopedQuery } from '../../hooks/useScopedQuery';
import { Button } from '../ui/button';
import { LoadingState } from '../ui/loading';

export default function StudentEvidencePicker({ studentId, value, onChange, label = 'Evidence', placeholder = 'Choose evidence' }) {
  const user = useAuthStore(s => s.user);
  const fetchDocuments = useCallback(async signal => {
    const result = await documentAPI.list(studentId, undefined, { signal });
    return result.data.data.filter(document => document.isActive !== false);
  }, [studentId]);
  const { data: documents, loading, error, reload } = useScopedQuery(
    JSON.stringify([user?.id, user?.tenantId, studentId]), fetchDocuments, { enabled: !!studentId },
  );
  return (
    <div className="space-y-2 text-sm">
      <label className="block space-y-1.5">
        <span>{label}</span>
        <select
          className="w-full rounded border bg-background p-2"
          value={documents?.some(document => document.id === value) ? value : ''}
          disabled={loading || !!error || !documents?.length}
          onChange={event => onChange(event.target.value)}
        >
          <option value="">{placeholder}</option>
          {documents?.map(document => <option key={document.id} value={document.id}>{document.originalName}</option>)}
        </select>
      </label>
      {!studentId && <p className="text-muted-foreground">Select an application to choose student evidence.</p>}
      {loading && <LoadingState label="Loading evidence…" variant="inline" />}
      {error && <div role="alert" className="space-y-2 text-destructive">
        <p>{error.response?.data?.message || 'Could not load student evidence.'}</p>
        <Button type="button" size="sm" variant="outline" onClick={reload}>Retry evidence</Button>
      </div>}
      {studentId && !loading && !error && documents?.length === 0 && <p className="text-muted-foreground">No student evidence is available yet.</p>}
    </div>
  );
}
