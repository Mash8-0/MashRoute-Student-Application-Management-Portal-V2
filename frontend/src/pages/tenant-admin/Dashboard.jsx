import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import { ChevronRight, Plus, RefreshCw, UserPlus } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { analyticsAPI } from '../../api/endpoints';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import ErrorState from '../../components/common/ErrorState';
import AttentionQueue from '../../components/dashboard/AttentionQueue';
import Pipeline from '../../components/dashboard/Pipeline';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { LoadingState, Skeleton } from '../../components/ui/loading';
import { useScopedQuery } from '../../hooks/useScopedQuery';
import { useAuthStore } from '../../store/authStore';
import { getInitials, timeAgo } from '../../lib/utils';
import { CHART_COLORS } from '../../lib/chartTheme';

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
  const reducedMotion = useReducedMotion();
  const user = useAuthStore((state) => state.user);
  const identity = `${user?.tenantId}:${user?.id}`;
  const fetchOverview = useCallback((signal) => analyticsAPI.dashboard({ signal }).then((response) => response.data.data), []);
  const fetchAttention = useCallback((signal) => analyticsAPI.attention({ signal }).then((response) => response.data.data), []);
  const overview = useScopedQuery(`dashboard:${identity}`, fetchOverview, { cache: true });
  const attention = useScopedQuery(`attention:${identity}`, fetchAttention, { cache: true });
  const refreshing = overview.updating || attention.updating || overview.loading || attention.loading;
  const refresh = () => { overview.reload(); attention.reload(); };

  const data = overview.data;
  const monthly = Array.isArray(data?.monthlyApplications) ? data.monthlyApplications : [];
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ');
  const greetName = user?.role === 'TENANT_ADMIN' ? (user?.tenant?.name || fullName) : fullName;

  return <div className="space-y-6">
    <PageHeader
      leading={user?.role === 'TENANT_ADMIN' && user?.tenant && (
        <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
          {user.tenant.logo
            ? <img src={user.tenant.logo} alt={user.tenant.name || 'Company logo'} className="h-full w-full bg-white object-contain p-1" />
            : <span className="text-sm font-bold text-primary">{getInitials(user.tenant.name)}</span>}
        </div>
      )}
      title={`${greeting()}${greetName ? `, ${greetName}` : ''}`}
      description={attention.data?.asOf ? `Updated ${timeAgo(attention.data.asOf)}` : 'What needs attention, and where everything stands'}
      actions={<>
        <Button variant="ghost" size="sm" onClick={refresh} disabled={refreshing}><RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />Refresh</Button>
        <Button asChild variant="outline" size="sm"><Link to="/students/new"><UserPlus className="h-4 w-4" aria-hidden="true" />New student</Link></Button>
        <Button asChild size="sm"><Link to="/applications/new"><Plus className="h-4 w-4" aria-hidden="true" />New application</Link></Button>
      </>}
    />

    <AttentionQueue state={attention} />

    {overview.error && !data
      ? <ErrorState title="The pipeline could not be loaded" message={overview.error.response?.data?.message || 'Check your connection and try again.'} onRetry={overview.reload} retrying={overview.loading} />
      : <Pipeline byStatus={data?.applicationsByStatus} summary={data?.overview} loading={!data} />}

    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Recent applications</CardTitle>
          <Link to="/applications" className="flex items-center gap-1 text-xs font-medium text-primary hover:underline dark:text-indigo-300">View all <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" /></Link>
        </CardHeader>
        <CardContent className="p-0">
          {!data ? <div className="space-y-3 p-6">{[0, 1, 2, 3].map((row) => <Skeleton key={row} className="h-12 rounded-lg" />)}</div>
            : data.recentApplications.length === 0 ? <p className="py-12 text-center text-sm text-muted-foreground">No applications yet</p>
              : <ul className="divide-y divide-border">{data.recentApplications.map((application) => <li key={application.id}>
                <Link to={`/applications/${application.id}`} className="flex items-center justify-between gap-3 px-6 py-3 text-left outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                  <span className="min-w-0"><span className="block truncate text-sm font-medium">{application.student?.fullName}</span><span className="block truncate text-xs text-muted-foreground">{application.university?.name || 'No university yet'} · {application.referenceNo}</span></span>
                  <span className="shrink-0 text-right"><StatusBadge status={application.status} /><span className="mt-0.5 block text-[11px] text-muted-foreground">{timeAgo(application.createdAt)}</span></span>
                </Link>
              </li>)}</ul>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Staff workload</CardTitle>
          <Link to="/users" className="flex items-center gap-1 text-xs font-medium text-primary hover:underline dark:text-indigo-300">Manage staff <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" /></Link>
        </CardHeader>
        <CardContent>
          {!data ? <div className="space-y-3">{[0, 1, 2, 3].map((row) => <Skeleton key={row} className="h-10 rounded-lg" />)}</div>
            : data.agentPerformance.length === 0 ? <p className="py-12 text-center text-sm text-muted-foreground">No staff yet</p>
              : <ul className="space-y-1">{data.agentPerformance.map((member) => {
                const count = member._count?.assignedApplications || 0;
                const most = Math.max(...data.agentPerformance.map((row) => row._count?.assignedApplications || 0), 1);
                return <li key={member.id} className="space-y-1 rounded-lg px-2 py-1.5">
                  <div className="flex items-center justify-between text-xs"><span className="font-medium">{member.firstName} {member.lastName}</span><span className="tabular-nums text-muted-foreground">{count} active</span></div>
                  <div className="h-1.5 w-full rounded-full bg-muted" aria-hidden="true"><div className="h-1.5 rounded-full bg-primary transition-all motion-reduce:transition-none" style={{ width: `${(count / most) * 100}%` }} /></div>
                </li>;
              })}</ul>}
        </CardContent>
      </Card>
    </div>

    <Card>
      <CardHeader><CardTitle>Applications over time</CardTitle></CardHeader>
      <CardContent>
        {!data ? <LoadingState label="Loading application trend…" variant="chart" />
          : monthly.length > 0 ? <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={monthly}>
              <defs><linearGradient id="applicationsFill" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor={CHART_COLORS.primary} stopOpacity={0.15} /><stop offset="95%" stopColor={CHART_COLORS.primary} stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
              <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid hsl(var(--border))', background: 'hsl(var(--card))', boxShadow: '0 4px 12px rgb(0 0 0 / 0.08)' }} />
              <Area isAnimationActive={!reducedMotion} animationDuration={450} type="monotone" dataKey="count" name="Applications" stroke={CHART_COLORS.primary} strokeWidth={2} fill="url(#applicationsFill)" />
            </AreaChart>
          </ResponsiveContainer>
            : <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">No applications in the last six months</div>}
      </CardContent>
    </Card>
  </div>;
}
