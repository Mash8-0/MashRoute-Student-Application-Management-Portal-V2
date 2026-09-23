import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { revenueAPI, universityAPI, agentAPI, userAPI } from '../../api/endpoints';
import { useAuthStore } from '../../store/authStore';
import { toast } from '../../components/ui/toast';
import RevenueFilters from '../../components/revenue/RevenueFilters';
import RevenueTrendChart from '../../components/revenue/RevenueTrendChart';
import RevenueByUniversityTable from '../../components/revenue/RevenueByUniversityTable';
import StaffAgentPerformanceTable from '../../components/revenue/StaffAgentPerformanceTable';
import RevenueTransactionTable from '../../components/revenue/RevenueTransactionTable';
import RevenueTransactionDrawer from '../../components/revenue/RevenueTransactionDrawer';
import EarnerProfileDrawer from '../../components/revenue/EarnerProfileDrawer';
import { money, dateRangePreset } from '../../lib/revenue';

const ADMIN_KPIS = [
  { key: 'totalCollected', label: 'Total Collected' },
  { key: 'grossRevenue', label: 'Gross Revenue', tone: 'text-primary' },
  { key: 'agentCommission', label: 'Agent Commission', tone: 'text-amber-600' },
  { key: 'staffIncentive', label: 'Staff Incentive', tone: 'text-amber-600' },
  { key: 'otherExpenses', label: 'Other Expenses' },
  { key: 'refunds', label: 'Refunds' },
  { key: 'netRevenue', label: 'Net Revenue', tone: 'text-emerald-600' },
  { key: 'outstandingRevenue', label: 'Outstanding Revenue', tone: 'text-rose-500' },
];
const AGENT_KPIS = [
  { key: 'totalCollected', label: 'Revenue Generated', tone: 'text-primary', useGross: true },
  { key: 'myCommission', label: 'My Commission', tone: 'text-amber-600' },
  { key: 'outstandingRevenue', label: 'Outstanding' },
];
const STAFF_KPIS = [
  { key: 'totalCollected', label: 'Revenue Generated', tone: 'text-primary', useGross: true },
  { key: 'myIncentive', label: 'My Incentive', tone: 'text-amber-600' },
  { key: 'outstandingRevenue', label: 'Outstanding' },
];

export default function RevenueEarningsTab() {
  const { user } = useAuthStore();
  const isAdmin = ['TENANT_ADMIN', 'SUPER_ADMIN'].includes(user?.role);
  const kpiSet = isAdmin ? ADMIN_KPIS : user?.role === 'REGISTERED_AGENT' ? AGENT_KPIS : STAFF_KPIS;

  const [filters, setFilters] = useState({ preset: 'THIS_MONTH', ...dateRangePreset('THIS_MONTH') });
  const [summary, setSummary] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [universities, setUniversities] = useState([]);
  const [agents, setAgents] = useState([]);
  const [staff, setStaff] = useState([]);
  const [openEntryId, setOpenEntryId] = useState(null);
  const [openEarner, setOpenEarner] = useState(null);

  useEffect(() => {
    universityAPI.list({ limit: 200 }).then((res) => setUniversities(res.data.data || [])).catch(() => {});
    if (isAdmin) {
      agentAPI.list({ limit: 200, status: 'ACTIVE' }).then((res) => setAgents(res.data.data || [])).catch(() => {});
      userAPI.list({ limit: 200, role: 'STAFF' }).then((res) => setStaff(res.data.data || [])).catch(() => {});
    }
  }, [isAdmin]);

  const loadSummary = () => {
    setLoadingSummary(true);
    revenueAPI.summary(filters).then((res) => setSummary(res.data.data)).catch(() => toast.error('Failed to load revenue summary')).finally(() => setLoadingSummary(false));
  };
  useEffect(loadSummary, [filters]);

  const refreshAll = async () => { loadSummary(); };

  return (
    <div className="space-y-5">
      <RevenueFilters filters={filters} onChange={setFilters} universities={universities} agents={agents} staff={staff} showSearch />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {loadingSummary ? (
          <div className="col-span-full flex h-20 items-center justify-center rounded-xl border border-border bg-card"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
        ) : kpiSet.map(({ key, label, tone, useGross }) => (
          <div key={key} className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
            <p className={`mt-0.5 text-lg font-bold tabular-nums ${tone || ''}`}>{summary ? money(useGross ? summary.grossRevenue : summary[key]) : '—'}</p>
          </div>
        ))}
      </div>

      {isAdmin && <RevenueTrendChart filters={filters} />}
      {isAdmin && <RevenueByUniversityTable filters={filters} />}
      {isAdmin && <StaffAgentPerformanceTable filters={filters} onSelect={(row) => setOpenEarner({ type: row.role === 'Agent' ? 'agent' : 'staff', id: row.id })} />}

      <RevenueTransactionTable filters={filters} isAdmin={isAdmin} onOpen={(row) => setOpenEntryId(row.id)} />

      {openEntryId && <RevenueTransactionDrawer id={openEntryId} isAdmin={isAdmin} onClose={() => setOpenEntryId(null)} onChanged={refreshAll} />}
      {openEarner && <EarnerProfileDrawer type={openEarner.type} id={openEarner.id} isAdmin={isAdmin} onClose={() => setOpenEarner(null)} />}
    </div>
  );
}
