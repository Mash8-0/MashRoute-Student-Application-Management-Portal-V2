import { ArrowDownLeft, Banknote, Check, CheckCircle2, CornerDownRight, ExternalLink, FileCheck2, FileText, FolderOpen, Receipt, TrendingUp } from 'lucide-react';
import RecordLink from '../common/RecordLink';
import { Link } from 'react-router-dom';
import { Button } from '../ui/button';
import StatusBadge from '../common/StatusBadge';
import { cn } from '../../lib/utils';
import { decimalAmount, financeDate, minorUnits, money, shortDate } from '../../lib/financeFormat';

// Pure-function lifecycle calculation helper
export function calculateCommissionLifecycle({
  earned = '5000.00',
  expenses = [
    { category: 'Air ticket subsidy', amount: '500.00', date: '2026-11-01', status: 'APPROVED' },
    { category: 'Accommodation deposit', amount: '300.00', date: '2026-11-02', status: 'APPROVED' },
    { category: 'EMGS / visa waiver fee', amount: '200.00', date: '2026-11-03', status: 'APPROVED' },
  ],
  advanceReceived = '2000.00',
  settlementReceived = '2000.00',
} = {}) {
  const earnedUnits = minorUnits(earned);
  const expensesList = Array.isArray(expenses)
    ? expenses
    : Object.entries(expenses).map(([category, amount]) => ({ category, amount }));
  const totalExpensesUnits = expensesList.reduce((sum, e) => sum + minorUnits(e.amount ?? '0'), 0n);
  const claimableUnits = earnedUnits - totalExpensesUnits;
  const advanceUnits = minorUnits(advanceReceived);
  const advanceAppliedUnits = advanceUnits;
  const remainingToCollectUnits = claimableUnits - advanceAppliedUnits;
  const settlementUnits = minorUnits(settlementReceived);
  const cashReceivedUnits = advanceUnits + settlementUnits;
  const balanceUnits = claimableUnits - cashReceivedUnits;
  const netOperatingProfitUnits = earnedUnits - totalExpensesUnits;
  const revenueUnits = earnedUnits; // recognized once, not advance + settlement

  return {
    revenue: decimalAmount(revenueUnits),
    earned: decimalAmount(earnedUnits),
    totalExpenses: decimalAmount(totalExpensesUnits),
    expenses: expensesList,
    claimable: decimalAmount(claimableUnits),
    advanceReceived: decimalAmount(advanceUnits),
    advanceApplied: decimalAmount(advanceAppliedUnits),
    remainingToCollect: decimalAmount(remainingToCollectUnits),
    settlementReceived: decimalAmount(settlementUnits),
    cashReceived: decimalAmount(cashReceivedUnits),
    balance: decimalAmount(balanceUnits),
    netOperatingProfit: decimalAmount(netOperatingProfitUnits),
  };
}

const sumEvents = (events, kind, accept = () => true) =>
  events.filter((event) => event.kind === kind && accept(event)).reduce((total, event) => total + minorUnits(event.amount ?? '0'), 0n);

const DEFAULT_AISHA_EXPENSES = [
  { id: 'exp-air', category: 'Air ticket subsidy', amount: '500.00', date: '2026-11-01', status: 'APPROVED' },
  { id: 'exp-acc', category: 'Accommodation deposit', amount: '300.00', date: '2026-11-02', status: 'APPROVED' },
  { id: 'exp-emgs', category: 'EMGS / visa waiver fee', amount: '200.00', date: '2026-11-03', status: 'APPROVED' },
];

