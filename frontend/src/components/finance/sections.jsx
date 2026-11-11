import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import StatusBadge from '../common/StatusBadge';
import EmptyState from '../common/EmptyState';
import Expandable from '../ui/Expandable';
import { cn } from '../../lib/utils';

// Shared building blocks for the Finance sections that list records (commission schedule, claims, expenses, accounts, receipts).
// One section heading style, one record row (title and meta on the left, exact amount and status on the right, actions below),
// and one disclosure for the detail a row keeps out of the way until asked for.

export function Section({ title, description, actions, children, className }) {
  const id = useId();
  return <section aria-labelledby={id} className={cn('space-y-3', className)}>
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h3 id={id} className="text-base font-semibold">{title}</h3>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
    {children}
  </section>;
}

export function LedgerRow({ title, meta, amount, status, statusLabel, note, actions, children }) {
  return <article className="rounded-xl border border-border bg-card p-4 shadow-card">
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h4 className="break-words text-sm font-semibold">{title}</h4>
        {meta && <p className="mt-0.5 break-words text-xs text-muted-foreground">{meta}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        {amount != null && <span className="financial-value text-sm font-semibold">{amount}</span>}
        {status && <StatusBadge status={status} label={statusLabel} />}
      </div>
    </div>
    {note && <p className="mt-2 text-xs text-muted-foreground">{note}</p>}
    {children}
    {actions && <div className="mt-3 flex flex-wrap items-center gap-2">{actions}</div>}
  </article>;
}

export function Disclosure({ label, children, className }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return <div className={className}>
    <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((value) => !value)}
      className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-md text-xs font-medium text-primary outline-none transition-colors hover:underline focus-visible:ring-2 focus-visible:ring-ring dark:text-indigo-300">
      <ChevronDown size={14} aria-hidden="true" className={cn('transition-transform duration-200 motion-reduce:transition-none', open && 'rotate-180')} />{label}
    </button>
    <Expandable open={open} id={id} label={label}><div className="pt-2">{children}</div></Expandable>
  </div>;
}

export const Empty = ({ title, description, action }) => <EmptyState className="rounded-xl border border-dashed border-border bg-card/40 py-10" title={title} description={description} action={action} />;
