import { Link, useNavigate } from 'react-router-dom';
import SlidingTabIndicator from '../ui/SlidingTabIndicator';
import { cn } from '../../lib/utils';

// Sections of one record (a student, an application). Each section is a real address, so it can be linked to, reloaded and
// returned to with Back. Wide screens get tabs; phones get a labelled list, because eight tab names never fit a phone and a
// select shows all of them at once.
export default function SectionTabs({ label = 'Section', scope, tabs, active, to }) {
  const navigate = useNavigate();
  const current = tabs.find((tab) => tab.key === active) || tabs[0];
  return <div>
    <div className="sm:hidden">
      <label className="mb-1 block text-xs font-medium text-muted-foreground" htmlFor={`${scope}-select`}>{label}</label>
      <select id={`${scope}-select`} value={current.key} onChange={(event) => navigate(to(event.target.value), { replace: true })}
        className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {tabs.map((tab) => <option key={tab.key} value={tab.key}>{tab.label}{tab.count ? ` (${tab.count})` : ''}</option>)}
      </select>
    </div>
    <nav aria-label={label} className="hidden overflow-x-auto border-b border-border [scrollbar-width:none] sm:flex [&::-webkit-scrollbar]:hidden">
      {tabs.map((tab) => {
        const isCurrent = tab.key === current.key;
        return <Link key={tab.key} to={to(tab.key)} replace aria-current={isCurrent ? 'page' : undefined}
          className={cn('relative inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-t-md px-3.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
            isCurrent ? 'text-primary dark:text-indigo-300' : 'text-foreground/70 hover:text-foreground')}>
          {tab.label}
          {tab.count > 0 && <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-primary dark:text-indigo-200">{tab.count}</span>}
          {isCurrent && <SlidingTabIndicator scope={`${scope}-tabs`} />}
        </Link>;
      })}
    </nav>
  </div>;
}
