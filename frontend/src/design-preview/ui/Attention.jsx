import { useState } from 'react';
import { ArrowDownLeft, CheckCircle2, ChevronDown, Clock3, FileCheck2 } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { cn } from '../../lib/utils';
import { TODAY } from '../data/ledger.js';
import Expandable from './Expandable';
import { Amount } from './Money';
import StatusPill from './StatusPill';
import { financeDate, plural, shortDate, sumAmounts } from './format';

export const CATEGORIES = [
  { key: 'overdue', title: 'Overdue claims', hint: 'Follow up with the university', icon: Clock3, tone: 'text-red-700 bg-red-500/10 dark:text-red-300' },
  { key: 'approvals', title: 'Pending approvals', hint: 'Financial actions awaiting review', icon: FileCheck2, tone: 'text-amber-700 bg-amber-500/10 dark:text-amber-300' },
  { key: 'receipts', title: 'Unmatched receipts', hint: 'University money not yet matched to a claim', icon: ArrowDownLeft, tone: 'text-primary bg-primary/10 dark:text-indigo-200' },
];

// Normalises the three live queues (needsAttention.overdueClaims / pendingApprovals / unmatchedPayments).
export function attentionRecords({ attention }) {
  return {
    overdue: attention.overdue.map((row) => ({ id: row.id, universityId: row.universityId, title: row.reference, amount: row.outstanding, currency: row.currency, tone: 'danger', pill: 'Overdue',
      detail: `${row.universityName} · Due ${shortDate(row.dueDate)} · ${plural(row.daysOverdue, 'day')} overdue`, applicationId: row.applicationIds[0], actions: [{ label: 'Review claim', primary: true }] })),
    approvals: attention.approvals.map((row) => ({ id: row.id, title: row.title, amount: row.amount, currency: row.currency, tone: 'warning', pill: 'Awaiting approval',
      detail: `${row.detail} · ${shortDate(row.requestedAt)}`, actions: [{ label: row.actionLabel, primary: true }] })),
    receipts: attention.receipts.map((row) => ({ id: row.receiptId, universityId: row.universityId, title: row.reference, amount: row.unallocatedAmount, currency: row.currency, tone: 'warning', pill: 'Unallocated',
      detail: `${row.universityName} · received ${shortDate(row.receivedAt)} · ${row.reconciledAt ? 'Bank reconciled' : 'Bank reconciliation pending'}`,
      actions: [{ label: 'Allocate receipt', primary: true }, ...(row.reconciledAt ? [] : [{ label: 'Reconcile receipt' }])] })),
  };
}

export function AttentionItem({ record, onAction, onOpenApplication, highlighted }) {
  return <article data-testid="attention-item" id={`attention-${record.id}`} className={cn('rounded-xl border border-border bg-card p-4', highlighted && 'ring-2 ring-ring')}>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0"><h4 className="break-words text-sm font-semibold">{record.title}</h4><p className="mt-1 break-words text-xs leading-5 text-muted-foreground">{record.detail}</p></div>
      <Amount value={record.amount} currency={record.currency} className="shrink-0 text-sm font-semibold" />
    </div>
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <StatusPill tone={record.tone}>{record.pill}</StatusPill>
      {record.actions.map((action) => <Button key={action.label} size="sm" variant={action.primary ? 'default' : 'outline'} onClick={() => onAction(action.label)}>{action.label}</Button>)}
      {record.applicationId && <Button size="sm" variant="outline" data-focus-key={`attn:${record.id}`} onClick={() => onOpenApplication(record.applicationId, `attn:${record.id}`)}>Open application</Button>}
    </div>
  </article>;
}

// Concept A: the three queues as an inline accordion under the profit summary.
export function AttentionPanel({ view, onAction, onOpenApplication }) {
  const [open, setOpen] = useState(null);
  const records = attentionRecords(view);
  const { currency, attentionCount, asOf, workspace } = view;
  const known = !!workspace.data;
  return <section aria-label="Needs attention" data-testid="attention-panel" className="min-w-0 rounded-2xl border border-border bg-card">
    <header className="flex items-start justify-between gap-3 p-5 pb-3">
      <div><h3 className="text-base font-semibold">Needs attention</h3><p className="mt-1 text-xs text-muted-foreground">Current work in {currency} · not limited by the reporting period</p></div>
      <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold tabular-nums" data-testid="attention-count" aria-label={known ? `${attentionCount} items` : 'Not loaded'}>{known ? attentionCount : '—'}</span>
    </header>
    <ul className="px-2 pb-2">
      {CATEGORIES.map(({ key, title, hint, icon: Icon, tone }) => {
        const rows = records[key], isOpen = open === key;
        return <li key={key}>
          <button type="button" aria-expanded={isOpen} aria-controls={`attention-${key}`} onClick={() => setOpen(isOpen ? null : key)}
            className="flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', known && rows.length ? tone : 'bg-muted text-muted-foreground')}><Icon size={17} aria-hidden="true" /></span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{title}</span><span className="mt-0.5 block text-xs leading-4 text-muted-foreground">{known && rows.length ? <Amount value={sumAmounts(rows, (row) => row.amount)} currency={currency} /> : hint}</span></span>
            <span className="text-lg font-semibold tabular-nums">{known ? rows.length : '—'}</span>
            <ChevronDown size={14} aria-hidden="true" className={cn('shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none', isOpen && 'rotate-180')} />
          </button>
          <Expandable open={isOpen} id={`attention-${key}`} label={title}>
            <div className="space-y-2 px-1 pb-3 pt-1">
              {rows.length ? rows.map((record) => <AttentionItem key={record.id} record={record} onAction={onAction} onOpenApplication={onOpenApplication} />) : <p className="px-3 py-2 text-xs text-muted-foreground">Nothing in {currency}.</p>}
            </div>
          </Expandable>
        </li>;
      })}
    </ul>
    {workspace.data && !attentionCount && <p className="flex items-center gap-2 px-5 pb-3 text-xs text-muted-foreground"><CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />No items need attention in {currency}.</p>}
    <p className="border-t border-border px-5 py-3 text-[11px] leading-5 text-muted-foreground">Updated {financeDate(asOf || TODAY)}. Balances are current and do not change with the reporting period.</p>
  </section>;
}
