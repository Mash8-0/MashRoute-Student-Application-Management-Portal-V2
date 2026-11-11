import { test, expect } from '@playwright/test';

const apiURL = process.env.PLAYWRIGHT_API_URL || 'http://127.0.0.1:3001/api/v1';
const metrics = [
  ['netOperatingProfit', 'Net operating profit'],
  ['companyRevenue', 'Earned revenue'],
  ['totalRecognizedExpenses', 'Recognized expenses'],
  ['commissionReceivable', 'Outstanding university commissions'],
];
const permissions = ['READ', 'RECORD', 'APPROVE', 'PAY', 'REVERSE', 'CONFIGURE'];
const actor = (role = 'TENANT_ADMIN', tenantId = 'dashboard-tenant') => ({ id: `dashboard-${role}`, role, tenantId, firstName: 'Synthetic', lastName: 'Review', email: 'finance-dashboard@example.invalid', tenant: { id: tenantId, name: 'Dashboard review company', status: 'ACTIVE' } });
const json = (route, data) => route.fulfill({ json: { success: true, data } });
const money = (value, currency = 'MYR') => {
  const [whole, fraction = '00'] = String(value).split('.');
  return `${currency} ${BigInt(whole).toLocaleString('en-MY')}.${fraction.padEnd(2, '0')}`;
};
const amount = value => money(value).slice(4);

async function seedSession(page, auth, info) {
  await page.addInitScript(({ auth, theme }) => {
    localStorage.setItem('mashroute-auth', JSON.stringify({ state: { user: auth.user, accessToken: auth.accessToken, isAuthenticated: true }, version: 0 }));
    localStorage.setItem('mashroute-theme', theme);
  }, { auth, theme: info.project.name.endsWith('dark') ? 'dark' : 'light' });
}

async function signIn(page, request, info, account = 'admin') {
  const response = await request.post(`${apiURL}/auth/login`, { data: { email: `${account}@mashroute.example`, password: 'MashRoutePreview!2026' } });
  expect(response.ok()).toBeTruthy();
  const auth = (await response.json()).data;
  await seedSession(page, auth, info);
  return auth;
}

function reportFixture(currency = 'MYR', overrides = {}) {
  const totals = { currency, companyRevenue: '6000.00', netOperatingProfit: '4200.00', totalRecognizedExpenses: '1800.00', operatingExpenses: '800.00', directCosts: '1000.00', commissionReceivable: '1200.00', overdueCommissionReceivable: '200.00', earnedUnbilled: '2400.00', forecastCommission: '1000.00', cashBalance: '2000.00', cashMovement: '1000.00', conditionalEarned: '0.00', universityRemittancePayable: '0.00', ...overrides };
  const journal = { id: 'journal-earned', reference: 'SYNTHETIC-EARNED-001', kind: 'COMMISSION_RECOGNITION', effectiveAt: '2026-11-05T04:00:00.000Z', reason: 'Verified enrollment', currency, lines: [
    { id: 'line-revenue', account: 'REVENUE_COMMISSION', debit: '0.00', credit: totals.companyRevenue },
    { id: 'line-receivable', account: 'COMMISSION_RECEIVABLE', debit: totals.commissionReceivable, credit: '0.00' },
    { id: 'line-expense', account: 'EXPENSE_OPERATING', debit: totals.operatingExpenses, credit: '0.00' },
    { id: 'line-direct', account: 'DIRECT_COST', debit: totals.directCosts, credit: '0.00' },
  ] };
  return { basis: 'Synthetic journal fixture', from: '2026-11-01T00:00:00.000Z', to: '2026-11-11T23:59:59.999Z', currencies: [totals], journals: [journal], balanceJournals: [journal], forecastComponents: [], profitByApplication: [], aging: [], comparison: { from: '2026-10-21', to: '2026-10-31', currencies: [{ ...totals, companyRevenue: '0.00', netOperatingProfit: '0.00', totalRecognizedExpenses: '0.00' }], deltas: [{ currency, companyRevenue: totals.companyRevenue, netOperatingProfit: totals.netOperatingProfit, totalRecognizedExpenses: totals.totalRecognizedExpenses }] }, cashFlow: [{ date: '2026-11-05', currency, cashIn: '2000.25', cashOut: '500.10' }, { date: '2026-11-06', currency, cashIn: '1000.75', cashOut: '700.90' }] };
}

