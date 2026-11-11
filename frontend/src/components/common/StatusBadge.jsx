import { AlertCircle, CheckCircle2, CircleDashed, Clock3, Info } from 'lucide-react';
import { cn, formatStatusLabel, getStatusColor, getStatusTone } from '../../lib/utils';

const ICONS = { success: CheckCircle2, warning: Clock3, danger: AlertCircle, neutral: CircleDashed, info: Info };

export default function StatusBadge({ status, className, label, icon = true }) {
  const Icon = ICONS[getStatusTone(status)];
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', getStatusColor(status), className)}>
      {icon && <Icon size={12} aria-hidden="true" />}
      {label || formatStatusLabel(status)}
    </span>
  );
}
