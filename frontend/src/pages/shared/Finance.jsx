import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../../api/axios';
import { useAuthStore } from '../../store/authStore';
import { LoadingState } from '../../components/ui/loading';
import SlidingTabIndicator from '../../components/ui/SlidingTabIndicator';
import PageHeader from '../../components/common/PageHeader';
import ErrorState from '../../components/common/ErrorState';
import PaymentAccountsSettings from '../../components/settings/PaymentAccountsSettings';
import AccountDocuments from '../../components/workspace/AccountDocuments';
import CompanyFinance from '../../components/workspace/CompanyFinance';
import EntitlementsPanel from '../../components/workspace/EntitlementsPanel';
import InvoicesPanel from '../../components/workspace/InvoicesPanel';
import MyEarnings from '../../components/finance/MyEarnings';
import { financeTabs, tabSearch } from '../../components/finance/tabs';
import { cn } from '../../lib/utils';

const COMPANY_SECTIONS = ['overview', 'claims', 'expenses', 'accounts', 'reports'];

export default function Finance() {
  const user = useAuthStore((state) => state.user);
  return <FinanceWorkspace key={`${user?.tenantId}:${user?.id}:${user?.role}`} />;
}

// Sections scroll sideways on narrow screens. A soft fade marks each edge that has more beyond it, and the current section is
// brought into view when it is not (for example after following a link straight to "Reports").
function TabStrip({ tabs, active, search }) {
  const strip = useRef(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  const measure = useCallback(() => {
    const element = strip.current;
    if (element) setEdges({ start: element.scrollLeft > 4, end: element.scrollLeft + element.clientWidth < element.scrollWidth - 4 });
  }, []);
  useLayoutEffect(() => {
    const element = strip.current;
    if (!element) return undefined;
    const current = element.querySelector('[aria-current="page"]');
    if (current) element.scrollLeft = Math.max(0, current.offsetLeft - (element.clientWidth - current.offsetWidth) / 2);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [active, tabs.length, measure]);
  const fade = `linear-gradient(to right, transparent 0, #000 ${edges.start ? 28 : 0}px, #000 calc(100% - ${edges.end ? 28 : 0}px), transparent 100%)`;
  // The rule under the tabs spans the content; the strip itself reaches 12 px past it so the first label lines up with the heading
  // while tabs still scroll under the screen edge on a phone.
  return <div className="border-b border-border"><nav ref={strip} aria-label="Finance sections" onScroll={measure} style={{ WebkitMaskImage: fade, maskImage: fade }}
    className="-mx-3 flex overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
    {tabs.map((tab) => {
      const current = tab.slug === active;
      return <Link key={tab.slug} to={{ search: search(tab.slug) }} aria-current={current ? 'page' : undefined}
        className={cn('relative inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-t-md px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
          current ? 'text-primary dark:text-indigo-300' : 'text-foreground/70 hover:text-foreground')}>
        {tab.label}
        {current && <SlidingTabIndicator scope="finance-sections" />}
      </Link>;
    })}
  </nav></div>;
}

function FinanceWorkspace() {
  const role = useAuthStore((state) => state.user?.role);
  const admin = ['TENANT_ADMIN', 'SUPER_ADMIN'].includes(role);
  const [params, setParams] = useSearchParams();
  const [actionSlot, setActionSlot] = useState(null);

  // Delegated company access is checked once. Administrators already have it, so they skip the request.
  const [permissions, setPermissions] = useState(null);
  const [permissionError, setPermissionError] = useState(false);
  const loadPermissions = useCallback(() => {
    setPermissionError(false);
    api.get('/finance/ledger/permissions').then((response) => setPermissions(response.data.data || [])).catch(() => { setPermissions([]); setPermissionError(true); });
  }, []);
  useEffect(() => { if (!admin) loadPermissions(); }, [admin, loadPermissions]);

  const companyAccess = admin || !!permissions?.includes('READ');
  const checkingAccess = !admin && permissions === null;
  const tabs = useMemo(() => financeTabs({ admin, companyAccess }), [admin, companyAccess]);
  const requested = params.get('tab');
  const current = tabs.find((tab) => tab.slug === requested) || tabs[0];
  // A link straight to a company section must wait for the access check rather than flash the personal view first.
  const waiting = checkingAccess && requested && requested !== 'my';
  const search = useCallback((slug) => tabSearch(params, slug), [params]);

  return <div className="space-y-5">
    <PageHeader title={companyAccess ? 'Finance' : 'My earnings'} actionsRef={setActionSlot}
      description={companyAccess ? 'Profit, cash and the claims that need following up.' : 'What you have earned, what is still to be paid, and when.'} />
    {permissionError && <ErrorState compact title="Could not check delegated company finance access" onRetry={loadPermissions} />}
    {tabs.length > 1 && <TabStrip tabs={tabs} active={current.slug} search={search} />}
    <div key={current.slug} className="space-y-5">
      {waiting && <LoadingState label="Checking finance access…" variant="cards" rows={3} />}
      {!waiting && current.slug === 'my' && <MyEarnings />}
      {!waiting && current.slug === 'earnings' && <EntitlementsPanel onPay={() => setParams(new URLSearchParams(tabSearch(params, 'expenses')))} />}
      {!waiting && current.slug === 'invoices' && <><AccountDocuments /><InvoicesPanel /></>}
      {!waiting && current.slug === 'student-payments' && <AccountDocuments />}
      {!waiting && admin && current.slug === 'accounts' && <PaymentAccountsSettings />}
      {!waiting && companyAccess && COMPANY_SECTIONS.includes(current.slug) && <CompanyFinance key={current.slug} section={current.label} actionSlot={actionSlot} />}
    </div>
  </div>;
}
