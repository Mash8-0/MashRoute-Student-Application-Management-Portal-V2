import { AlertCircle, CheckCircle2, CircleDashed, Clock3, Info } from 'lucide-react';
import { cn } from '../../lib/utils';

// Emerald = verified / settled / ready, amber = pending / due soon / partial, red = overdue / failed,
// neutral = draft. Every status carries an icon and words, never colour alone.
const TONES = {
  success: ['bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', CheckCircle2],
  warning: ['bg-amber-500/10 text-amber-700 dark:text-amber-300', Clock3],
  danger: ['bg-red-500/10 text-red-700 dark:text-red-300', AlertCircle],
  neutral: ['bg-muted text-slate-600 dark:text-slate-300', CircleDashed],
  info: ['bg-primary/10 text-primary dark:text-indigo-200', Info],
};

export default function StatusPill({ tone = 'neutral', children, className, icon = true }) {
  const [style, Icon] = TONES[tone];
  return <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold', style, className)}>
    {icon && <Icon size={12} aria-hidden="true" />}{children}
  </span>;
}
