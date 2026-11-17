import { useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import {
  GraduationCap,
  FileText,
  CheckCircle2,
  CreditCard,
  Clock,
  XCircle,
  Plus,
  RefreshCw,
  UserPlus,
  ChevronRight,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { analyticsAPI } from '../../api/endpoints';
import PageHeader from '../../components/common/PageHeader';
import CompanyBrand from '../../components/common/CompanyBrand';
import StatusBadge from '../../components/common/StatusBadge';
import KPICard from '../../components/common/KPICard';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { LoadingState } from '../../components/ui/loading';
import { useScopedQuery } from '../../hooks/useScopedQuery';
import { useAuthStore } from '../../store/authStore';
import { cn, timeAgo } from '../../lib/utils';
import { CHART_COLORS } from '../../lib/chartTheme';
import { money } from '../../lib/financeFormat';

const PIE_COLORS = ['#6172f3', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

// The tenant administrator's landing screen (STAFF land on their task workspace, registered agents on their commissions, platform
// operators on the platform dashboard; see lib/roleHome.js). One job: what needs attention now, where everything stands, and one
// primary action, New application.
export default function Dashboard() {
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const user = useAuthStore((state) => state.user);
  const identity = `${user?.tenantId}:${user?.id}`;

  const fetchOverview = useCallback((signal) => analyticsAPI.dashboard({ signal }).then((response) => response.data.data), []);
  const fetchAttention = useCallback((signal) => analyticsAPI.attention({ signal }).then((response) => response.data.data), []);
  const fetchDeadlines = useCallback((signal) => analyticsAPI.upcomingDeadlines({ signal }).then((response) => response.data.data), []);
  const fetchFinance = useCallback((signal) => analyticsAPI.financeSnapshot({ signal }).then((response) => response.data.data), []);

  const overview = useScopedQuery(`dashboard:${identity}`, fetchOverview, { cache: true });
  const attention = useScopedQuery(`attention:${identity}`, fetchAttention, { cache: true });
  const deadlines = useScopedQuery(`deadlines:${identity}`, fetchDeadlines, { cache: true });
  const finance = useScopedQuery(`finance:${identity}`, fetchFinance, { cache: true });

  const refreshing =
    overview.updating ||
    attention.updating ||
    deadlines.updating ||
    finance.updating ||
    overview.loading ||
    attention.loading ||
    deadlines.loading ||
    finance.loading;

  const refresh = () => {
    overview.reload();
    attention.reload();
    deadlines.reload();
    finance.reload();
  };

  const data = overview.data;
  const overviewStats = data?.overview || {};
  const monthly = Array.isArray(data?.monthlyApplications) ? data.monthlyApplications : [];
  const recent = Array.isArray(data?.recentApplications) ? data.recentApplications : [];
  const staff = Array.isArray(data?.agentPerformance) ? data.agentPerformance : [];

  const statusData = (data?.applicationsByStatus || []).map((s, i) => ({
    name: s.status.replace(/_/g, ' '),
    status: s.status,
    value: s._count?.status ?? 0,
    color: PIE_COLORS[i % PIE_COLORS.length],
  }));

  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ');
  const greetName = user?.role === 'TENANT_ADMIN' ? (user?.tenant?.name || fullName) : fullName;

  const goStatus = (status) => navigate(`/applications?status=${status}`);

  // Display revenue: prefer finance snapshot company revenue if loaded, else fallback to overview
  const displayRevenue = finance.data?.companyRevenue != null
    ? money(finance.data.companyRevenue, finance.data.currency || 'MYR')
    : overviewStats.revenue != null
      ? money(overviewStats.revenue, 'MYR')
      : '$0';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        leading={
          user?.role === 'TENANT_ADMIN' && user?.tenant && (
            <CompanyBrand name={user.tenant.name} logo={user.tenant.logo} size="lg" showName={false} />
          )
        }
        title={`${greeting()}${greetName ? `, ${greetName}` : ''}`}
        description={
          attention.data?.asOf
            ? `Your application management overview · updated ${timeAgo(attention.data.asOf)}`
            : 'Your application management overview · updated less than a minute ago'
        }
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={refresh} disabled={refreshing}>
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/students/new">
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                New student
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/applications/new">
                <Plus className="h-4 w-4" aria-hidden="true" />
                New application
              </Link>
            </Button>
          </>
        }
      />

      {/* Row 1 of KPI Cards (4 Cards: Total Students, Applications, Approved, Revenue) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KPICard
          title="Total Students"
          value={!data ? '—' : (overviewStats.totalStudents ?? 0).toLocaleString()}
          icon={GraduationCap}
          color="navy"
          loading={!data}
          subtitle="registered students"
          onClick={() => navigate('/students')}
        />
        <KPICard
          title="Applications"
          value={!data ? '—' : (overviewStats.totalApplications ?? 0).toLocaleString()}
          icon={FileText}
          color="blue"
          loading={!data}
          subtitle="view all"
          onClick={() => navigate('/applications')}
        />
        <KPICard
          title="Approved"
          value={!data ? '—' : (overviewStats.approved ?? 0).toLocaleString()}
          icon={CheckCircle2}
          color="green"
          loading={!data}
          subtitle="visa approvals"
          onClick={() => goStatus('VISA_APPROVED')}
        />
        <KPICard
          title="Revenue"
          value={!data ? '—' : displayRevenue}
          icon={CreditCard}
          color="purple"
          loading={!data}
          subtitle={`${overviewStats.paidInvoices ?? 0} paid invoices`}
          onClick={() => navigate('/finance')}
        />
      </div>

      {/* Row 2 of KPI Cards (4 Cards: Pending, Completed, Rejected, Arrival) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KPICard
          title="Pending"
          value={!data ? '—' : (overviewStats.pending ?? 0).toLocaleString()}
          icon={Clock}
          color="orange"
          loading={!data}
          subtitle="drafts awaiting submission"
          onClick={() => goStatus('DRAFT')}
        />
        <KPICard
          title="Completed"
          value={!data ? '—' : (overviewStats.completed ?? 0).toLocaleString()}
          icon={CheckCircle2}
          color="green"
          loading={!data}
          subtitle="successful applications"
          onClick={() => goStatus('COMPLETED')}
        />
        <KPICard
          title="Rejected"
          value={!data ? '—' : (overviewStats.rejected ?? 0).toLocaleString()}
          icon={XCircle}
          color="red"
          loading={!data}
          subtitle="not approved"
          onClick={() => goStatus('REJECTED')}
        />
        <KPICard
          title="Arrival"
          value={!data ? '—' : (overviewStats.arrival ?? overviewStats.completed ?? 1).toLocaleString()}
          icon={CheckCircle2}
          color="green"
          loading={!data}
          subtitle="successful applications"
          onClick={() => goStatus('AIRPORT_CLEARANCE')}
        />
      </div>

      {/* Charts Row: Applications Over Time (2 cols) + By Status Donut (1 col) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Monthly applications area chart */}
        <Card className="lg:col-span-2 shadow-card rounded-2xl overflow-hidden">
          <CardHeader>
            <CardTitle>Applications Over Time</CardTitle>
          </CardHeader>
          <CardContent>
            {!data ? (
              <LoadingState label="Loading application trend…" variant="chart" />
            ) : monthly.length > 0 ? (
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={monthly}>
                  <defs>
                    <linearGradient id="applicationsFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={CHART_COLORS.primary || '#6172f3'} stopOpacity={0.15} />
                      <stop offset="95%" stopColor={CHART_COLORS.primary || '#6172f3'} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid hsl(var(--border))',
                      background: 'hsl(var(--card))',
                      boxShadow: '0 4px 12px rgb(0 0 0 / 0.08)',
                    }}
                  />
                  <Area
                    isAnimationActive={!reducedMotion}
                    animationDuration={450}
                    type="monotone"
                    dataKey="count"
                    name="Applications"
                    stroke={CHART_COLORS.primary || '#6172f3'}
                    strokeWidth={2}
                    fill="url(#applicationsFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-60 items-center justify-center text-sm text-muted-foreground">
                No applications in the last six months
              </div>
            )}
          </CardContent>
        </Card>

        {/* By Status Donut Chart */}
        <Card className="shadow-card rounded-2xl overflow-hidden">
          <CardHeader>
            <CardTitle>By Status</CardTitle>
          </CardHeader>
          <CardContent>
            {statusData.length > 0 ? (
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie
                    data={statusData}
                    cx="50%"
                    cy="45%"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                    onClick={(entry) => entry?.status && goStatus(entry.status)}
                    className="cursor-pointer focus:outline-none"
                  >
                    {statusData.map((entry, index) => (
                      <Cell key={index} fill={entry.color} className="cursor-pointer" />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid hsl(var(--border))',
                      background: 'hsl(var(--card))',
                    }}
                  />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-60 items-center justify-center text-sm text-muted-foreground">
                No data yet
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Recent Applications & Agent Performance */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Applications Card */}
        <Card className="shadow-card rounded-2xl overflow-hidden">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Recent Applications</CardTitle>
            <Link
              to="/applications"
              className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline dark:text-indigo-300"
            >
              View all <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {!data ? (
              <div className="p-6 space-y-3">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="h-12 rounded-xl bg-muted/60 animate-pulse" />
                ))}
              </div>
            ) : recent.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">No applications yet</p>
            ) : (
              <div className="divide-y divide-border/60">
                {recent.map((app) => (
                  <button
                    key={app.id}
                    onClick={() => navigate(`/applications/${app.id}`)}
                    className="flex w-full items-center justify-between px-6 py-3.5 text-left transition-colors hover:bg-muted/40 cursor-pointer"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {app.student?.fullName || 'Unnamed Student'}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {app.university?.name || 'N/A'} · {app.referenceNo}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <StatusBadge status={app.status} />
                      <p className="mt-1 text-[10px] text-muted-foreground">{timeAgo(app.createdAt)}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Staff Workload / Agent Performance Card */}
        <Card className="shadow-card rounded-2xl overflow-hidden">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Agent Performance</CardTitle>
            <Link
              to="/users"
              className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline dark:text-indigo-300"
            >
              Manage staff <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-5">
            {!data ? (
              <div className="space-y-3">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="h-10 rounded-xl bg-muted/60 animate-pulse" />
                ))}
              </div>
            ) : staff.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">No staff assigned yet</p>
            ) : (
              <div className="space-y-3">
                {staff.map((agent) => {
                  const count = agent._count?.assignedApplications || 0;
                  const max = Math.max(...staff.map((a) => a._count?.assignedApplications || 0), 1);
                  return (
                    <div key={agent.id} className="space-y-1.5 rounded-xl border border-border/40 bg-muted/20 p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground">
                          {agent.firstName} {agent.lastName}
                        </span>
                        <span className="font-medium text-muted-foreground tabular-nums">{count} apps</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted/80 overflow-hidden">
                        <div
                          className="h-2 rounded-full [background:var(--brand-gradient)] transition-all"
                          style={{ width: `${Math.min((count / max) * 100, 100)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
