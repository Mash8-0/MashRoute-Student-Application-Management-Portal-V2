import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CURRENCIES, TODAY, daysBetween } from '../data/ledger.js';
import { getReport, getWorkspace } from '../data/api.js';
import { rangeLabel, resolveRange } from '../data/periods.js';
import { approvalMatchesCurrency, percentageChange } from '../../lib/financeDashboard.js';
import { decimalAmount, minorUnits, sumAmounts } from '../ui/format.js';
import { useCachedQuery } from './useCachedQuery.js';
import { usePreview } from './PreviewContext.jsx';

// Everything a Finance overview needs. Period and currency live in the URL so a reload, a shared link
// or a return from an application restores the same view. The queue is current work: it follows the
// currency but never the reporting period (same rule as the live page).
export function useFinanceView() {
  const { scenario, epoch } = usePreview();
  const [params, setParams] = useSearchParams();
  const currency = CURRENCIES.includes(params.get('currency')) ? params.get('currency') : 'MYR';
  const periodParam = params.get('period'), fromParam = params.get('from'), toParam = params.get('to');
  const range = useMemo(() => resolveRange(periodParam, fromParam, toParam), [periodParam, fromParam, toParam]);
  const scope = `${scenario}|${epoch}`;

  const workspaceQuery = useCachedQuery(`workspace|${scope}`, (signal) => getWorkspace({ scenario, signal }));
  const reportQuery = useCachedQuery(`report|${scope}|${currency}|${range.from}|${range.to}`, (signal) => getReport({ currency, from: range.from, to: range.to, scenario, signal }));
  const workspace = workspaceQuery.data, report = reportQuery.data;

  const bucket = report?.currencies?.find((row) => row.currency === currency) ?? null;
  const prior = report?.comparison?.currencies?.find((row) => row.currency === currency) ?? null;
  const comparison = report?.comparison ? rangeLabel(report.comparison.from, report.comparison.to) : null;
  const change = useMemo(() => (bucket && prior ? {
    profit: percentageChange(bucket.netOperatingProfit, prior.netOperatingProfit),
    revenue: percentageChange(bucket.companyRevenue, prior.companyRevenue),
    expenses: percentageChange(bucket.totalRecognizedExpenses, prior.totalRecognizedExpenses),
  } : {}), [bucket, prior]);

  const ready = useMemo(() => (workspace?.readyToClaim ?? []).filter((row) => row.currency === currency)
    .sort((a, b) => a.eligibleOn.localeCompare(b.eligibleOn) || a.componentId.localeCompare(b.componentId)), [workspace, currency]);
  const readyTotal = sumAmounts(ready, (row) => row.amount);

  const attention = useMemo(() => {
    const source = workspace?.needsAttention;
    return {
      overdue: (source?.overdueClaims ?? []).filter((row) => row.currency === currency),
      approvals: (source?.pendingApprovals ?? []).filter((row) => approvalMatchesCurrency(row, currency)),
      receipts: (source?.unmatchedPayments ?? []).filter((row) => row.currency === currency),
    };
  }, [workspace, currency]);

  const cash = useMemo(() => {
    const rows = (report?.cashFlow ?? []).filter((row) => row.currency === currency);
    return { rows, in: decimalAmount(rows.reduce((sum, row) => sum + minorUnits(row.cashIn), 0n)), out: decimalAmount(rows.reduce((sum, row) => sum + minorUnits(row.cashOut), 0n)) };
  }, [report, currency]);

  // Claims in this currency with what is still owed on each (current-work view; drafts owe nothing yet).
  // DEPENDENCY: outstanding per non-overdue claim and receipt allocations are not in the live workspace payload.
  const claims = useMemo(() => (workspace?.claims ?? []).filter((claim) => claim.currency === currency).map((claim) => {
    const billed = claim.lines.reduce((sum, line) => sum + minorUnits(line.amount), 0n);
    const paid = (workspace?.receipts ?? []).flatMap((receipt) => receipt.allocations.filter((allocation) => allocation.claimId === claim.id)).reduce((sum, allocation) => sum + minorUnits(allocation.amount), 0n);
    const outstanding = claim.status === 'DRAFT' ? 0n : billed - paid;
    const daysOverdue = claim.status !== 'DRAFT' && outstanding > 0n ? Math.max(0, daysBetween(claim.dueDate, TODAY)) : 0;
    return { ...claim, billed: decimalAmount(billed), paid: decimalAmount(paid), outstanding: decimalAmount(outstanding), daysOverdue, partlyReceived: paid > 0n && outstanding > 0n };
  }), [workspace, currency]);

  const update = useCallback((patch) => setParams((previous) => {
    const next = new URLSearchParams(previous);
    for (const [key, value] of Object.entries(patch)) { if (value == null || value === '') next.delete(key); else next.set(key, value); }
    return next;
  }, { replace: true }), [setParams]);

  const lookup = useMemo(() => ({
    university: (id) => workspace?.universities?.find((row) => row.id === id),
    component: (id) => workspace?.components?.find((row) => row.id === id),
    application: (id) => workspace?.applications?.find((row) => row.id === id),
  }), [workspace]);

  return {
    currency, range, params, update, scenario, lookup,
    report: reportQuery, workspace: workspaceQuery, bucket, prior, comparison, change,
    ready, readyTotal, attention, cash, claims,
    attentionCount: attention.overdue.length + attention.approvals.length + attention.receipts.length,
    asOf: workspace?.asOf ?? null,
  };
}
