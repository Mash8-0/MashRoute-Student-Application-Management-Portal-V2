import { ArrowDownLeft, Banknote, Check, CheckCircle2, CornerDownRight, ExternalLink, FileCheck2, FileText, FolderOpen, TrendingUp } from 'lucide-react';
import RecordLink from '../common/RecordLink';
import { Link } from 'react-router-dom';
import { Button } from '../ui/button';
import { cn } from '../../lib/utils';
import { fmt, summarize } from './commission';
import { financeDate, money, shortDate } from '../../lib/financeFormat';

// The route motif, used for what it means here: a commission travelling Earned → Claimed → Received.
// The brand gradient fills the part already travelled; each stop also says so in words.
const STATE_WORD = { done: 'Done', partial: 'In progress', next: 'Next', todo: 'Not yet' };

function Stop({ state, title, detail }) {
  return <li className="relative flex min-w-0 flex-col items-center px-1 text-center">
    <span className={cn('relative z-10 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2',
      state === 'done' ? 'border-transparent text-white [background:var(--brand-gradient)]' : state === 'partial' ? 'border-primary bg-card' : 'border-border bg-card')}>
      {state === 'done' && <Check size={11} strokeWidth={3} aria-hidden="true" />}
      {state === 'partial' && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
    </span>
    <span className="mt-2 text-xs font-semibold">{title}<span className="sr-only"> — {STATE_WORD[state]}</span></span>
    <span className="mt-0.5 break-words text-[11px] leading-4 text-muted-foreground">{detail}</span>
  </li>;
}

function CommissionRoute({ summary, item }) {
  const fill = summary.receivedState === 'done' ? 100 : summary.receivedState === 'partial' ? 75 : summary.claimState === 'done' ? 50 : summary.claimState === 'partial' ? 30 : 0;
  const earnedOn = item.timeline.find((event) => event.kind === 'RECOGNIZE')?.effectiveAt;
  const c = item.currency;
  return <div className="relative" aria-label="Commission route">
    <div aria-hidden="true" className="absolute left-[16.66%] right-[16.66%] top-[8px] h-0.5 rounded-full bg-border">
      <div className="h-full rounded-full [background:var(--brand-gradient)]" style={{ width: `${fill}%` }} />
    </div>
    <ol className="relative grid grid-cols-3">
      <Stop state="done" title="Earned" detail={`${earnedOn ? shortDate(earnedOn) : 'Earned'} · ${money(fmt(summary.earned), c)}`} />
      <Stop state={summary.claimState} title="Claimed" detail={summary.claimed > 0n ? `${money(fmt(summary.claimed), c)} of ${money(fmt(summary.toCollect), c)}` : 'Next: create the claim'} />
      <Stop state={summary.receivedState} title="Received" detail={summary.received > 0n ? `${money(fmt(summary.received), c)} of ${money(fmt(summary.claimed), c)}` : 'After the university pays'} />
    </ol>
  </div>;
}

const ICONS = { RECOGNIZE: TrendingUp, ADVANCE_RECEIPT: Banknote, ADVANCE_APPLIED: CornerDownRight, CLAIM_DRAFT: FileText, CLAIM_STATUS: FileCheck2, ALLOCATE_RECEIPT: ArrowDownLeft, CLAIM_ELIGIBILITY: CheckCircle2 };
const SETTLED = new Set(['ALLOCATE_RECEIPT', 'CLAIM_ELIGIBILITY']);

function Balance({ label, value, currency, hint, strong }) {
  return <div className={cn('flex items-baseline justify-between gap-4 py-1.5', strong && 'border-t border-border pt-2.5 font-semibold')}>
    <dt className="min-w-0 text-sm text-muted-foreground">{label}{hint && <span className="block text-[11px] leading-4">{hint}</span>}</dt>
    <dd className="financial-value shrink-0 text-right text-sm tabular-nums">{money(value, currency)}</dd>
  </div>;
}

// Everything behind one ready commission: why it is ready, where it is on the route, the balances that tie out, and its dated
// history (advances, earnings, claims, partial receipts, settlements) oldest first. Links open the application and its documents.
export default function CommissionPanel({ item, contract, label, showReason = true, focusKey, onOpenApplication }) {
  const s = summarize(item, contract);
  const c = item.currency;
  const events = [...(item.timeline || [])].sort((a, b) => new Date(a.effectiveAt || a.date) - new Date(b.effectiveAt || b.date));
  return <div className="border-t border-border bg-muted/30 px-4 py-5 sm:px-5" data-testid="commission-panel">
    {item.program && <p className="mb-4 break-words text-xs text-muted-foreground"><span className="font-semibold text-foreground">Programme</span> · {item.program}{item.intake ? ` · ${item.intake}` : ''}</p>}
    {showReason && item.reason && <p className="mb-4 flex gap-2 text-sm leading-5"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" /><span><span className="font-semibold">Why it is ready.</span> {item.reason}</span></p>}
    <CommissionRoute summary={s} item={item} />
    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section aria-label={`Balance for ${label}`}>
        <h5 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Commission balance</h5>
        <dl>
          {s.contract != null && <Balance label="Contract value" value={fmt(s.contract)} currency={c} />}
          <Balance label="Earned to date" value={fmt(s.earned)} currency={c} hint={s.advanceApplied > 0n ? `Includes ${money(fmt(s.advanceApplied), c)} advance applied` : undefined} />
          {s.cashReceived > 0n && <Balance label="Cash received" value={fmt(s.cashReceived)} currency={c} hint="Advance and receipts" />}
          {s.claimed > 0n && <Balance label="Claimed" value={fmt(s.claimed)} currency={c} />}
          {s.claimed > 0n && <Balance label="Still owed on claims" value={fmt(s.outstanding)} currency={c} hint="Claimed minus received" />}
          <Balance label="Ready to claim" value={fmt(s.ready)} currency={c} strong />
          {s.stillToEarn != null && s.stillToEarn > 0n && <Balance label="Still to earn" value={fmt(s.stillToEarn)} currency={c} />}
        </dl>
        {s.partial && <p className="mt-2 text-[11px] leading-4 text-muted-foreground">Earned {money(fmt(s.earned), c)} = advance applied {money(fmt(s.advanceApplied), c)} + claimed {money(fmt(s.claimed), c)} + ready {money(fmt(s.ready), c)}.</p>}
      </section>
      <section aria-label={`History for ${label}`}>
        <h5 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">History, oldest first</h5>
        {events.length ? <ol className="space-y-4 border-l border-border pl-5" data-testid="commission-history">
          {events.map((event, index) => {
            const Icon = ICONS[event.kind] || FileText;
            const at = event.effectiveAt || event.date;
            const partial = event.kind === 'ALLOCATE_RECEIPT' && s.claimed > 0n && s.received < s.claimed;
            return <li key={event.eventId || event.id || `${event.kind}-${index}`} className="relative text-sm" data-kind={event.kind}>
              <span className={cn('absolute -left-[31px] top-0 flex h-[22px] w-[22px] items-center justify-center rounded-full border bg-card', SETTLED.has(event.kind) ? 'border-emerald-500/50 text-emerald-600 dark:text-emerald-400' : 'border-border text-muted-foreground')} aria-hidden="true"><Icon size={12} /></span>
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-0.5">
                <div className="min-w-0"><time dateTime={at} className="text-xs text-muted-foreground">{financeDate(at)}</time><p className="font-medium">{event.title || event.kind?.replaceAll('_', ' ')}{partial && <span className="ml-2 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">Partial</span>}</p></div>
                {event.amount != null && <span className="financial-value shrink-0 pt-4 text-right font-semibold tabular-nums sm:pt-0">{money(event.amount, event.currency || c)}</span>}
              </div>
              <p className="mt-0.5 break-words text-xs text-muted-foreground">{event.reference}{event.reason ? ` · ${event.reason}` : ''}{event.kind === 'CLAIM_DRAFT' ? ' · Not a financial posting' : ''}</p>
              {event.isBreakdown && <p className="mt-0.5 text-xs text-muted-foreground">Included in the earning above; no additional revenue or cash.</p>}
              {event.advanceAmount != null && <p className="mt-0.5 text-xs text-muted-foreground">Advance balance {money(event.advanceAmount, event.currency || c)} · Cash received {money(event.cashMovement, event.currency || c)}</p>}
              {event.kind === 'CLAIM_DRAFT' && event.currentStatus && <p className="mt-0.5 text-xs text-muted-foreground">Current claim status: {event.currentStatus.replaceAll('_', ' ').toLowerCase()}</p>}
            </li>;
          })}
        </ol> : <p className="text-sm text-muted-foreground">No recorded history is available for this component.</p>}
      </section>
    </div>
    <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2">
      <Button asChild variant="outline" size="sm"><RecordLink to={`/applications/${item.applicationId}`} data-focus-key={focusKey} onOpen={onOpenApplication}><ExternalLink size={14} aria-hidden="true" />Open application</RecordLink></Button>
      <Button asChild variant="ghost" size="sm"><Link to={`/applications/${item.applicationId}?tab=documents`}><FolderOpen size={14} aria-hidden="true" />Documents</Link></Button>
      <p className="text-xs text-muted-foreground">Back returns to this register with the same period, currency and open rows.</p>
    </div>
  </div>;
}
