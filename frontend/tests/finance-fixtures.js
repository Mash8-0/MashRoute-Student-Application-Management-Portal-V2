// Synthetic fixtures shared by the Finance browser specs. Nothing here is real: every person, university and amount is invented.
import { expect } from '@playwright/test';

export const apiURL = process.env.PLAYWRIGHT_API_URL || 'http://127.0.0.1:3001/api/v1';
export const metrics = [
  ['netOperatingProfit', 'Net operating profit'],
  ['companyRevenue', 'Earned revenue'],
  ['totalRecognizedExpenses', 'Recognized expenses'],
  ['commissionReceivable', 'Outstanding university commissions'],
];
export const permissions = ['READ', 'RECORD', 'APPROVE', 'PAY', 'REVERSE', 'CONFIGURE'];
export const actor = (role = 'TENANT_ADMIN', tenantId = 'dashboard-tenant') => ({ id: `dashboard-${role}`, role, tenantId, firstName: 'Synthetic', lastName: 'Review', email: 'finance-dashboard@example.invalid', tenant: { id: tenantId, name: 'Dashboard review company', status: 'ACTIVE' } });
export const json = (route, data) => route.fulfill({ json: { success: true, data } });
export const money = (value, currency = 'MYR') => {
  const [whole, fraction = '00'] = String(value).split('.');
  return `${currency} ${BigInt(whole).toLocaleString('en-MY')}.${fraction.padEnd(2, '0')}`;
};
export const amount = value => money(value).slice(4).replace(/^-/, '\u2212');

export async function seedSession(page, auth, info) {
  await page.addInitScript(({ auth, theme }) => {
    localStorage.setItem('mashroute-auth', JSON.stringify({ state: { user: auth.user, accessToken: auth.accessToken, isAuthenticated: true }, version: 0 }));
    localStorage.setItem('mashroute-theme', theme);
  }, { auth, theme: info.project.name.endsWith('dark') ? 'dark' : 'light' });
}

export async function signIn(page, request, info, account = 'admin') {
  const response = await request.post(`${apiURL}/auth/login`, { data: { email: `${account}@mashroute.example`, password: 'MashRoutePreview!2026' } });
  expect(response.ok()).toBeTruthy();
  const auth = (await response.json()).data;
  await seedSession(page, auth, info);
  return auth;
}

export function reportFixture(currency = 'MYR', overrides = {}) {
  const totals = { currency, companyRevenue: '6000.00', netOperatingProfit: '4200.00', totalRecognizedExpenses: '1800.00', operatingExpenses: '800.00', directCosts: '1000.00', commissionReceivable: '1200.00', overdueCommissionReceivable: '200.00', earnedUnbilled: '2400.00', forecastCommission: '1000.00', cashBalance: '2000.00', cashMovement: '1000.00', conditionalEarned: '0.00', universityRemittancePayable: '0.00', ...overrides };
  const journal = { id: 'journal-earned', reference: 'SYNTHETIC-EARNED-001', kind: 'COMMISSION_RECOGNITION', effectiveAt: '2026-11-05T04:00:00.000Z', reason: 'Verified enrollment', currency, lines: [
    { id: 'line-revenue', account: 'REVENUE_COMMISSION', debit: '0.00', credit: totals.companyRevenue },
    { id: 'line-receivable', account: 'COMMISSION_RECEIVABLE', debit: totals.commissionReceivable, credit: '0.00' },
    { id: 'line-expense', account: 'EXPENSE_OPERATING', debit: totals.operatingExpenses, credit: '0.00' },
    { id: 'line-direct', account: 'DIRECT_COST', debit: totals.directCosts, credit: '0.00' },
  ] };
  return { basis: 'Synthetic journal fixture', from: '2026-11-01T00:00:00.000Z', to: '2026-11-11T23:59:59.999Z', currencies: [totals], journals: [journal], balanceJournals: [journal], forecastComponents: [], profitByApplication: [], aging: [], comparison: { from: '2026-10-21', to: '2026-10-31', currencies: [{ ...totals, companyRevenue: '0.00', netOperatingProfit: '0.00', totalRecognizedExpenses: '0.00' }], deltas: [{ currency, companyRevenue: totals.companyRevenue, netOperatingProfit: totals.netOperatingProfit, totalRecognizedExpenses: totals.totalRecognizedExpenses }] }, cashFlow: [{ date: '2026-11-05', currency, cashIn: '2000.25', cashOut: '500.10' }, { date: '2026-11-06', currency, cashIn: '1000.75', cashOut: '700.90' }] };
}

