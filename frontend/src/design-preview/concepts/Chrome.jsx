import { Plus } from 'lucide-react';
import { Button } from '../../components/ui/button';
import SlidingTabIndicator from '../../components/ui/SlidingTabIndicator';

const SECTIONS = ['Overview', 'University commissions/claims', 'Student payments', 'Invoices/folios', 'Expenses', 'Agent/staff earnings', 'Accounts/reconciliation', 'Reports'];

// One heading and one obvious primary action per screen. The thin gradient under the heading is the route accent used across the portal.
export function FinanceHeader({ view, actions, children, tagline }) {
  return <header className="relative flex items-start justify-between gap-3 border-b border-border pb-5 before:absolute before:bottom-0 before:left-0 before:h-[3px] before:w-12 before:rounded-full before:[background:var(--brand-gradient)] sm:items-center">
    <div className="min-w-0">
      <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Finance</h1>
      <p className="mt-0.5 hidden text-sm text-muted-foreground sm:block">{tagline}</p>
    </div>
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-x-3 gap-y-2">
      {children}
      <Button onClick={() => actions.createClaim()} disabled={!view.ready.length} title={view.ready.length ? undefined : `No commissions are ready to claim in ${view.currency}`}>
        <Plus size={16} aria-hidden="true" />Create claim
      </Button>
    </div>
  </header>;
}

// The live page's eight sections. Only Overview is part of this preview; the strip scrolls and fades at its edge instead of clipping.
export function SectionTabs({ onOther }) {
  return <nav aria-label="Finance sections" className="fp-fade-x -mx-3 flex gap-1 overflow-x-auto border-b border-border px-3 sm:mx-0 sm:px-0">
    {SECTIONS.map((name) => {
      const active = name === 'Overview';
      return <button key={name} type="button" aria-current={active ? 'page' : undefined} onClick={() => !active && onOther(name)}
        className={`relative shrink-0 px-3 py-2.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? 'text-primary dark:text-indigo-300' : 'text-muted-foreground hover:text-foreground'}`}>
        {name}{active && <SlidingTabIndicator scope="finance-sections" />}
      </button>;
    })}
  </nav>;
}
