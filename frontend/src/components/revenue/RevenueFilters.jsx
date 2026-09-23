import { Search } from 'lucide-react';
import { Input } from '../ui/input';
import { DATE_RANGE_OPTIONS, PAYMENT_CATEGORIES, REVENUE_STATUSES, dateRangePreset, label } from '../../lib/revenue';

const select = 'h-9 rounded-md border border-input bg-background px-2.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export default function RevenueFilters({ filters, onChange, universities = [], agents = [], staff = [], showSearch = false }) {
  const set = (patch) => onChange({ ...filters, ...patch });

  const onPreset = (preset) => {
    if (preset === 'CUSTOM') return set({ preset });
    set({ preset, ...dateRangePreset(preset) });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select className={select} value={filters.preset || 'THIS_MONTH'} onChange={(e) => onPreset(e.target.value)}>
        {DATE_RANGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {filters.preset === 'CUSTOM' && (
        <>
          <input type="date" className={select} value={filters.dateFrom ? filters.dateFrom.slice(0, 10) : ''} onChange={(e) => set({ dateFrom: e.target.value ? new Date(e.target.value).toISOString() : undefined })} />
          <input type="date" className={select} value={filters.dateTo ? filters.dateTo.slice(0, 10) : ''} onChange={(e) => set({ dateTo: e.target.value ? new Date(e.target.value).toISOString() : undefined })} />
        </>
      )}
      <select className={select} value={filters.universityId || ''} onChange={(e) => set({ universityId: e.target.value || undefined })}>
        <option value="">All Universities</option>
        {universities.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
      </select>
      {agents.length > 0 && (
        <select className={select} value={filters.agentId || ''} onChange={(e) => set({ agentId: e.target.value || undefined })}>
          <option value="">All Agents</option>
          {agents.map((a) => <option key={a.id} value={a.id}>{a.displayName}</option>)}
        </select>
      )}
      {staff.length > 0 && (
        <select className={select} value={filters.staffId || ''} onChange={(e) => set({ staffId: e.target.value || undefined })}>
          <option value="">All Staff</option>
          {staff.map((s) => <option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>)}
        </select>
      )}
      <select className={select} value={filters.paymentCategory || ''} onChange={(e) => set({ paymentCategory: e.target.value || undefined })}>
        <option value="">All Payment Types</option>
        {PAYMENT_CATEGORIES.map((c) => <option key={c} value={c}>{label(c)}</option>)}
      </select>
      <select className={select} value={filters.status || ''} onChange={(e) => set({ status: e.target.value || undefined })}>
        <option value="">All Revenue Status</option>
        {REVENUE_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
      </select>
      {showSearch && (
        <div className="relative min-w-48 flex-1">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-9 pl-8 text-xs" placeholder="Search student, passport..." value={filters.search || ''} onChange={(e) => set({ search: e.target.value || undefined })} />
        </div>
      )}
    </div>
  );
}
