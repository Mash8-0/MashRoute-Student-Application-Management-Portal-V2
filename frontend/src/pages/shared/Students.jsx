import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { studentAPI } from '../../api/endpoints';
import PageHeader from '../../components/common/PageHeader';
import DataTable from '../../components/common/DataTable';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import StatusBadge from '../../components/common/StatusBadge';
import StudentAvatar from '../../components/common/StudentAvatar';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { useAuthStore } from '../../store/authStore';
import { studentUniqueId } from '../../lib/utils';
import { toast } from '../../components/ui/toast';

export default function Students() {
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('search') || '';
  const page = Math.max(1, parseInt(searchParams.get('page'), 10) || 1);

  const [students, setStudents] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState(null);
  const [searchInput, setSearchInput] = useState(search);

  const navigate = useNavigate();
  const { user } = useAuthStore();
  const canCreate = ['TENANT_ADMIN', 'STAFF', 'SUPER_ADMIN'].includes(user?.role);

  // Sync internal search input with URL search param
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    setFailure(null);
    try {
      const res = await studentAPI.list({
        page,
        limit: 15,
        search: search || undefined,
      });
      setStudents(res.data?.data || []);
      setPagination(res.data?.pagination || null);
    } catch (err) {
      setFailure(err);
      toast.error('Failed to load students');
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents]);

  const updateSearch = (value) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set('search', value);
        else next.delete('search');
        next.set('page', '1');
        return next;
      },
      { replace: true }
    );
  };

  const handlePageChange = (newPage) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('page', String(newPage));
      return next;
    });
  };

  const columns = [
    {
      key: 'fullName',
      label: 'Student Name',
      render: (val, row) => (
        <div className="flex items-center gap-3">
          <StudentAvatar student={row} documents={row.documents || []} size="sm" className="h-8 w-8" />
          <div className="min-w-0">
            <Link
              to={`/students/${row.id}`}
              className="font-medium text-foreground hover:text-primary hover:underline"
              onClick={(e) => e.stopPropagation()}
            >
              {val}
            </Link>
            <p className="truncate text-xs text-muted-foreground">{row.email || row.phone || '—'}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'reference',
      label: 'Reference',
      render: (_val, row) => (
        <span className="font-mono text-xs tabular-nums text-primary dark:text-indigo-300">
          {row.passportNumber || studentUniqueId(row)}
        </span>
      ),
    },
    {
      key: 'nationality',
      label: 'Nationality',
      render: (val) => <span className="text-sm">{val || '—'}</span>,
    },
    {
      key: 'intake',
      label: 'Intake',
      render: (_val, row) => {
        const app = row.applications?.[0];
        const intakeText =
          [app?.intake, app?.intakeYear].filter(Boolean).join(' ') || row.intake || '—';
        return <span className="text-xs text-muted-foreground">{intakeText}</span>;
      },
    },
    {
      key: 'status',
      label: 'Status',
      render: (_val, row) => {
        const status = row.profileCompletedAt
          ? 'COMPLETED'
          : row.status || row.applications?.[0]?.status || 'DRAFT';
        return <StatusBadge status={status} />;
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Students"
        description={`${pagination?.total ?? '—'} registered students`}
        actions={
          canCreate && (
            <Button onClick={() => navigate('/students/new')}>
              <Plus className="h-4 w-4" />
              Add Student
            </Button>
          )
        }
      />

      <div className="relative max-w-xs">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search by name, passport..."
          value={searchInput}
          onChange={(e) => {
            setSearchInput(e.target.value);
            updateSearch(e.target.value);
          }}
          className="pl-9 h-9"
          aria-label="Search students"
        />
      </div>

      {failure ? (
        <ErrorState
          title="Students could not be loaded"
          message={failure.response?.data?.message || 'Check your connection and try again.'}
          onRetry={fetchStudents}
          retrying={loading}
        />
      ) : !loading && students.length === 0 ? (
        search ? (
          <EmptyState
            title="No matching students"
            description={`No students matched "${search}". Try searching by another name or passport number.`}
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchInput('');
                  updateSearch('');
                }}
              >
                Clear search
              </Button>
            }
          />
        ) : (
          <EmptyState
            title="No students yet"
            description="Add your first student to begin managing applications and profile records."
            action={
              canCreate && (
                <Button size="sm" onClick={() => navigate('/students/new')}>
                  <Plus className="h-4 w-4" />
                  Add Student
                </Button>
              )
            }
          />
        )
      ) : (
        <DataTable
          columns={columns}
          data={students}
          loading={loading}
          pagination={pagination}
          onPageChange={handlePageChange}
          onRowClick={(row) => navigate(`/students/${row.id}`)}
          emptyMessage="No students found"
        />
      )}
    </div>
  );
}
