import { LoadingState } from '../ui/loading';
import FinanceSnapshot from '../dashboard/FinanceSnapshot';
import FinanceStatement from '../finance/FinanceStatement';
import ClaimRegister from '../finance/ClaimRegister';
import NeedsAttention from '../finance/NeedsAttention';
import CashPanel from '../finance/CashPanel';
import { decimalAmount, minorUnits, sumAmounts } from '../../lib/financeFormat';

// Finance overview, in reading order: how the period is going (statement) → what can be claimed (register) → what needs a person
// (attention) → where the cash moved. Period figures follow the selected period; the register and attention list are current work.
export default function FinanceOverview({ report, workspace, filters, range, onRecords, onAction, onEdit, canAction, pending, userId, queries }) {
  const currency = filters.currency;
  const ready = (workspace?.readyToClaim || []).filter((row) => row.currency === currency);
  const readyTotal = sumAmounts(ready, (row) => row.amount);
  const drafts = (workspace?.claims || []).filter((claim) => claim.currency === currency && claim.status === 'DRAFT');
  const draftTotal = decimalAmount(drafts.reduce((sum, claim) => sum + (claim.lines || []).reduce((inner, line) => inner + minorUnits(line.amount), 0n), 0n));
  const cashIn = decimalAmount((report?.cashFlow || []).filter((row) => row.currency === currency).reduce((sum, row) => sum + minorUnits(row.cashIn), 0n));
  return <div className="space-y-5">
    {/* Executive Finance Snapshot with glowing statement cards */}
    <FinanceSnapshot />
    <FinanceStatement report={report} filters={filters} range={range} onRecords={onRecords} cashIn={cashIn} readyTotal={readyTotal} draftTotal={draftTotal} workspaceLoaded={!!workspace} />
    <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <ClaimRegister workspace={workspace} state={queries?.workspace} currency={currency} canAction={canAction} onAction={onAction} pending={pending} />
      <NeedsAttention workspace={workspace} currency={currency} userId={userId} canAction={canAction} onAction={onAction} onEdit={onEdit} unavailable={!workspace} />
    </div>
    {report ? <CashPanel report={report} currency={currency} periodLabel={range.label} updating={queries?.report?.updating} />
      : <div className="rounded-2xl border border-border bg-card p-5"><LoadingState label="Loading cash movements…" variant="chart" /></div>}
  </div>;
}
