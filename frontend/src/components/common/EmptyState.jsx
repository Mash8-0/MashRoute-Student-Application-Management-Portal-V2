import { Inbox } from 'lucide-react';
import { cn } from '../../lib/utils';

// "Nothing here yet" and "nothing matches" are different situations: say which one, and offer the next step.
export default function EmptyState({ icon: Icon = Inbox, title, description, action, className }) {
  return <div data-testid="empty-state" className={cn('flex flex-col items-center gap-2 px-6 py-12 text-center', className)}>
    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary dark:text-indigo-300"><Icon size={20} aria-hidden="true" /></span>
    <p className="mt-1 text-sm font-medium">{title}</p>
    {description && <p className="max-w-md text-xs leading-5 text-muted-foreground">{description}</p>}
    {action && <div className="mt-2">{action}</div>}
  </div>;
}
