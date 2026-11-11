import { CheckCircle2, ChevronDown } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { cn } from '../../lib/utils';
import { TODAY } from '../data/ledger.js';
import CommissionPanel from './CommissionPanel';
import Expandable from './Expandable';
import { Amount } from './Money';
import StatusPill from './StatusPill';
import { daysSince, summarize } from './commission';
import { plural, shortDate } from './format';

// One commission that can be claimed now. The row always carries what identifies it (student, application, type,
// university), the amount (right-aligned, tabular) and the next action; everything else lives in the expandable panel.
//  variant "a": university on the row; the reason is inside the panel.
//  variant "b": the university is the group heading, so the row spends its space on why it is ready.
// Wide screens put the actions in the right-hand column under the amount; phones stack them under the details.
export default function CommissionRow({ item, contract, variant, open, onToggle, onCreateClaim, onOpenApplication }) {
  const summary = summarize(item, contract);
  const label = `${item.applicationReference} · ${item.componentLabel}`;
  const days = daysSince(item.eligibleOn, TODAY);
  const panelId = `commission-${item.componentId}`;
  const sr = <span className="sr-only"> for {item.applicationReference}</span>;

  return <li data-testid="ready-claim-row" data-component-id={item.componentId} className="border-b border-border last:border-b-0">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 px-4 py-4 sm:px-5">
      <p className="min-w-0 break-words text-sm font-semibold leading-5">
        <span lang={item.studentLatinName ? 'bn' : undefined}>{item.studentName}</span>
        {item.studentLatinName && <span className="font-normal text-muted-foreground"> · {item.studentLatinName}</span>}
      </p>
      <p className="text-right text-sm font-semibold tabular-nums" data-testid="row-amount"><Amount value={item.amount} currency={item.currency} /></p>

      <div className="col-span-2 min-w-0 space-y-1 text-xs text-muted-foreground sm:col-span-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <a href={`#/applications/${item.applicationId}`} data-focus-key={`row:${item.componentId}`}
            onClick={(event) => { event.preventDefault(); onOpenApplication(`row:${item.componentId}`); }}
            className="rounded font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-indigo-300">{item.applicationReference}</a>
          <span aria-hidden="true" className="max-sm:hidden">·</span>
          <span className="min-w-0 max-sm:basis-full sm:contents"><span className="break-words">{item.componentLabel}</span></span>
          {summary.partial && <StatusPill tone="warning">Partial</StatusPill>}
        </p>
        {variant === 'a' && <p className="break-words">{item.universityName}</p>}
        {variant === 'b' && <p className="break-words max-sm:hidden">{item.program} · {item.intake}</p>}
        {variant === 'b' && <p className="flex gap-1.5 pt-1 text-xs leading-5 text-emerald-700 dark:text-emerald-300"><CheckCircle2 size={14} className="mt-0.5 shrink-0" aria-hidden="true" /><span className="max-sm:line-clamp-2"><span className="font-semibold">Ready:</span> {item.reason}</span></p>}
        <p data-testid="eligible-since">Eligible since {shortDate(item.eligibleOn)} · {plural(days, 'day')}</p>
      </div>

      <div className="col-span-2 flex flex-wrap items-center gap-1.5 sm:col-span-1 sm:col-start-2 sm:row-start-2 sm:justify-end sm:self-start">
        <Button size="sm" variant="outline" onClick={onCreateClaim}>Create claim{sr}</Button>
        <Button size="sm" variant="ghost" aria-expanded={open} aria-controls={panelId} onClick={onToggle} className="text-primary dark:text-indigo-300">
          Details{sr}<ChevronDown size={14} aria-hidden="true" className={cn('transition-transform duration-200 motion-reduce:transition-none', open && 'rotate-180')} />
        </Button>
      </div>
    </div>
    <Expandable open={open} id={panelId} label={`Details for ${label}`}>
      <CommissionPanel item={item} contract={contract} label={label} showReason={variant === 'a'} focusKey={`panel:${item.componentId}`} onOpenApplication={() => onOpenApplication(`panel:${item.componentId}`)} />
    </Expandable>
  </li>;
}
