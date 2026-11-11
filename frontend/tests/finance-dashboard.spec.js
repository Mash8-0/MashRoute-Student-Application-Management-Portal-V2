import { test, expect } from '@playwright/test';

import { actor, amount, json, metrics, money, permissions, reportFixture, signIn, synthetic, workspaceFixture, figure, financeTab, setFrom } from './finance-fixtures.js';

async function assertLayout(page, info) {
  const summary = page.getByRole('region', { name: 'Finance summary', exact: true });
  await expect(summary).toBeVisible();
  const balances = summary.getByTestId('balances').locator('> div');
  await expect(balances).toHaveCount(3);
  await summary.evaluate(element => Promise.all(element.getAnimations({ subtree: true }).map(animation => animation.finished.catch(() => {}))));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await page.locator('main').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  const boxes = await balances.evaluateAll(elements => elements.map(element => ({ y: element.getBoundingClientRect().y, width: element.clientWidth, scroll: element.scrollWidth })));
  expect(boxes.every(box => box.scroll <= box.width + 1)).toBe(true);
  const statement = await summary.getByTestId('finance-summary-netOperatingProfit').evaluate(element => ({ width: element.clientWidth, scroll: element.scrollWidth }));
  expect(statement.scroll).toBeLessThanOrEqual(statement.width + 1);
  // Three balances share a row from the small breakpoint up and stack on a phone.
  if (info.project.name.startsWith('phone')) expect(boxes[1].y).toBeGreaterThan(boxes[0].y);
  else expect(Math.max(...boxes.map(box => box.y)) - Math.min(...boxes.map(box => box.y))).toBeLessThan(2);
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
  await expect(page.getByRole('heading', { level: 1, name: 'Finance', exact: true })).toBeVisible();
  await expect(page.getByTestId('active-role')).toHaveText('tenant admin');
  await expect(page.getByTestId('finance-reporting-period')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Net operating profit', exact: true })).toBeVisible();
  for (const [key, label] of metrics) {
    const card = figure(page, key);
    await expect(page.getByRole('button', { name: `View records for ${label}`, exact: true })).toBeVisible();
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
  await setFrom(page, '2026-11-01');
  for (const [key] of metrics) await expect(figure(page, key).getByTestId('summary-amount')).toHaveText(amount(data.currencies[0][key]));
  await expect(page.getByTestId('cash-flow-cash-in')).toContainText('MYR 3,001.00');
  await expect(page.getByTestId('cash-flow-cash-out')).toContainText('MYR 1,201.00');
  const series = page.getByTestId('cash-flow-chart').locator('svg[viewBox] path[fill="none"]');
  await expect(series).toHaveCount(2);
  await expect(series.nth(0)).toHaveAttribute('stroke-dasharray', '6 4');
  await expect(series.nth(1)).not.toHaveAttribute('stroke-dasharray', /.+/);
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
  await setFrom(page, '2026-11-01');
  for (const [key] of metrics) await expect(figure(page, key).getByTestId('summary-amount')).toHaveText('0.00');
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
  const dated = timeline.getByTestId('commission-history');
  await expect(dated).toHaveCount(1);
  await expect(timeline).toContainText('HISTORY-1');
  await expect(timeline).toContainText('Enrollment evidence checked');
  await expect(dated.locator('li').first()).toContainText('Advance cash received');
  await expect(timeline).toContainText('Included in the earning above; no additional revenue or cash.');
  await expect(timeline).toContainText('Current claim status: cancelled');
  await capture(page, info, 'ready-list-expanded-history');
  await history.focus();
  await page.keyboard.press('Enter');
  await expect(history).toHaveAttribute('aria-expanded', 'false');
  await expect(history).toBeFocused();
  await queue.getByRole('button', { name: 'Show fewer commissions', exact: true }).click();
  await expect(queue.getByTestId('ready-claim-row')).toHaveCount(5);
  const claim = queue.getByTestId('ready-claim-row').first().getByRole('button', { name: /^Create university claim/ });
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
    await setFrom(page, '2026-10-01');
    await expect.poll(() => oldStarted).toBe(true);
    await expect(revenue).not.toContainText('6,000.00');
    await page.getByRole('combobox', { name: 'Currency', exact: true }).selectOption('BDT');
    await expect(revenue).toContainText('BDT');
    await expect(balance).toHaveText('8,888.88');
    releaseOld();
    await expect(revenue).not.toContainText('999,999.99');
    await setFrom(page, '2026-11-01');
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
  await page.evaluate(async ({ value, url }) => {
    const { useAuthStore } = await import(url);
    useAuthStore.getState().setAuth(value, 'synthetic-read-token');
  }, { value: actor('STAFF'), url: await page.evaluate(() => performance.getEntriesByType('resource').map(entry => entry.name).find(name => /\/src\/store\/authStore\.js/.test(name))) });
  await expect(page.getByTestId('active-role')).toHaveText('staff');
  await financeTab(page, 'Overview').click();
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
    await expect(financeTab(page, 'Overview')).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'Loading financial overview' })).toHaveCount(0);
    expect(companyRequests).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await capture(page, info, `${account}-personal-earnings`);
  });
}
