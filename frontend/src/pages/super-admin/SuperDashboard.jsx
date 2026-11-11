import { LoadingState, Skeleton } from "../../components/ui/loading";
import { useReducedMotion } from "framer-motion";
import { useState, useEffect, useCallback } from 'react';
import { Building2, Users, GraduationCap, FileText, TrendingUp } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { analyticsAPI } from '../../api/endpoints';
import KPICard from '../../components/common/KPICard';
import PageHeader from '../../components/common/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import StatusBadge from '../../components/common/StatusBadge';
import { timeAgo } from '../../lib/utils';
import { Button } from '../../components/ui/button';
import { useNavigate } from 'react-router-dom';

import { CHART_COLORS } from '../../lib/chartTheme';
const PLAN_COLORS = { STARTER: CHART_COLORS.primary, PROFESSIONAL: CHART_COLORS.cyan, ENTERPRISE: CHART_COLORS.violet };

export default function SuperDashboard() {
  const reducedMotion = useReducedMotion();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setData((await analyticsAPI.global()).data.data); }
    catch (err) { setError(err.response?.data?.message || 'Could not load platform overview.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const overview = data?.overview || {};
  const planData = (data?.byPlan || []).map((p) => ({
    name: p.plan,
    count: p._count.plan,
    color: PLAN_COLORS[p.plan] || CHART_COLORS.primary,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Overview"
        description="Monitor all tenants and platform health"
        actions={
          <Button onClick={() => navigate('/super-admin/tenants')}>
            Manage Tenants
          </Button>
        }
      />

      {error && <div role="alert" className="rounded-xl border border-destructive/25 p-4"><p>{error}</p><Button className="mt-3" variant="outline" onClick={load}>Retry</Button></div>}
      <section aria-labelledby="platform-actions" className="rounded-xl border border-border bg-card p-5"><h2 id="platform-actions" className="mb-3 text-sm font-semibold">Platform actions</h2><div className="flex flex-wrap gap-3"><Button variant="outline" onClick={() => navigate('/super-admin/approvals')}>Review company approvals</Button><Button variant="outline" onClick={() => navigate('/super-admin/activity')}>Review audit history</Button><Button variant="outline" onClick={() => navigate('/super-admin/tenants')}>Manage tenant access</Button></div></section>
      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KPICard
          title="Total Tenants"
          value={loading ? '—' : overview.totalTenants?.toLocaleString()}
          icon={Building2}
          color="navy"
          loading={loading}
          subtitle={`${overview.activeTenants || 0} active`}
        />
        <KPICard
          title="Total Users"
          value={loading ? '—' : overview.totalUsers?.toLocaleString()}
          icon={Users}
          color="blue"
          loading={loading}
        />
        <KPICard
          title="Total Students"
          value={loading ? '—' : overview.totalStudents?.toLocaleString()}
          icon={GraduationCap}
          color="green"
          loading={loading}
        />
        <KPICard
          title="Applications"
          value={loading ? '—' : overview.totalApplications?.toLocaleString()}
          icon={FileText}
          color="purple"
          loading={loading}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Plan distribution */}
        <Card>
          <CardHeader>
            <CardTitle>Tenants by Plan</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? <LoadingState label="Loading plan distribution…" variant="chart" /> : planData.length > 0 ? (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={planData} barSize={40}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
                  <YAxis tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid hsl(var(--border))',
                      background: 'hsl(var(--card))',
                    }}
                  />
                  <Bar isAnimationActive={!reducedMotion} animationDuration={450} dataKey="count" name="Tenants" radius={[4, 4, 0, 0]}>
                    {planData.map((entry, index) => (
                      <Cell key={index} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-52 items-center justify-center text-sm text-muted-foreground">
                No tenants yet
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent tenants */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Recent Tenants</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => navigate('/super-admin/tenants')}>
              View all
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="p-6 space-y-3">
                {[...Array(5)].map((_, i) => (
                  <Skeleton key={i} className="h-12 rounded-lg" />
                ))}
              </div>
            ) : (data?.recentTenants || []).length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">No tenants yet</p>
            ) : (
              <div className="divide-y divide-border">
                {(data?.recentTenants || []).map((tenant) => (
                  <button
                    key={tenant.id}
                    className="flex w-full items-center justify-between gap-3 px-6 py-3 text-left hover:bg-muted/30 transition-colors"
                    onClick={() => navigate(`/super-admin/tenants/${tenant.id}`)}
                  >
                    <div>
                      <p className="text-sm font-medium">{tenant.name}</p>
                      <p className="text-xs text-muted-foreground">{tenant.plan} · {timeAgo(tenant.createdAt)}</p>
                    </div>
                    <StatusBadge status={tenant.status} />
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