function workspaceFixture(count = 7) {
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

async function synthetic(page, info, { workspace = workspaceFixture(), report = reportFixture(), role = 'TENANT_ADMIN' } = {}) {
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

async function assertLayout(page, info) {
  const summary = page.getByRole('region', { name: 'Finance summary', exact: true });
  await expect(summary.locator('article')).toHaveCount(4);
  await summary.evaluate(element => Promise.all(element.getAnimations({ subtree: true }).map(animation => animation.finished.catch(() => {}))));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await page.locator('main').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  const boxes = await summary.locator('article').evaluateAll(elements => elements.map(element => ({ x: element.getBoundingClientRect().x, y: element.getBoundingClientRect().y, width: element.clientWidth, scroll: element.scrollWidth })));
  expect(boxes.every(box => box.scroll <= box.width + 1)).toBe(true);
  if (info.project.name.startsWith('desktop')) expect(Math.max(...boxes.map(box => box.y)) - Math.min(...boxes.map(box => box.y))).toBeLessThan(2);
  if (info.project.name.startsWith('tablet')) { expect(Math.abs(boxes[0].y - boxes[1].y)).toBeLessThan(2); expect(boxes[2].y - boxes[0].y).toBeGreaterThan(50); }
  if (info.project.name.startsWith('phone')) expect(boxes[1].y).toBeGreaterThan(boxes[0].y);
  expect(await page.locator('html').evaluate(element => element.classList.contains('dark'))).toBe(info.project.name.endsWith('dark'));
}

async function capture(page, info, name) {
  await page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true, animations: 'disabled' });
}