export function workspaceFixture(count = 7) {
  const applications = Array.from({ length: count }, (_, index) => ({ id: `application-${index + 1}`, referenceNo: `DASHBOARD-${String(index + 1).padStart(3, '0')}`, universityId: 'university-1', student: { fullName: `Synthetic student ${index + 1}` } }));
  const components = applications.map((application, index) => ({ id: `component-${index + 1}`, applicationId: application.id, universityId: 'university-1', label: `Registration commission ${index + 1}`, currency: 'MYR', claimEligible: true, unbilledAmount: '900.00', earnedAmount: '1000.00', expectedAmount: '1200.00' }));
  const readyToClaim = components.map((component, index) => ({ componentId: component.id, applicationId: component.applicationId, universityId: component.universityId, universityName: 'Synthetic International University with a long descriptive campus name', applicationReference: applications[index].referenceNo, componentLabel: component.label, componentKey: component.id, eligible: true, canCreateClaim: true, currency: 'MYR', amount: '900.00', reason: 'Enrollment verified and contract eligibility approved', nextAction: 'CREATE_CLAIM', timeline: [
    { eventId: `recognition-${index}`, journalId: `history-${index}`, kind: 'RECOGNIZE', title: 'Commission earned', effectiveAt: '2026-11-05T04:00:00.000Z', reference: `HISTORY-${index + 1}`, reason: 'Enrollment evidence checked', currency: 'MYR', amount: '1000.00', revenueEffect: '1000.00', cashMovement: '0.00', lines: [{ account: 'REVENUE_COMMISSION', debit: '0.00', credit: '1000.00' }] },
    { eventId: `advance-${index}`, journalId: `advance-journal-${index}`, kind: 'ADVANCE_RECEIPT', title: 'Advance cash received', effectiveAt: '2026-11-03T04:00:00.000Z', reference: `ADVANCE-${index + 1}`, currency: 'MYR', amount: '475.00', advanceAmount: '500.00', cashMovement: '475.00', revenueEffect: '0.00', lines: [] },
    { eventId: `advance-applied-${index}`, parentEventId: `recognition-${index}`, journalId: `history-${index}`, kind: 'ADVANCE_APPLIED', title: 'Advance applied (included in earnings)', effectiveAt: '2026-11-05T04:00:00.000Z', reference: `HISTORY-${index + 1}`, currency: 'MYR', amount: '500.00', isBreakdown: true, revenueEffect: '0.00', cashMovement: '0.00', lines: [] },
    { eventId: `cancelled-draft-${index}`, journalId: null, kind: 'CLAIM_DRAFT', title: 'Claim draft created', currentStatus: 'CANCELLED', effectiveAt: '2026-11-06T04:00:00.000Z', reference: `CANCELLED-${index + 1}`, currency: 'MYR', amount: '900.00', revenueEffect: '0.00', cashMovement: '0.00', lines: [] },
  ] }));
  return { asOf: '2026-11-11T08:00:00.000Z', accounts: [], contracts: [], components, claims: [], receipts: [], expenses: [], templates: [], exceptions: [], applications, universities: [{ id: 'university-1', name: 'Synthetic International University with a long descriptive campus name' }], readyToClaim, controls: { policy: { thresholds: { MYR: null, BDT: null }, version: 0 }, locks: [], approvals: [], permissions, grants: [] }, needsAttention: { overdueClaims: [], pendingApprovals: [], unmatchedPayments: [] } };
}

export async function synthetic(page, info, { workspace = workspaceFixture(), report = reportFixture(), role = 'TENANT_ADMIN' } = {}) {
  await seedSession(page, { user: actor(role), accessToken: 'synthetic-dashboard-token' }, info);
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/ledger/workspace')) return json(route, workspace);
    if (path.endsWith('/ledger/permissions')) return json(route, role === 'TENANT_ADMIN' ? permissions : []);
    if (path.endsWith('/ledger/report')) return json(route, report);
    if (path.endsWith('/finance/overview') || path.endsWith('/finance/mine')) return json(route, { currencies: [], rows: [], total: 0 });
    return json(route, []);
  });
}

// The statement's figures: profit is the hero, revenue and expenses sit beside it, the rest are balance cards.
export const figure = (page, key) => key === 'netOperatingProfit' ? page.getByTestId('hero-profit') : page.getByTestId(`finance-summary-${key}`);
export const financeTab = (page, name) => page.getByRole('navigation', { name: 'Finance sections', exact: true }).getByRole('link', { name, exact: true });

// Period switching: presets are always visible; exact dates live in the Custom form (the same `from` / `through` as before).
export async function setFrom(page, date) {
  const period = page.getByTestId('finance-reporting-period');
  const form = period.getByRole('form', { name: 'Custom reporting period' });
  if (!(await form.isVisible())) await period.locator('button[aria-expanded]').first().click();
  await form.getByLabel('From', { exact: true }).fill(date);
  await form.getByRole('button', { name: 'Apply', exact: true }).click();
}
