import { AlertCircle } from 'lucide-react';
import { Button } from '../ui/button';
import { cn } from '../../lib/utils';

// A failed load is announced, says what happened in words, keeps any earlier figures visible when told to, and offers Retry.
export default function ErrorState({ title = 'This could not be loaded', message, onRetry, retryLabel = 'Retry', retrying = false, compact = false, className }) {
  return <div role="alert" data-testid="error-state" className={cn('flex gap-3 rounded-xl border border-red-500/40 bg-red-500/5 text-sm', compact ? 'items-center justify-between px-4 py-3' : 'flex-col items-center px-6 py-10 text-center', className)}>
    <div className={cn('min-w-0', !compact && 'flex flex-col items-center gap-2')}>
      <p className="flex items-center gap-2 font-medium text-red-700 dark:text-red-300"><AlertCircle size={16} aria-hidden="true" />{title}</p>
      {message && <p className="mt-1 max-w-md text-xs leading-5 text-muted-foreground">{message}</p>}
    </div>
    {onRetry && <Button variant="outline" size="sm" onClick={onRetry} loading={retrying} loadingText="Retrying…">{retryLabel}</Button>}
  </div>;
}
