import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowRight, CheckCircle2, Clock3, FileCheck2 } from 'lucide-react';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import FinanceControls from '../workspace/FinanceControls';
import { cn } from '../../lib/utils';
import { approvalMatchesCurrency } from '../../lib/financeDashboard';
import { financeDate, money, sumAmounts } from '../../lib/financeFormat';

function AttentionRecord({ children, title, detail, amount }) {
  return <article className="space-y-3 rounded-xl border border-border bg-card p-4">
    <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h4 className="break-words font-semibold">{title}</h4><p className="mt-1 text-sm text-muted-foreground">{detail}</p></div>{amount && <strong className="financial-value break-words text-sm tabular-nums">{amount}</strong>}</div>
    <div className="flex flex-wrap gap-2">{children}</div>
  </article>;
}

// Current work, independent of the reporting period: overdue claims, approvals waiting for a reviewer, and university receipts
// not yet matched to a claim. Each opens the records with the actions the person is permitted to take (existing controls).
export default function NeedsAttention({ workspace, currency, userId, canAction, onAction, onEdit, unavailable }) {
  const [active, setActive] = useState(null);
  const trigger = useRef(null);
  const launchingAction = useRef(false);
  const attention = workspace?.needsAttention || {};
  const claims = (attention.overdueClaims || []).filter((row) => row.currency === currency);
  const approvals = (attention.pendingApprovals || workspace?.controls?.approvals || []).filter((row) => approvalMatchesCurrency(row, currency));
  const payments = (attention.unmatchedPayments || []).filter((row) => row.currency === currency);
  const known = !!workspace;
  const total = claims.length + approvals.length + payments.length;
  const amountOf = (rows, pick) => { try { return money(sumAmounts(rows, pick), currency); } catch { return null; } };
  const categories = [
    { key: 'claims', title: 'Overdue claims', description: 'Follow up with the university', rows: claims, amount: amountOf(claims, (row) => row.outstanding), icon: Clock3, tone: 'text-red-700 bg-red-500/10 dark:text-red-300' },
    { key: 'approvals', title: 'Pending approvals', description: 'Financial actions awaiting review', rows: approvals, amount: null, icon: FileCheck2, tone: 'text-amber-700 bg-amber-500/10 dark:text-amber-300' },
    { key: 'payments', title: 'Unmatched payments', description: 'University receipts awaiting allocation', rows: payments, amount: amountOf(payments, (row) => row.unallocatedAmount), icon: ArrowDownLeft, tone: 'text-primary bg-primary/10 dark:text-indigo-200' },
  ];
  const launch = (kind, preset) => { launchingAction.current = true; setActive(null); onAction(kind, preset, trigger.current); };

  return <>
    <section role="region" aria-label="Needs attention" data-testid="attention-panel" className="min-w-0 rounded-2xl border border-border bg-card">
      <header className="flex items-start justify-between gap-3 p-5 pb-3">
        <div><h3 className="text-base font-semibold">Needs attention</h3><p className="mt-1 text-xs text-muted-foreground">Current work in {currency} · not limited by the reporting period</p></div>
        <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold tabular-nums" data-testid="attention-count" aria-label={known ? `${total} items` : 'Not loaded'}>{known ? total : '—'}</span>
      </header>
      <ul className="px-2 pb-2">
        {categories.map(({ key, title, description, rows, amount, icon: Icon, tone }) => <li key={key}>
          <button type="button" aria-label={title} disabled={!known} onClick={(event) => { trigger.current = event.currentTarget; launchingAction.current = false; setActive(key); }}
            className="flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60">
            <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', known && rows.length ? tone : 'bg-muted text-muted-foreground')}><Icon size={17} aria-hidden="true" /></span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{title}</span><span className="financial-value mt-0.5 block text-xs leading-4 tabular-nums text-muted-foreground">{known && rows.length && amount ? amount : description}</span></span>
            <span className="text-lg font-semibold tabular-nums">{known ? rows.length : '—'}</span><ArrowRight size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        </li>)}
      </ul>
      {known && !total && <p className="flex items-center gap-2 px-5 pb-3 text-xs text-muted-foreground"><CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />No items need attention in {currency}.</p>}
      {unavailable && <p className="px-5 pb-3 text-xs text-muted-foreground">Current work is unavailable. Use Retry above to load it.</p>}
      <p className="border-t border-border px-5 py-3 text-[11px] leading-5 text-muted-foreground">Updated {financeDate(workspace?.asOf || new Date())}. These are current balances, independent of the reporting period.</p>
    </section>
    <Dialog open={!!active} onOpenChange={(open) => !open && setActive(null)}>
      <DialogContent className="max-h-[85vh] overflow-y-auto data-[state=closed]:animate-none sm:max-w-2xl" overlayClassName="data-[state=closed]:animate-none" onKeyDownCapture={(event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setActive(null); } }} onCloseAutoFocus={(event) => { event.preventDefault(); if (!launchingAction.current) trigger.current?.focus(); }}>
        <DialogHeader><DialogTitle>{categories.find((category) => category.key === active)?.title || 'Needs attention'}</DialogTitle><DialogDescription>Current {currency} records · {financeDate(workspace?.asOf || new Date())}. Actions follow your finance permissions.</DialogDescription></DialogHeader>
        {active === 'claims' && (claims.length ? claims.map((claim) => <AttentionRecord key={claim.id} title={claim.reference} detail={`${claim.universityName || workspace?.universities?.find((row) => row.id === claim.universityId)?.name || 'University'} · Due ${financeDate(claim.dueDate)} · Overdue`} amount={money(claim.outstanding, currency)}>
          {canAction('CLAIM_STATUS') && claim.canReview !== false && <Button size="sm" onClick={() => launch('CLAIM_STATUS', { claimId: claim.id })}>Review claim</Button>}
          {(claim.applicationIds || []).map((id) => <Button key={id} asChild variant="outline" size="sm"><Link to={`/applications/${id}`}>{workspace?.applications?.find((row) => row.id === id)?.referenceNo || 'Open application'}</Link></Button>)}
          {!canAction('CLAIM_STATUS') && <p className="text-xs text-muted-foreground">Read-only access. An authorized reviewer can update this claim.</p>}
        </AttentionRecord>) : <p className="py-6 text-sm text-muted-foreground">No overdue claims in {currency}.</p>)}
        {active === 'approvals' && <FinanceControls controls={{ ...workspace?.controls, approvals }} userId={userId} onAction={launch} onEdit={(request) => { launchingAction.current = true; setActive(null); onEdit(request, trigger.current); }} />}
        {active === 'payments' && (payments.length ? payments.map((receipt) => <AttentionRecord key={receipt.receiptId} title={receipt.reference || 'University receipt'} detail={`${receipt.universityName || 'University receipt'} · ${financeDate(receipt.effectiveAt || receipt.receivedAt || receipt.createdAt)} · ${receipt.reconciledAt ? 'Bank reconciled' : 'Bank reconciliation pending'}`} amount={money(receipt.unallocatedAmount, currency)}>
          <p className="w-full text-xs text-muted-foreground">Remaining amount to match to an approved claim. Bank reconciliation is a separate check.</p>
          {canAction('ALLOCATE_RECEIPT') && receipt.canAllocate !== false && <Button size="sm" onClick={() => launch('ALLOCATE_RECEIPT', { receiptId: receipt.receiptId })}>Allocate receipt</Button>}
          {!receipt.reconciledAt && canAction('RECONCILE_RECEIPT') && receipt.canReconcile !== false && <Button size="sm" variant="outline" onClick={() => launch('RECONCILE_RECEIPT', { receiptId: receipt.receiptId })}>Reconcile receipt</Button>}
          {!canAction('ALLOCATE_RECEIPT') && <p className="text-xs text-muted-foreground">Read-only access. An authorized recorder can allocate this receipt.</p>}
        </AttentionRecord>) : <p className="py-6 text-sm text-muted-foreground">No unmatched university payments in {currency}.</p>)}
      </DialogContent>
    </Dialog>
  </>;
}
