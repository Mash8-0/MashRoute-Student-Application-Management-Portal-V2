// Finance redesign (concept A, "Profit first") on the real portal. Synthetic people and amounts only.
// Real-API checks use the disposable local tenant; browser-mocked checks use tests/finance-fixtures.js.
import { test, expect } from '@playwright/test';
import { apiURL, expectNoHorizontalScroll, signInAs } from './redesign-helpers.js';
import { actor, financeTab, json, reportFixture, seedSession, synthetic, workspaceFixture } from './finance-fixtures.js';
import { prepareDirectUniversityPayment, TUITION } from './direct-university-fixture.js';

const phone = (info) => info.project.name === 'phone';

test('sections live in the address: deep link, shared period and currency, Back, unknown section', async ({ page }, info) => {
  const workspace = workspaceFixture(1);
  workspace.components = workspace.components.map((component) => ({ ...component, snapshot: { version: 1, term: { settlementMethod: 'CLAIM' } }, recognitionState: 'EARNED', expectedAmount: '1200.00' }));
  await synthetic(page, info, { workspace });
  const permissionChecks = [];
  page.on('request', (item) => { if (new URL(item.url()).pathname.endsWith('/finance/ledger/permissions')) permissionChecks.push(item.url()); });
  await page.goto('/finance?tab=claims&period=last-month&currency=BDT');
  await expect(financeTab(page, 'University commissions/claims')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { name: 'Application commission schedule' })).toBeVisible();

  await financeTab(page, 'Expenses').click();
  await expect(financeTab(page, 'Expenses')).toHaveAttribute('aria-current', 'page');
  const url = new URL(page.url());
  expect(url.searchParams.get('tab')).toBe('expenses');
  expect(url.searchParams.get('period'), 'the reporting period follows the person to the next section').toBe('last-month');
  expect(url.searchParams.get('currency')).toBe('BDT');

  await page.goBack();
  await expect(financeTab(page, 'University commissions/claims')).toHaveAttribute('aria-current', 'page');
  await page.goto('/finance?tab=not-a-section');
  await expect(financeTab(page, 'Overview')).toHaveAttribute('aria-current', 'page');
  expect(permissionChecks, 'administrators already hold company access, so it is not looked up').toEqual([]);
  await expectNoHorizontalScroll(page);
});

test('the tab strip scrolls on a phone and keeps the current section in view', async ({ page }, info) => {
  test.skip(!phone(info), 'Phone layout only');
  await synthetic(page, info);
  await page.goto('/finance?tab=reports');
  const nav = page.getByRole('navigation', { name: 'Finance sections' });
  expect(await nav.evaluate((element) => element.scrollWidth > element.clientWidth), 'eight sections do not fit a phone').toBe(true);
  const box = await financeTab(page, 'Reports').boundingBox();
  const frame = await nav.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(frame.x - 1);
  expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
  await expectNoHorizontalScroll(page);
});