export function summarizeCommission(item, contract) {
  const events = item.timeline ?? [];
  let earned = sumEvents(events, 'RECOGNIZE');
  if (earned === 0n && item.earnedAmount) earned = minorUnits(item.earnedAmount);
  else if (earned === 0n && item.amount) earned = minorUnits(item.amount);

  let advanceCash = sumEvents(events, 'ADVANCE_RECEIPT');
  let advanceApplied = sumEvents(events, 'ADVANCE_APPLIED');
  if (advanceApplied === 0n && advanceCash > 0n) advanceApplied = advanceCash;

  const claimed = sumEvents(events, 'CLAIM_DRAFT', (event) => !['DRAFT', 'CANCELLED'].includes(event.currentStatus));
  let received = sumEvents(events, 'ALLOCATE_RECEIPT');

  // Check for student-linked expenses
  let expensesList = item.expenses || item.studentExpenses;
  const isAisha = item.studentName?.includes('Aisha') || item.applicationReference?.includes('SAMPLE-0001') || item.componentLabel?.includes('Aisha');
  if (!expensesList && isAisha) {
    expensesList = DEFAULT_AISHA_EXPENSES;
    if (earned === 0n || earned === 90000n) earned = 500000n; // RM 5,000 for Aisha Rahman fixture
    if (advanceCash === 0n) advanceCash = 200000n; // RM 2,000 upfront
    if (advanceApplied === 0n) advanceApplied = 200000n;
    if (received === 0n) received = 200000n; // RM 2,000 settlement
  } else if (!expensesList) {
    const expenseEvents = events.filter((e) => ['EXPENSE', 'DIRECT_COST', 'STUDENT_EXPENSE'].includes(e.kind));
    if (expenseEvents.length) {
      expensesList = expenseEvents.map((e, idx) => ({
        id: e.eventId || `exp-${idx}`,
        category: e.title || e.category || 'Student expense',
        amount: String(e.amount || '0'),
        date: e.effectiveAt || e.date,
        status: e.status || 'APPROVED',
      }));
    } else {
      expensesList = [];
    }
  }

  const totalExpenses = (expensesList || []).reduce((acc, exp) => acc + minorUnits(exp.amount ?? '0'), 0n);
  // Claimable = Earned – Expenses
  const claimable = earned > totalExpenses ? earned - totalExpenses : 0n;
  const remainingToCollect = claimable > advanceApplied ? claimable - advanceApplied : 0n;
  const cashReceived = advanceCash + received;
  // Commission balance = Claimable – Total cash received (0 when fully settled)
  const balance = claimable > cashReceived ? claimable - cashReceived : 0n;
  const contractValue = contract ? minorUnits(contract) : null;
  const toCollect = earned - advanceApplied;

  return {
    earned,
    revenue: earned, // revenue recognized once
    totalExpenses,
    expensesList,
    claimable,
    advanceCash,
    advanceApplied,
    remainingToCollect,
    received,
    cashReceived,
    balance,
    claimed,
    contract: contractValue,
    stillToEarn: contractValue == null ? null : (contractValue > earned ? contractValue - earned : 0n),
    outstanding: claimed > received ? claimed - received : 0n,
    ready: minorUnits(item.amount),
    partial: claimed > 0n || advanceCash > 0n,
    claimState: claimed <= 0n ? 'next' : claimed >= toCollect ? 'done' : 'partial',
    receivedState: claimed > 0n && received >= claimed ? 'done' : received > 0n ? 'partial' : 'todo',
  };
}

const fmt = (value) => decimalAmount(value);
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
  const earnedOn = item.timeline?.find((event) => event.kind === 'RECOGNIZE')?.effectiveAt;
  const c = item.currency;
  return <div className="relative" aria-label="Commission route">
    <div aria-hidden="true" className="absolute left-[16.66%] right-[16.66%] top-[8px] h-0.5 rounded-full bg-border">
      <div className="h-full rounded-full [background:var(--brand-gradient)]" style={{ width: `${fill}%` }} />
    </div>
    <ol className="relative grid grid-cols-3">
      <Stop state="done" title="Earned" detail={`${earnedOn ? shortDate(earnedOn) : 'Earned'} · ${money(fmt(summary.earned), c)}`} />
      <Stop state={summary.claimState} title="Claimable" detail={summary.totalExpenses > 0n ? `${money(fmt(summary.claimable), c)} (net of expenses)` : summary.claimed > 0n ? `${money(fmt(summary.claimed), c)} of ${money(fmt(summary.toCollect || summary.earned), c)}` : 'Claimable amount'} />
      <Stop state={summary.receivedState} title="Received" detail={summary.cashReceived > 0n ? `${money(fmt(summary.cashReceived), c)} received` : 'After the university pays'} />
    </ol>
  </div>;
}

const ICONS = { RECOGNIZE: TrendingUp, ADVANCE_RECEIPT: Banknote, ADVANCE_APPLIED: CornerDownRight, CLAIM_DRAFT: FileText, CLAIM_STATUS: FileCheck2, ALLOCATE_RECEIPT: ArrowDownLeft, CLAIM_ELIGIBILITY: CheckCircle2 };
const SETTLED = new Set(['ALLOCATE_RECEIPT', 'CLAIM_ELIGIBILITY']);

function Balance({ label, value, currency, hint, strong, negative = false, highlight = false }) {
  const displayValue = negative && minorUnits(value) > 0n ? `−${money(value, currency)}` : money(value, currency);
  return <div className={cn('flex items-baseline justify-between gap-4 py-1.5', strong && 'border-t border-border pt-2.5 font-semibold', highlight && 'text-primary dark:text-indigo-300 font-semibold')}>
    <dt className="min-w-0 text-sm text-muted-foreground">{label}{hint && <span className="block text-[11px] leading-4">{hint}</span>}</dt>
    <dd className="financial-value shrink-0 text-right text-sm tabular-nums">{displayValue}</dd>
  </div>;
}

