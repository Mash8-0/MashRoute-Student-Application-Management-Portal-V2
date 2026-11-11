import { useCallback, useMemo } from 'react';
import { agentCommissionAPI } from '../../api/endpoints';
import { useScopedQuery } from '../../hooks/useScopedQuery';
import { useQueryParams } from '../../hooks/useQueryParams';
import { useAuthStore } from '../../store/authStore';
import PageHeader from '../../components/common/PageHeader';
import DataTable from '../../components/common/DataTable';
import StatusBadge from '../../components/common/StatusBadge';
import ErrorState from '../../components/common/ErrorState';
import { Card, CardContent } from '../../components/ui/card';
import { formatDate } from '../../lib/utils';
import { decimalAmount, minorUnits, money } from '../../lib/financeFormat';

// A registered agent's own commissions: totals by where each one stands, and the list by student. Totals are summed in whole cents
// from every commission (not just the page on screen); only the agent's own records are ever requested.
const STATUSES = ['NOT_ELIGIBLE', 'PENDING', 'ELIGIBLE', 'CLAIM_SUBMITTED', 'APPROVED', 'SCHEDULED', 'PAID', 'REJECTED'];
const GROUPS = [['Eligible', ['ELIGIBLE']], ['Pending', ['PENDING', 'CLAIM_SUBMITTED', 'APPROVED']], ['Scheduled', ['SCHEDULED']], ['Paid', ['PAID']]];
const PAGE_SIZE = 15;
const amountOf = (row) => decimalAmount(minorUnits(String(row.agentCommission ?? 0)) + minorUnits(String(row.bonusAmount ?? 0)));

export default function AgentCommissionDashboard() {
  const user = useAuthStore((state) => state.user);
  const [params, update] = useQueryParams();
  const page = Math.max(1, Number.parseInt(params.get('page') || '1', 10) || 1);
  const status = STATUSES.includes(params.get('status')) ? params.get('status') : '';
  const identity = `${user?.tenantId}:${user?.id}`;

  const fetchPage = useCallback((signal) => agentCommissionAPI.mine({ page, limit: PAGE_SIZE, status: status || undefined }, { signal }).then((response) => ({ rows: response.data.data || [], pagination: response.data.pagination })), [page, status]);
  const fetchAll = useCallback((signal) => agentCommissionAPI.mine({ page: 1, limit: 500 }, { signal }).then((response) => response.data.data || []), []);
  const list = useScopedQuery(`agent-commissions:${identity}:${page}:${status}`, fetchPage, { cache: true });
  const all = useScopedQuery(`agent-commissions-all:${identity}`, fetchAll, { cache: true });

  const totals = useMemo(() => {
    const byCurrency = new Map();
    for (const row of all.data || []) {
      const entry = byCurrency.get(row.currency) || Object.fromEntries(GROUPS.map(([label]) => [label, 0n]));
      for (const [label, statuses] of GROUPS) if (statuses.includes(row.status)) entry[label] += minorUnits(amountOf(row));
      byCurrency.set(row.currency, entry);
    }
    return [...byCurrency];
  }, [all.data]);

  const columns = [
    { key: 'student', label: 'Student', render: (value) => <div><p className="break-words font-medium">{value?.name}</p><p className="text-xs text-muted-foreground">{value?.reference}</p></div> },
    { key: 'university', label: 'University', render: (value) => value?.name || '—' },
    { key: 'application', label: 'Programme / Intake', render: (value) => <div><p>{value?.program || '—'}</p><p className="text-xs text-muted-foreground">{value?.intake || '—'}</p></div> },
    { key: 'commissionType', label: 'Type', render: (value) => String(value || '').replaceAll('_', ' ').toLowerCase().replace(/^./, (letter) => letter.toUpperCase()) },
    { key: 'agentCommission', label: 'Agent commission', cellClassName: 'whitespace-nowrap tabular-nums', render: (_value, row) => money(amountOf(row), row.currency) },
    { key: 'status', label: 'Status', render: (value) => <StatusBadge status={value} /> },
    { key: 'expectedPayoutDate', label: 'Expected payout', cellClassName: 'whitespace-nowrap tabular-nums', render: (value) => (value ? formatDate(value) : '—') },
  ];

  return <div className="space-y-6">
    <PageHeader title="Commission Dashboard" description="Your commissions and payout history." />
    {all.error && !all.data ? <ErrorState compact title="Totals could not be loaded" onRetry={all.reload} retrying={all.loading} />
      : totals.length === 0 && all.data ? null
        : totals.map(([currency, entry]) => <section key={currency} aria-label={`${currency} totals`} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {GROUPS.map(([label]) => <Card key={label}><CardContent className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="financial-value mt-1 text-xl font-bold">{money(decimalAmount(entry[label]), currency)}</p></CardContent></Card>)}
        </section>)}
    <label className="block text-xs font-medium text-muted-foreground">Status
      <select className="mt-1 block h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={status} onChange={(event) => update({ status: event.target.value || null, page: null })}>
        <option value="">All statuses</option>
        {STATUSES.map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ').toLowerCase().replace(/^./, (letter) => letter.toUpperCase())}</option>)}
      </select>
    </label>
    {list.error && !list.data ? <ErrorState title="Your commissions could not be loaded" message="Check your connection and try again." onRetry={list.reload} retrying={list.loading} />
      : <DataTable columns={columns} data={list.data?.rows || []} loading={!list.data} pagination={list.data?.pagination} onPageChange={(next) => update({ page: next <= 1 ? null : next })} emptyMessage={status ? 'No commissions with this status.' : 'No commissions yet.'} />}
  </div>;
}