test('real API dashboard shows four balances, selected period, cash chart and current work', async ({ page, request }, info) => {
  await signIn(page, request, info);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const response = page.waitForResponse(item => new URL(item.url()).pathname.endsWith('/finance/ledger/report') && item.ok());
  const workspaceResponse = page.waitForResponse(item => new URL(item.url()).pathname.endsWith('/finance/ledger/workspace') && item.ok());
  await page.goto('/finance');
  const data = (await (await response).json()).data;
  const currentWork = (await (await workspaceResponse).json()).data;
  await expect(page.getByRole('heading', { name: 'Finance', exact: true })).toBeVisible();
  await expect(page.getByTestId('active-role')).toHaveText('tenant admin');
  await expect(page.getByTestId('finance-reporting-period')).toBeVisible();
  for (const [key, label] of metrics) {
    const card = page.getByTestId(`finance-summary-${key}`);
    await expect(card.getByRole('heading', { name: label, exact: true })).toBeVisible();
    await expect(card.getByTestId('summary-amount')).toHaveText(amount(data.currencies.find(row => row.currency === 'MYR')[key]));
    await expect(card).toContainText('MYR');
  }
  await assertLayout(page, info);
  await capture(page, info, 'real-finance-overview');
  await page.getByTestId('cash-flow-chart').scrollIntoViewIfNeeded();
  await expect(page.getByRole('heading', { name: 'Cash in and out' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Needs attention', exact: true })).toBeVisible();
  await capture(page, info, 'real-cash-and-attention');
  const ready = page.getByRole('region', { name: 'Commissions ready to claim', exact: true });
  const readyCount = currentWork.readyToClaim.filter(row => row.currency === 'MYR').length;
  await expect(ready.getByTestId('ready-claim-row')).toHaveCount(Math.min(readyCount, 5));
  if (readyCount) {
    const firstReady = ready.getByTestId('ready-claim-row').first();
    await firstReady.locator('button[aria-controls^="commission-history-"]').click();
    await expect(firstReady.getByRole('region', { name: /Commission history/ })).toBeVisible();
  } else await expect(ready).toContainText('No commissions are ready to claim in MYR.');
  await ready.scrollIntoViewIfNeeded();
  await capture(page, info, 'real-ready-claim-queue');
  expect(errors).toEqual([]);
});

test('long exact balances and a negative profit remain readable without false percentage growth', async ({ page }, info) => {
  const data = reportFixture('MYR', { netOperatingProfit: '-123456789012345.67', companyRevenue: '900719925474099.99', totalRecognizedExpenses: '1024176714486445.66', commissionReceivable: '987654321098765.43' });
  await synthetic(page, info, { report: data });
  await page.goto('/finance');
  await page.getByLabel('From', { exact: true }).fill('2026-11-01');
  for (const [key] of metrics) await expect(page.getByTestId(`finance-summary-${key}`).getByTestId('summary-amount')).toHaveText(amount(data.currencies[0][key]));
  await expect(page.getByTestId('cash-flow-cash-in')).toContainText('MYR 3,001.00');
  await expect(page.getByTestId('cash-flow-cash-out')).toContainText('MYR 1,201.00');
  const series = page.getByTestId('cash-flow-chart').locator('path.recharts-line-curve');
  await expect(series).toHaveCount(2);
  await expect(series.nth(1)).toHaveAttribute('stroke-dasharray', '6 4');
  expect(await series.nth(0).getAttribute('stroke')).not.toBe(await series.nth(1).getAttribute('stroke'));
  await assertLayout(page, info);
  await expect(page.getByRole('region', { name: 'Finance summary', exact: true })).not.toContainText(/Infinity|NaN|\d[,.\d]*%/);
  await capture(page, info, 'long-values-negative-profit');
});

test('zero activity shows genuine zero balances and an explicit empty cash chart', async ({ page }, info) => {
  const data = reportFixture();
  for (const key of Object.keys(data.currencies[0])) if (key !== 'currency') data.currencies[0][key] = '0.00';
  data.cashFlow = [{ date: '2026-11-05', currency: 'MYR', cashIn: '0.00', cashOut: '0.00' }];
  data.journals = []; data.balanceJournals = [];
  await synthetic(page, info, { workspace: workspaceFixture(0), report: data });
  await page.goto('/finance');
  await page.getByLabel('From', { exact: true }).fill('2026-11-01');
  for (const [key] of metrics) await expect(page.getByTestId(`finance-summary-${key}`).getByTestId('summary-amount')).toHaveText('0.00');
  await expect(page.getByTestId('cash-flow-empty')).toContainText('No cash movements recorded for this period.');
  await expect(page.getByTestId('cash-flow-cash-in')).toContainText('MYR 0.00');
  await expect(page.getByTestId('cash-flow-cash-out')).toContainText('MYR 0.00');
  await expect(page.getByRole('region', { name: 'Finance summary', exact: true })).not.toContainText(/Infinity|NaN|\d[,.\d]*%/);
  await assertLayout(page, info);
  await capture(page, info, 'zero-activity');
});

test('loaded financial values have opaque ancestors with normal and reduced motion', async ({ page }, info) => {
  await synthetic(page, info);
  for (const reducedMotion of ['no-preference', 'reduce']) {
    await page.emulateMedia({ reducedMotion });
    await page.goto('/finance');
    const value = page.getByTestId('finance-summary-companyRevenue').getByTestId('summary-amount');
    await expect(value).toHaveText('6,000.00');
    // Inspect immediately once figures exist, before waiting for entry animations.
    const fading = await value.evaluate(element => {
      const result = [];
      for (let node = element; node; node = node.parentElement) {
        const opacity = Number(getComputedStyle(node).opacity);
        if (opacity !== 1) result.push({ tag: node.tagName, className: node.className, opacity });
      }
      return result;
    });
    expect(fading).toEqual([]);
  }
});

test('summary records, complete ready queue and timeline work by keyboard with focus restored', async ({ page }, info) => {
  await synthetic(page, info);
  await page.goto('/finance');
  for (const [key, label] of metrics) {
    const trigger = page.getByTestId(`finance-summary-${key}`).getByRole('button', { name: `View records for ${label}`, exact: true });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: label, exact: true });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  }
  const queue = page.getByRole('region', { name: 'Commissions ready to claim', exact: true });
  await expect(queue.getByTestId('ready-claim-row')).toHaveCount(5);
  const expand = queue.getByRole('button', { name: 'Show all 7 ready commissions', exact: true });
  await expand.focus();
  await page.keyboard.press('Space');
  await expect(queue.getByTestId('ready-claim-row')).toHaveCount(7);
  const history = queue.locator('button[aria-controls="commission-history-component-1"]');
  await history.focus();
  await page.keyboard.press('Enter');
  await expect(history).toHaveAttribute('aria-expanded', 'true');
  const timeline = queue.getByRole('region', { name: 'Commission history for DASHBOARD-001 · Registration commission 1', exact: true });
  await expect(timeline).toBeVisible();
  await expect(timeline.locator('ol')).toHaveCount(1);
  await expect(timeline).toContainText('HISTORY-1');
  await expect(timeline).toContainText('Enrollment evidence checked');
  await expect(timeline.locator('li').first()).toContainText('Advance cash received');
  await expect(timeline).toContainText('Included in the earning above; no additional revenue or cash.');
  await expect(timeline).toContainText('Current claim status: cancelled');
  await capture(page, info, 'ready-list-expanded-history');
  await history.focus();
  await page.keyboard.press('Enter');
  await expect(history).toHaveAttribute('aria-expanded', 'false');
  await expect(history).toBeFocused();
  await queue.getByRole('button', { name: 'Show fewer commissions', exact: true }).click();
  await expect(queue.getByTestId('ready-claim-row')).toHaveCount(5);
  const claim = queue.getByTestId('ready-claim-row').first().getByRole('button', { name: 'Create university claim', exact: true });
  await claim.focus();
  await page.keyboard.press('Enter');
  const form = page.getByRole('dialog', { name: 'Create university claim', exact: true });
  await expect(form.getByRole('checkbox').first()).toBeChecked();
  await expect.poll(() => form.evaluate(element => element.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(claim).toBeFocused();
  const attention = page.getByRole('region', { name: 'Needs attention', exact: true });
  for (const label of ['Overdue claims', 'Pending approvals', 'Unmatched payments']) {
    const trigger = attention.getByRole('button', { name: label, exact: true });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: label, exact: true });
    await expect(dialog).toBeVisible();
    await expect.poll(() => dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
  }
});

test('date and currency changes hide stale figures while same-filter refresh retains a successful balance', async ({ page }, info) => {
  await synthetic(page, info);
  await page.goto('/finance');
  const revenue = page.getByTestId('finance-summary-companyRevenue');
  const balance = revenue.getByTestId('summary-amount');
  await expect(balance).toHaveText('6,000.00');
  let releaseOld, oldStarted = false;
  const oldGate = new Promise(resolve => { releaseOld = resolve; });
  await page.route('**/api/v1/finance/ledger/report?**', async route => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get('from') === '2026-10-01' && params.get('currency') === 'MYR') {
      oldStarted = true;
      await oldGate;
      return json(route, reportFixture('MYR', { companyRevenue: '999999.99' })).catch(() => {});
    }
    return json(route, reportFixture(params.get('currency'), { companyRevenue: params.get('currency') === 'BDT' ? '8888.88' : '4444.44' }));
  });
  try {
    await page.getByLabel('From', { exact: true }).fill('2026-10-01');
    await expect.poll(() => oldStarted).toBe(true);
    await expect(revenue).not.toContainText('6,000.00');
    await page.getByRole('combobox', { name: 'Currency', exact: true }).selectOption('BDT');
    await expect(revenue).toContainText('BDT');
    await expect(balance).toHaveText('8,888.88');
    releaseOld();
    await expect(revenue).not.toContainText('999,999.99');
    await page.getByLabel('From', { exact: true }).fill('2026-11-01');
    await page.getByRole('combobox', { name: 'Currency', exact: true }).selectOption('MYR');
    await expect(revenue).toContainText('MYR');
    await expect(balance).toHaveText('4,444.44');
  } finally { releaseOld(); }
  let refreshRelease;
  const refreshGate = new Promise(resolve => { refreshRelease = resolve; });
  await page.route('**/api/v1/finance/ledger/report?**', async route => { await refreshGate; return json(route, reportFixture('MYR', { companyRevenue: '5555.55' })).catch(() => {}); });
  try {
    await page.getByRole('button', { name: 'Refresh balances', exact: true }).click();
    await expect(balance).toHaveText('4,444.44');
    refreshRelease();
    await expect(balance).toHaveText('5,555.55');
  } finally { refreshRelease(); }
});

