// The Finance workspace sections. The slug is what lives in the address (?tab=claims) so a section can be linked to, reloaded and
// returned to with Back; the label is what people read, and is what CompanyFinance matches on to decide what to render.
export const FINANCE_TABS = [
  { slug: 'my', label: 'My earnings' },
  { slug: 'overview', label: 'Overview' },
  { slug: 'claims', label: 'University commissions/claims' },
  { slug: 'student-payments', label: 'Student payments' },
  { slug: 'invoices', label: 'Invoices/folios' },
  { slug: 'expenses', label: 'Expenses' },
  { slug: 'earnings', label: 'Agent/staff earnings' },
  { slug: 'accounts', label: 'Accounts/reconciliation' },
  { slug: 'reports', label: 'Reports' },
];

const pick = (slugs) => slugs.map((slug) => FINANCE_TABS.find((tab) => tab.slug === slug));

// Administrators see the whole company workspace. Staff with delegated READ access keep their personal earnings first and add the
// company views they were given. Everyone else sees only their own earnings. The first tab of each list is that person's landing view.
export function financeTabs({ admin, companyAccess }) {
  if (admin) return pick(['overview', 'claims', 'student-payments', 'invoices', 'expenses', 'earnings', 'accounts', 'reports']);
  if (companyAccess) return pick(['my', 'overview', 'claims', 'expenses', 'accounts', 'reports']);
  return pick(['my']);
}

// Switching section keeps the reporting context (period, dates, currency) and drops filters that only made sense inside one
// section, so a narrow drill-down never follows someone to a page that does not show it.
const SHARED = ['period', 'from', 'to', 'currency'];
export function tabSearch(current, slug) {
  const next = new URLSearchParams();
  for (const key of SHARED) { const value = current.get(key); if (value) next.set(key, value); }
  next.set('tab', slug);
  return `?${next.toString()}`;
}
