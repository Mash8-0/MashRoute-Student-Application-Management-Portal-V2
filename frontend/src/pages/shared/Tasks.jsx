import { useCallback } from 'react';
import TasksPanel from '../../components/workspace/TasksPanel';
import AttentionQueue from '../../components/dashboard/AttentionQueue';
import Pipeline from '../../components/dashboard/Pipeline';
import UpcomingDeadlines from '../../components/dashboard/UpcomingDeadlines';
import PageHeader from '../../components/common/PageHeader';
import ErrorState from '../../components/common/ErrorState';
import { analyticsAPI } from '../../api/endpoints';
import { useScopedQuery } from '../../hooks/useScopedQuery';
import { useAuthStore } from '../../store/authStore';

export default function Tasks() {
  const user = useAuthStore((state) => state.user);
  const identity = `${user?.tenantId}:${user?.id}`;

  const fetchOverview = useCallback(
    (signal) => analyticsAPI.dashboard({ signal }).then((res) => res.data.data),
    []
  );
  const fetchAttention = useCallback(
    (signal) => analyticsAPI.attention({ signal }).then((res) => res.data.data),
    []
  );
  const fetchDeadlines = useCallback(
    (signal) => analyticsAPI.upcomingDeadlines({ signal }).then((res) => res.data.data),
    []
  );

  const overview = useScopedQuery(`tasks-pipeline:${identity}`, fetchOverview, { cache: true });
  const attention = useScopedQuery(`attention:${identity}`, fetchAttention, { cache: true });
  const deadlines = useScopedQuery(`deadlines:${identity}`, fetchDeadlines, { cache: true });

  const data = overview.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tasks"
        description="Pipeline blockers, missing application documents, upcoming deadlines, and checklist tasks."
      />

      {/* Admissions Pipeline with connected gradient route */}
      {overview.error && !data ? (
        <ErrorState
          title="The pipeline could not be loaded"
          message={overview.error.response?.data?.message || 'Check your connection and try again.'}
          onRetry={overview.reload}
          retrying={overview.loading}
        />
      ) : (
        <Pipeline byStatus={data?.applicationsByStatus} loading={!data} />
      )}

      {/* Two-column grid: Needs attention (wide) + Upcoming deadlines (narrow) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_1fr]">
        <AttentionQueue state={attention} />
        <UpcomingDeadlines state={deadlines} />
      </div>

      {/* Task management checklist & status panel */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">Assigned Tasks</h2>
        <TasksPanel />
      </section>
    </div>
  );
}