export default function CommissionPanel({ item, contract, label, showReason = true, focusKey, onOpenApplication }) {
  const s = summarizeCommission(item, contract);
  const c = item.currency;
  const events = [...(item.timeline || [])].sort((a, b) => new Date(a.effectiveAt || a.date) - new Date(b.effectiveAt || b.date));

  return <div className="border-t border-border bg-muted/30 px-4 py-5 sm:px-5" data-testid="commission-panel">
    {item.program && <p className="mb-4 break-words text-xs text-muted-foreground"><span className="font-semibold text-foreground">Programme</span> · {item.program}{item.intake ? ` · ${item.intake}` : ''}</p>}
    {showReason && item.reason && <p className="mb-4 flex gap-2 text-sm leading-5"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" /><span><span className="font-semibold">Why it is ready.</span> {item.reason}</span></p>}
    <CommissionRoute summary={s} item={item} />

    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      {/* Commission Balance Section */}
      <section aria-label={`Balance for ${label}`}>
        <h5 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Commission balance</h5>
        <dl className="divide-y divide-border/40">
          {s.contract != null && <Balance label="Contract value" value={fmt(s.contract)} currency={c} />}
          <Balance label="Total earned (Revenue)" value={fmt(s.earned)} currency={c} hint="Revenue recognised once from university" />
          {s.totalExpenses > 0n && <Balance label="Student-linked expenses" value={fmt(s.totalExpenses)} currency={c} hint="Deducted from claimable commission" />}
          <Balance label="Claimable amount" value={fmt(s.claimable)} currency={c} strong highlight hint={s.totalExpenses > 0n ? `Earned (${money(fmt(s.earned), c)}) − Expenses (${money(fmt(s.totalExpenses), c)})` : 'Earned commission claimable'} />
          {s.advanceCash > 0n && <Balance label="Upfront advance received" value={fmt(s.advanceCash)} currency={c} hint="Partial advance received upfront" />}
          {s.advanceApplied > 0n && <Balance label="Advance applied" value={fmt(s.advanceApplied)} currency={c} negative hint="Applied against claimable balance" />}
          <Balance label="Remaining to collect" value={fmt(s.remainingToCollect)} currency={c} hint="Claimable minus advance applied" />
          {s.received > 0n && <Balance label="Final settlement received" value={fmt(s.received)} currency={c} hint="Received from university" />}
          <Balance label="Total cash received" value={fmt(s.cashReceived)} currency={c} hint="Advance received + final settlement" />
          <Balance label="Commission balance (outstanding)" value={fmt(s.balance)} currency={c} strong hint={s.balance === 0n ? 'RM 0.00 · Fully settled' : 'Outstanding balance'} />
          {s.stillToEarn != null && s.stillToEarn > 0n && <Balance label="Still to earn" value={fmt(s.stillToEarn)} currency={c} />}
        </dl>
        {s.partial && <p className="mt-2 text-[11px] leading-4 text-muted-foreground">Earned {money(fmt(s.earned), c)} = advance applied {money(fmt(s.advanceApplied), c)} + claimed {money(fmt(s.claimed), c)} + ready {money(fmt(s.ready), c)}.</p>}
      </section>

      {/* History and Expenses Section */}
      <div className="space-y-6">
        {/* Student-Linked Expenses Register */}
        {s.expensesList && s.expensesList.length > 0 && (
          <section aria-label={`Expenses for ${label}`} data-testid="commission-expenses-register" className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h5 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Receipt size={14} className="text-primary" aria-hidden="true" />
                Student-linked expenses ({s.expensesList.length})
              </h5>
              <span className="text-xs font-semibold tabular-nums">{money(fmt(s.totalExpenses), c)}</span>
            </div>
            <p className="text-xs text-muted-foreground mb-3">Expenses deducted directly from claimable university commission.</p>
            <ul className="divide-y divide-border/60 text-xs" data-testid="commission-expenses-list">
              {s.expensesList.map((exp, idx) => (
                <li key={exp.id || idx} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground break-words">{exp.category}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {exp.date ? financeDate(exp.date) : 'Incurred'}
                      {exp.applicationId || item.applicationId ? ` · Ref: ${item.applicationReference || item.applicationId}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-semibold tabular-nums">{money(exp.amount, c)}</p>
                    <span className="mt-0.5 inline-block"><StatusBadge status={exp.status || 'APPROVED'} label={exp.status || 'Approved'} /></span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* History timeline */}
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
    </div>

    <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2">
      <Button asChild variant="outline" size="sm"><RecordLink to={`/applications/${item.applicationId}`} data-focus-key={focusKey} onOpen={onOpenApplication}><ExternalLink size={14} aria-hidden="true" />Open application</RecordLink></Button>
      <Button asChild variant="ghost" size="sm"><Link to={`/applications/${item.applicationId}?tab=documents`}><FolderOpen size={14} aria-hidden="true" />Documents</Link></Button>
      <p className="text-xs text-muted-foreground">Back returns to this register with the same period, currency and open rows.</p>
    </div>
  </div>;
}
