import { FileCheck2 } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { LoadingState } from '../../components/ui/loading';

// States every queue needs: loading (first load of a selection), error with retry, and a genuinely empty queue.
export function QueueState({ view, children, label = 'Loading commissions…' }) {
  const { workspace, currency, ready } = view;
  if (workspace.loading) return <div className="p-5"><LoadingState label={label} rows={3} /></div>;
  if (workspace.error && !workspace.data) return <div role="alert" className="flex flex-col items-center gap-3 px-6 py-10 text-center" data-testid="queue-error">
    <p className="text-sm font-medium text-red-700 dark:text-red-300">The queue could not be loaded.</p>
    <p className="max-w-sm text-xs leading-5 text-muted-foreground">{workspace.error.message}</p>
    <Button variant="outline" size="sm" onClick={workspace.reload}>Retry</Button>
  </div>;
  if (!ready.length && !view.claims.length) return <div className="flex flex-col items-center gap-2 px-6 py-10 text-center" data-testid="queue-empty">
    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary dark:text-indigo-300"><FileCheck2 size={20} aria-hidden="true" /></span>
    <p className="mt-1 text-sm font-medium">No commissions are ready to claim in {currency}.</p>
    <p className="max-w-md text-xs leading-5 text-muted-foreground">Once commission is earned and its eligibility is verified, the next action appears here.</p>
  </div>;
  return children;
}