test('each section has one primary action in the page header, and read-only access has none', async ({ page }, info) => {
  const workspace = workspaceFixture(2);
  workspace.components = workspace.components.map((component) => ({ ...component, snapshot: { version: 1, term: { settlementMethod: 'CLAIM' } }, recognitionState: 'EARNED', expectedAmount: '1200.00' }));
  await synthetic(page, info, { workspace });
  for (const [tab, name] of [['overview', 'Create claim'], ['claims', 'Create university claim'], ['expenses', 'Record expense']]) {
    await page.goto(`/finance?tab=${tab}`);
    await expect(page.getByRole('button', { name, exact: true }), `${tab}: the primary action`).toHaveCount(1);
  }
  const readOnly = workspaceFixture(1);
  readOnly.controls.permissions = ['READ'];
  await synthetic(page, info, { workspace: readOnly, role: 'STAFF' });
  await page.route('**/api/v1/finance/ledger/permissions', (route) => json(route, ['READ']));
  for (const [tab, name] of [['overview', 'Create claim'], ['claims', 'Create university claim'], ['expenses', 'Record expense']]) {
    await page.goto(`/finance?tab=${tab}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Finance' })).toBeVisible();
    await expect(page.getByRole('button', { name, exact: true }), `${tab}: read-only access offers no action`).toHaveCount(0);
  }
});

test('the cash chart covers the whole period and is readable by keyboard, with an exact table', async ({ page }, info) => {
  await synthetic(page, info);
  await page.goto('/finance');
  const chart = page.getByTestId('cash-flow-chart');
  await chart.scrollIntoViewIfNeeded();
  const lines = chart.locator('svg path[fill="none"]');
  await expect(lines).toHaveCount(2);
  const points = (await lines.first().getAttribute('d')).match(/[ML]/g);
  expect(points, '1 to 12 November is twelve days, quiet days included').toHaveLength(12);
  await expect(chart.locator('svg text', { hasText: '1 Nov' })).toHaveCount(1);
  await expect(chart.locator('svg text', { hasText: '12 Nov' })).toHaveCount(1);

  const group = chart.getByRole('group', { name: /Cash in and cash out by day in MYR/ });
  const readout = page.getByTestId('cash-readout');
  await group.focus();
  await expect(readout).toContainText('Fri, 6 Nov 2026');
  await expect(readout).toContainText('MYR 1,000.75');
  await page.keyboard.press('ArrowLeft');
  await expect(readout).toContainText('Thu, 5 Nov 2026');
  await expect(readout).toContainText('MYR 2,000.25');
  await expect(readout).toContainText('MYR 500.10');
  await page.keyboard.press('End');
  await expect(readout).toContainText('6 Nov 2026');
  await page.keyboard.press('Home');
  await expect(readout).toContainText('5 Nov 2026');

  await chart.getByText('Exact daily values').click();
  await expect(chart.locator('details table tbody tr')).toHaveCount(2);
  await expectNoHorizontalScroll(page);
});

test('opening an application and coming back restores filters, expanded rows, scroll and focus', async ({ page, request }) => {
  await signInAs(page, request, 'admin');
  const workspace = workspaceFixture(7);
  for (const row of workspace.readyToClaim) row.applicationId = 'preview-application-1'; // a real application, so the detail page loads
  await page.route('**/api/v1/finance/ledger/workspace', (route) => json(route, workspace));
  await page.route('**/api/v1/finance/ledger/report?**', (route) => json(route, reportFixture('MYR')));
  await page.goto('/finance?period=last-month&all=1&x=component-2');
  const rows = page.getByTestId('ready-claim-row');
  await expect(rows).toHaveCount(7);
  await expect(page.locator('#commission-history-component-2')).toBeVisible();

  const link = rows.nth(5).locator('[data-focus-key="row:component-6"]');
  await link.scrollIntoViewIfNeeded();
  // Playwright scrolls the target again just before clicking, so the position that matters is the one at the moment of the click.
  await page.evaluate(() => { document.addEventListener('click', () => { window.scrollAtClick = document.getElementById('main-content').scrollTop; }, { capture: true, once: true }); });
  await link.click();
  const before = await page.evaluate(() => window.scrollAtClick);
  expect(before, 'the register was scrolled before opening a row').toBeGreaterThan(100);
  await expect(page).toHaveURL(/\/applications\/preview-application-1/);
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/period=last-month/);
  expect(new URL(page.url()).searchParams.get('all')).toBe('1');
  expect(new URL(page.url()).searchParams.get('x')).toBe('component-2');
  await expect(rows).toHaveCount(7);
  await expect(page.locator('#commission-history-component-2'), 'the row that was open stays open').toBeVisible();
  await expect(rows.nth(5).locator('[data-focus-key="row:component-6"]'), 'focus returns to the row that was opened').toBeFocused();
  const after = await page.locator('#main-content').evaluate((element) => element.scrollTop);
  expect(Math.abs(after - before), 'scroll position is restored').toBeLessThan(4);
});

const entitlement = (index, overrides = {}) => ({ id: `earning-${index}`, status: ['PAID', 'APPROVED', 'PENDING', 'ON_HOLD'][index % 4], currency: 'MYR', amount: '100.00', bonusAmount: index % 5 === 0 ? '10.00' : '0.00', amountPaid: index % 4 === 0 ? '100.00' : '0.00', outstanding: index % 4 === 0 ? '0.00' : '100.00', eligibilityMilestone: index % 2 ? 'FULL_OFFER_ISSUED' : 'EMGS_APPROVED', paidAt: index % 4 === 0 ? '2026-11-03T04:00:00.000Z' : null, paymentReference: index % 4 === 0 ? `PAY-${index}` : null, createdAt: '2026-10-20T04:00:00.000Z', ...overrides });

test('personal earnings: totals, entitlements without case data, paging that keeps totals, retry and empty states', async ({ page }, info) => {
  await seedSession(page, { user: actor('REGISTERED_AGENT'), accessToken: 'synthetic-agent-token' }, info);
  const all = Array.from({ length: 25 }, (_, index) => entitlement(index + 1));
  let mode = 'fail', releasePage2;
  const gate = new Promise((resolve) => { releasePage2 = resolve; });
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/finance/mine')) {
      if (mode === 'fail') return route.fulfill({ status: 500, json: { success: false, message: 'Earnings service is unavailable' } });
      const requested = Number(url.searchParams.get('page') || 1);
      if (requested === 2) await gate;
      const rows = mode === 'empty' ? [] : all.slice((requested - 1) * 20, requested * 20);
      const currencies = mode === 'empty' ? [] : [{ currency: 'MYR', paid: '1200.00', pending: '250.00' }, { currency: 'BDT', paid: '0.00', pending: '5000.00' }];
      return json(route, { currencies, total: mode === 'empty' ? 0 : all.length, page: requested, rows });
    }
    return json(route, []);
  });

  await page.goto('/finance');
  await expect(page.getByRole('heading', { level: 1, name: 'My earnings', exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Your earnings could not be loaded');
  mode = 'empty';
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByText('No earnings recorded yet', { exact: true })).toBeVisible();

  mode = 'full';
  await page.goto('/finance');
  await expect(page.getByRole('navigation', { name: 'Finance sections' }), 'a single section needs no section strip').toHaveCount(0);
  const myr = page.getByTestId('my-earnings-MYR');
  await expect(myr).toContainText('MYR 250.00');
  await expect(myr).toContainText('MYR 1,200.00');
  await expect(myr).toContainText('Not yet paid');
  await expect(myr).toContainText('Paid to you');
  await expect(page.getByTestId('my-earnings-BDT')).toContainText('BDT 5,000.00');

  const rows = page.locator('[role="rowgroup"] [role="row"]');
  await expect(rows).toHaveCount(20);
  await expect(rows.first()).toContainText('Full Offer Issued');
  await expect(page.getByText('Page 1 of 2 · 25 entitlements')).toBeVisible();
  const main = page.locator('#main-content');
  await expect(main, 'personal earnings never carry student or application data').not.toContainText(/student|application|passport/i);
  await expect(page.getByRole('button', { name: 'Previous page' })).toBeDisabled();

  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(myr, 'totals stay on screen while the next page loads').toBeVisible();
  releasePage2();
  await expect(rows).toHaveCount(5);
  await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
  await page.getByRole('button', { name: 'Previous page' }).click();
  await expect(rows).toHaveCount(20);
  await expectNoHorizontalScroll(page);
});

test('claims and expenses: exact amounts, overdue claims, an unavailable action that explains itself, paid and payable', async ({ page }, info) => {
  const workspace = workspaceFixture(2);
  workspace.components = workspace.components.map((component) => ({ ...component, snapshot: { version: 1, term: { settlementMethod: 'CLAIM' } }, recognitionState: 'EARNED', expectedAmount: '3000', unbilledAmount: '900.00', receivableAmount: '1200.00' }));
  workspace.claims = [
    { id: 'claim-draft', reference: 'DASH-CLAIM-DRAFT', status: 'DRAFT', currency: 'MYR', universityId: 'university-1', dueDate: '2099-01-01', lines: [{ id: 'line-1', componentId: 'component-1', applicationId: 'application-1', amount: '900', approvedAmount: null }] },
    { id: 'claim-late', reference: 'DASH-CLAIM-LATE', status: 'SUBMITTED', currency: 'MYR', universityId: 'university-1', dueDate: '2026-01-01', lines: [{ id: 'line-2', componentId: 'component-2', applicationId: 'application-2', amount: '1200', approvedAmount: '1000' }] },
  ];
  workspace.expenses = [{ id: 'expense-1', category: 'Operations', payee: 'Synthetic supplier', classification: 'OPERATING', status: 'PARTIALLY_PAID', currency: 'MYR', amount: '500', payableAmount: '300.00', dueDate: '2026-12-31T16:00:00.000Z' }];
  workspace.accounts = [{ id: 'account-1', name: 'Synthetic bank', currency: 'MYR', active: true, balance: '2800.00' }];
  workspace.receipts = [{ id: 'receipt-1', reference: 'RECEIPT-OPEN', kind: 'UNIVERSITY', currency: 'MYR', grossAmount: '2000', receivedAt: '2026-11-05T04:00:00.000Z', reconciledAt: null }];
  await synthetic(page, info, { workspace });

  await page.goto('/finance?tab=claims');
  const draft = page.getByRole('article').filter({ hasText: 'DASH-CLAIM-DRAFT' });
  await expect(draft).toContainText('MYR 900.00');
  await expect(draft.getByRole('button', { name: 'Issue claim invoice' })).toBeDisabled();
  await expect(draft, 'an unavailable action says why').toContainText('Submit the claim before issuing its invoice.');
  const late = page.getByRole('article').filter({ hasText: 'DASH-CLAIM-LATE' });
  await expect(late).toContainText('overdue');
  await expect(late).toContainText('MYR 1,200.00');
  await expect(late.getByRole('button', { name: 'Issue claim invoice' })).toBeEnabled();
  await late.getByRole('button', { name: /Show 1 application line/ }).click();
  await expect(late).toContainText('MYR 1,000.00 approved');
  await expect(page.getByRole('article').filter({ hasText: 'Registration commission 1' })).toContainText('MYR 3,000.00');

  await financeTab(page, 'Expenses').click();
  const expense = page.getByRole('article').filter({ hasText: 'Operations · Synthetic supplier' });
  await expect(expense).toContainText('MYR 500.00');
  await expect(expense).toContainText('MYR 200.00 paid · MYR 300.00 still payable');
  await expect(expense).toContainText('Partially Paid');

  await financeTab(page, 'Accounts/reconciliation').click();
  await expect(page.getByRole('article').filter({ hasText: 'Synthetic bank' })).toContainText('MYR 2,800.00');
  await expect(page.getByRole('article').filter({ hasText: 'RECEIPT-OPEN' })).toContainText('Awaiting bank match');
  await expectNoHorizontalScroll(page);
});

test('reconciliation A: statement, records, accounts, expense payable and export agree with the journal', async ({ page, request }) => {
  const auth = await signInAs(page, request, 'admin');
  const headers = { Authorization: `Bearer ${auth.accessToken}` };
  const report = (await (await request.get(`${apiURL}/finance/ledger/report?currency=MYR`, { headers })).json()).data;
  const books = report.currencies.find((row) => row.currency === 'MYR');
  const loaded = books && books.companyRevenue === '3000.00' && books.netOperatingProfit === '2500.00' && books.cashBalance === '2800.00' && books.expensePayable === '300.00';
  test.skip(!loaded, 'Reconciliation A fixture is not loaded in this database (run backend/scripts/seed-finance-review.js and settle it)');

  await page.goto('/finance?period=all');
  await expect(page.getByTestId('finance-summary-netOperatingProfit').getByTestId('summary-amount')).toHaveText('2,500.00');
  await expect(page.getByTestId('finance-summary-companyRevenue').getByTestId('summary-amount')).toHaveText('3,000.00');
  await expect(page.getByTestId('finance-summary-totalRecognizedExpenses').getByTestId('summary-amount')).toHaveText('500.00');
  await expect(page.getByTestId('finance-summary-commissionReceivable').getByTestId('summary-amount')).toHaveText('0.00');
  await expect(page.getByTestId('cash-flow-cash-in')).toContainText('MYR 3,000.00');
  await expect(page.getByTestId('cash-flow-cash-out')).toContainText('MYR 200.00');

  const trigger = page.getByRole('button', { name: 'View records for Earned revenue', exact: true });
  await trigger.click();
  const drawer = page.getByRole('dialog', { name: 'Earned revenue', exact: true });
  await expect(drawer.getByTestId('records-total')).toContainText('MYR 3,000.00');
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();

  await financeTab(page, 'Accounts/reconciliation').click();
  await expect(page.getByRole('article').filter({ hasText: 'MYR bank' }).first()).toContainText('MYR 2,800.00');
  await financeTab(page, 'Expenses').click();
  await expect(page.getByRole('article').filter({ hasText: 'Synthetic supplier' })).toContainText('MYR 200.00 paid · MYR 300.00 still payable');

  await financeTab(page, 'Reports').click();
  const csvResponse = page.waitForResponse((response) => new URL(response.url()).pathname.endsWith('/finance/ledger/report.csv') && response.ok());
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const csv = (await (await csvResponse).text()).replace(/^﻿/, '').split(/\r?\n/).filter(Boolean).map((line) => line.split(',').map((cell) => cell.replace(/^"|"$/g, '')));
  const row = csv.slice(1).find((cells) => cells[0] === 'MYR');
  for (const [key, expected] of Object.entries({ companyRevenue: '3000.00', operatingExpenses: '500.00', netOperatingProfit: '2500.00', cashBalance: '2800.00', expensePayable: '300.00', commissionReceivable: '0.00' })) expect(row[csv[0].indexOf(key)], `export ${key}`).toBe(expected);
});

// Reconciliation B. A student pays RM 10,000 of tuition straight into the university's account. The portal records it against the student's balance
// (outstanding 10,000 -> 0) and keeps it out of the company's books: no cash, no income, no profit. Staff submit the proof through the HTTP workflow
// (tests/direct-university-fixture.js); the administrator reviews and verifies it in the browser; the company figures are read before and after.
test('reconciliation B: RM 10,000 paid directly to the university clears the student balance and leaves the company books unchanged', async ({ page, request }) => {
  test.setTimeout(120000);
  const { application, admin } = await prepareDirectUniversityPayment(request);
  const books = async () => (await (await request.get(`${apiURL}/finance/ledger/report?currency=MYR`, { headers: admin })).json()).data.currencies.find((row) => row.currency === 'MYR');
  const before = await books();
  const figure = (value) => Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const tile = (name) => page.getByText(name, { exact: true }).locator('xpath=following-sibling::p');

  await signInAs(page, request, 'admin');
  await page.goto(`/students/${application.studentId}?tab=payment&tuitionApp=${application.id}`);
  await expect(page.getByTestId('payment-scope')).toContainText(application.referenceNo);
  await expect(page.getByText('Payment to:')).toContainText('UNIVERSITY ACCOUNT');
  await expect(tile('Total Payable')).toHaveText(`RM ${figure(TUITION)}`);
  await expect(tile('Outstanding'), 'before verification the student owes the full amount').toHaveText(`RM ${figure(TUITION)}`);
  await expect(tile('Verified Paid')).toHaveText('RM 0.00');

  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await page.getByRole('button', { name: 'Verify / Allocate', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Verify Payment Allocation' });
  await expect(dialog).toContainText(`Submitted RM ${figure(TUITION)}`);
  await expect(dialog).toContainText('Expected destination: UNIVERSITY ACCOUNT');
  await dialog.getByRole('spinbutton').fill(TUITION);
  await expect(dialog).toContainText(`RM ${figure(TUITION)} / RM ${figure(TUITION)}`);
  await dialog.getByRole('button', { name: 'Verify Allocations' }).click();
  await expect(dialog).toHaveCount(0);

  await expect(tile('Outstanding'), 'the student obligation is cleared').toHaveText('RM 0.00');
  await expect(tile('Verified Paid')).toHaveText(`RM ${figure(TUITION)}`);
  await expect(page.getByText(/fully paid/i).first()).toBeVisible();
  await expect(page.getByText(`RM ${figure(TUITION)} · VERIFIED`, { exact: true }), 'exactly one proof is verified; earlier attempts show as rejected or reversed').toHaveCount(1);
  const verifiedRow = page.locator('div').filter({ has: page.getByRole('button', { name: 'Reverse', exact: true }) }).last();
  await expect(verifiedRow, 'the verified payment carries its receipt number').toContainText(/RCT-\d{4}-\d+/);
  await expectNoHorizontalScroll(page);

  const after = await books();
  for (const key of ['companyRevenue', 'cashBalance', 'cashMovement', 'netOperatingProfit', 'totalRecognizedExpenses', 'expensePayable', 'commissionReceivable', 'studentDeposits', 'studentCredits', 'universityRemittancePayable'])
    expect(after[key], `${key} is untouched by money that went to the university`).toBe(before[key]);

  await page.goto('/finance?period=all');
  await expect(page.getByTestId('finance-summary-netOperatingProfit').getByTestId('summary-amount')).toHaveText(figure(before.netOperatingProfit));
  await expect(page.getByTestId('finance-summary-companyRevenue').getByTestId('summary-amount')).toHaveText(figure(before.companyRevenue));
  await financeTab(page, 'Accounts/reconciliation').click();
  await expect(page.getByRole('article').filter({ hasText: 'MYR bank' }).first()).toContainText(`MYR ${figure(before.cashBalance)}`);
});

test('personal earnings never request company figures', async ({ page, request }) => {
  const seen = [];
  page.on('request', (item) => { const path = new URL(item.url()).pathname; if (/\/finance\/ledger\/(workspace|report)/.test(path)) seen.push(path); });
  await signInAs(page, request, 'staff');
  await page.goto('/finance');
  await expect(page.getByRole('heading', { level: 1, name: 'My earnings', exact: true })).toBeVisible();
  await expect(page.getByTestId('my-earnings').or(page.getByText('No earnings recorded yet', { exact: true }))).toBeVisible();
  expect(seen, 'no company figures are requested for personal earnings').toEqual([]);
});
