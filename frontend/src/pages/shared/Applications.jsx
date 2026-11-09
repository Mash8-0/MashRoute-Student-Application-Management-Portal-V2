import { applicationStageLabel } from '../../lib/applicationFlow';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search, RefreshCw, Wifi, ArrowUpRight, FolderOpen, X } from 'lucide-react';
import { motion } from 'framer-motion';
import { applicationAPI } from '../../api/endpoints';
import { WorkspaceHeader } from '../../components/workspace/ApplicationWorkspace';
import DataTable from '../../components/common/DataTable';
import StatusBadge from '../../components/common/StatusBadge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select';
import { useAuthStore } from '../../store/authStore';
import { formatDate, formatStatusLabel, APPLICATION_STATUSES, getPriorityColor } from '../../lib/utils';

export default function Applications() {
  const [applications, setApplications] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const requestId = useRef(0);
  const [error, setError] = useState('');
  // Allow deep-linking a status filter from the dashboard (e.g. /applications?status=COMPLETED)
  const statusFilter = searchParams.get('status') || 'all';
  const setStatusFilter = (value) => { setPage(1); setSearchParams(prev => { const next = new URLSearchParams(prev); value === 'all' ? next.delete('status') : next.set('status', value); return next; }); };
  useEffect(() => { const timer = setTimeout(() => { setDebouncedSearch(search); setPage(1); }, 300); return () => clearTimeout(timer); }, [search]);
  const [liveUpdate, setLiveUpdate] = useState(false);
  const navigate = useNavigate();
  const { user } = useAuthStore();

  const canCreate = ['TENANT_ADMIN', 'STAFF', 'REGISTERED_AGENT', 'SUPER_ADMIN'].includes(user?.role);

  const fetchApplications = useCallback(async (silent = false) => {
    const currentRequest = ++requestId.current;
    if (!silent) setLoading(true);
    setError('');
    try {
      const params = { page, limit: 15, search: debouncedSearch || undefined, status: statusFilter !== 'all' ? statusFilter : undefined };
      const res = await applicationAPI.list(params);
      if (currentRequest !== requestId.current) return;
      setApplications(res.data.data || []);
      setPagination(res.data.pagination);
    } catch {
      if (currentRequest === requestId.current) setError('Applications could not be loaded. Please try again.');
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [page, debouncedSearch, statusFilter]);

  useEffect(() => { fetchApplications(); }, [fetchApplications]);
  useEffect(() => () => { requestId.current += 1; }, []);

  // Live socket events — refresh list silently when status changes or new app arrives
  useEffect(() => {
    let liveTimer;
    const handleStatusChange = () => {
      setLiveUpdate(true);
      fetchApplications(true);
      clearTimeout(liveTimer);
      liveTimer = setTimeout(() => setLiveUpdate(false), 2000);
    };
    window.addEventListener('mashroute:statusChanged', handleStatusChange);
    window.addEventListener('mashroute:applicationCreated', handleStatusChange);
    return () => {
      clearTimeout(liveTimer);
      window.removeEventListener('mashroute:statusChanged', handleStatusChange);
      window.removeEventListener('mashroute:applicationCreated', handleStatusChange);
    };
  }, [fetchApplications]);

  const columns = [
    {
      key: 'referenceNo',
      label: 'Reference',
      render: (val) => <span className="font-mono text-xs font-semibold text-primary">{val}</span>,
    },
    {
      key: 'student',
      label: 'Student',
      render: (val) => (
        <div>
          <p className="text-sm font-medium">{val?.fullName}</p>
          <p className="text-xs text-muted-foreground">{val?.nationality}</p>
        </div>
      ),
    },
    {
      key: 'university',
      label: 'University',
      render: (val) => (
        <div>
          <p className="text-sm">{val?.name || '—'}</p>
          <p className="text-xs text-muted-foreground">{val?.country || ''}</p>
        </div>
      ),
    },
    {
      key: 'program',
      label: 'Program',
      render: (val, row) => (
        <div>
          <p className="text-sm">{val || '—'}</p>
          <p className="text-xs text-muted-foreground">{row.campus || row.intakeRecord?.campusName || row.campusCode || ''}</p>
        </div>
      ),
    },
    {
      key: 'intake',
      label: 'Intake',
      render: (val, row) => <span className="text-sm">{val || row.intakeYear || '—'}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (val, row) => (
        <div className="flex flex-col gap-1">
          <StatusBadge status={val} label={applicationStageLabel(row)} />
        </div>
      ),
    },
    {
      key: 'priority',
      label: 'Priority',
      render: (val) => (
        <span className={`text-xs font-semibold ${getPriorityColor(val)}`}>{val}</span>
      ),
    },
    {
      key: 'agent',
      label: 'Agent',
      render: (val) => val
        ? <span className="text-sm">{val.firstName} {val.lastName}</span>
        : <span className="text-xs text-muted-foreground">—</span>,
    },
    {
      key: 'createdAt',
      label: 'Created',
      render: (val) => <span className="text-xs text-muted-foreground">{formatDate(val)}</span>,
    },
    {
      key: 'id',
      label: '',
      render: (val) => (
        <Button variant="ghost" size="sm" onClick={() => navigate(`/applications/${val}`)} className="text-xs">
          View
        </Button>
      ),
    },
  ];

  return (
    <div className="application-workspace profile-components">
      <WorkspaceHeader
        title="Applications"
        description="Track every application from admin review through university, payment, EMGS and arrival."
        actions={
          <div className="flex items-center gap-2">
            {liveUpdate && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700"
              >
                <Wifi className="h-3 w-3" />
                Live update
              </motion.div>
            )}
            {canCreate && (
              <Button onClick={() => navigate('/applications/new')}>
                <Plus className="h-4 w-4" />
                New Application
              </Button>
            )}
          </div>
        }
      />

      <div className="application-filter-bar">
        <div className="relative flex-1 min-w-48 max-w-lg">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search applications" placeholder="Search by student, passport, or reference…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger aria-label="Application status" className="w-48 h-10">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {['DRAFT', ...APPLICATION_STATUSES].map((s) => (
              <SelectItem key={s} value={s}>{s === 'DRAFT' ? 'Draft' : formatStatusLabel(s)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" onClick={() => fetchApplications()} disabled={loading} className="h-10">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {(search || statusFilter !== 'all') && <div className="mb-4 flex items-center gap-3 text-xs text-muted-foreground"><span>Filtered results</span><Button variant="ghost" size="sm" onClick={() => { setSearch(''); setStatusFilter('all'); }}><X size={13} /> Clear filters</Button></div>}
      <div className="application-list-caption"><strong>Application records <span className="ml-2 text-xs font-normal text-muted-foreground">{pagination?.total ?? '—'}</span></strong><span>Open a record to continue its journey</span></div>
      {error && <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm"><span>{error}</span><Button variant="outline" size="sm" onClick={() => fetchApplications()}>Try again</Button></div>}
      <div className={loading ? '' : 'application-desktop-records'}><DataTable
        columns={columns}
        data={applications}
        loading={loading}
        pagination={pagination}
        onPageChange={setPage}
        emptyMessage={error ? "Application records are unavailable." : search || statusFilter !== 'all' ? "No matching applications. Try another search or clear the filters." : "No applications yet. Create a draft to begin."}
      /></div>
      {!loading && <div className="application-mobile-records">{applications.map(app => <article key={app.id} className="application-mobile-record">
        <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-mono text-[11px] font-semibold text-primary">{app.referenceNo}</span><StatusBadge status={app.status} label={applicationStageLabel(app)} /></div>
        <h3>{app.student?.fullName || 'Student application'}</h3><p>{app.university?.name || 'University not selected'}</p><p>{app.program || 'Course not selected'} · {app.intake || app.intakeYear || 'Intake pending'}</p>
        <div className="mt-4 flex items-center justify-between border-t border-border pt-3"><span className="text-[11px] text-muted-foreground">{formatDate(app.createdAt)}</span><Button variant="ghost" size="sm" onClick={() => navigate(`/applications/${app.id}`)}>Open application <ArrowUpRight size={14} /></Button></div>
      </article>)}
      {!applications.length && <div className="application-empty"><FolderOpen size={30} /><h3>{error ? 'Records unavailable' : 'No applications found'}</h3><p>{error ? 'Use Try again above to reload.' : 'Create a new application or adjust your search and filters.'}</p></div>}
      {pagination?.totalPages > 1 && <div className="flex items-center justify-between gap-3"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={!pagination.hasPrevPage}>Previous</Button><span className="text-xs">Page {pagination.page} of {pagination.totalPages}</span><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={!pagination.hasNextPage}>Next</Button></div>}
      </div>}
    </div>
  );
}