test('needs-attention actions retain the source record and focus inside the next dialog', async ({ page }, info) => {
  const workspace = workspaceFixture(1);
  workspace.claims = [{ id: 'claim-overdue', reference: 'DASH-CLAIM-LATE', status: 'APPROVED', currency: 'MYR', universityId: 'university-1', dueDate: '2026-11-01', lines: [{ id: 'claim-line', componentId: 'component-1', amount: '1200.00' }] }];
  workspace.receipts = [{ id: 'receipt-unmatched', reference: 'DASH-RECEIPT-UNMATCHED', kind: 'UNIVERSITY', currency: 'MYR', universityId: 'university-1', grossAmount: '500.00', receivedAt: '2026-11-05' }];
  const approval = { id: 'approval-pending', kind: 'EXPENSE', revision: 4, status: 'PENDING', requestedById: 'different-reviewer', createdAt: '2026-11-05', payload: { currency: 'MYR', amount: '200.00', classification: 'OPERATING', payee: 'Synthetic supplier', reason: 'Supplier invoice reviewed' }, canReview: true, canEdit: false };
  workspace.controls.approvals = [approval];
  workspace.needsAttention = {
    overdueClaims: [{ ...workspace.claims[0], outstanding: '1200.00', universityName: 'Synthetic University', applicationIds: ['application-1'], daysOverdue: 10, isOverdue: true, canReview: true }],
    pendingApprovals: [approval],
    unmatchedPayments: [{ receiptId: 'receipt-unmatched', reference: 'DASH-RECEIPT-UNMATCHED', universityId: 'university-1', universityName: 'Synthetic University', currency: 'MYR', grossAmount: '500.00', amount: '500.00', unallocatedAmount: '500.00', receivedAt: '2026-11-05', canAllocate: true, canReconcile: true }],
  };
  await synthetic(page, info, { workspace });
  await page.goto('/finance');
  const attention = page.getByRole('region', { name: 'Needs attention', exact: true });
  for (const [category, action, dialogTitle, source] of [
    ['Overdue claims', 'Review claim', 'Update claim', 'claim-overdue'],
    ['Unmatched payments', 'Allocate receipt', 'Allocate receipt to claim', 'receipt-unmatched'],
    ['Pending approvals', 'Review and approve', 'Approve and post financial action', null],
  ]) {
    const trigger = attention.getByRole('button', { name: category, exact: true });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const queue = page.getByRole('dialog', { name: category, exact: true });
    const actionButton = queue.getByRole('button', { name: action, exact: true });
    await actionButton.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: dialogTitle, exact: true });
    await expect(dialog).toBeVisible();
    await expect(queue).toHaveCount(0);
    await expect.poll(() => dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
    if (source) await expect(dialog.locator(`select option[value="${source}"]`).locator('..')).toHaveValue(source);
    else await expect(dialog).toContainText('Revision 4');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }
  workspace.controls.permissions = ['READ'];
  workspace.needsAttention.pendingApprovals = [];
  await page.route('**/api/v1/finance/ledger/permissions', route => json(route, ['READ']));
  await page.evaluate(async value => {
    const { useAuthStore } = await import('/src/store/authStore.js');
    useAuthStore.getState().setAuth(value, 'synthetic-read-token');
  }, actor('STAFF'));
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await page.getByRole('region', { name: 'Needs attention', exact: true }).getByRole('button', { name: 'Unmatched payments', exact: true }).click();
  const readOnly = page.getByRole('dialog', { name: 'Unmatched payments', exact: true });
  await expect(readOnly).toContainText('DASH-RECEIPT-UNMATCHED');
  await expect(readOnly.getByRole('button', { name: 'Allocate receipt', exact: true })).toHaveCount(0);
  await expect(readOnly.getByRole('button', { name: 'Reconcile receipt', exact: true })).toHaveCount(0);
});

for (const [account, role] of [['staff', 'staff'], ['agent', 'registered agent']]) {
  test(`ordinary ${account} keeps personal earnings and does not load company reports`, async ({ page, request }, info) => {
    await signIn(page, request, info, account);
    const companyRequests = [];
    page.on('request', item => { if (/\/finance\/ledger\/(workspace|report)(?:\?|$)/.test(item.url())) companyRequests.push(item.url()); });
    await page.goto('/finance');
    await expect(page.getByRole('heading', { name: 'My earnings', exact: true })).toBeVisible();
    await expect(page.getByTestId('active-role')).toHaveText(role);
    await expect(page.getByRole('region', { name: 'Finance summary', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Overview', exact: true })).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'Loading financial overview' })).toHaveCount(0);
    expect(companyRequests).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await capture(page, info, `${account}-personal-earnings`);
  });
}
