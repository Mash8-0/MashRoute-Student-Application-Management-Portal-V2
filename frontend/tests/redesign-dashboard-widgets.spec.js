import { test, expect } from '@playwright/test';
import { apiURL, PASSWORD, signInAs, expectNothingClipped } from './redesign-helpers.js';
import { json } from './finance-fixtures.js';

const summary = {
  asOf: '2026-11-11T16:30:00.000Z', currency: 'MYR', companyRevenue: '123.45',
  netOperatingProfit: '100.00', commissionReceivable: '23.45',
};
const emptyDeadlines = { asOf: summary.asOf, total: 0, shown: 0, items: [] };
const snapshot = (page) => page.getByTestId('finance-snapshot');
const deadlines = (page) => page.getByTestId('upcoming-deadlines');
const valueRow = (page, label) => snapshot(page).getByText(label, { exact: true }).locator('..');
const decimalText = (value, currency) => {
  const negative = String(value).startsWith('-');
  const [whole, fraction = '00'] = String(value).replace(/^-/, '').split('.');
  return `${currency} ${negative ? '−' : ''}${BigInt(whole).toLocaleString('en-MY')}.${fraction.padEnd(2, '0')}`;
};

test('dashboard snapshot matches the real canonical ledger and deadline API succeeds', async ({ page, request }) => {
  const auth = await signInAs(page, request);
  const headers = { Authorization: `Bearer ${auth.accessToken}` };
  const [snapshotResponse, reportResponse, deadlineResponse] = await Promise.all([
    request.get(`${apiURL}/analytics/finance-snapshot`, { headers }),
    request.get(`${apiURL}/finance/ledger/report?currency=MYR`, { headers }),
    request.get(`${apiURL}/analytics/upcoming-deadlines`, { headers }),
  ]);
  for (const response of [snapshotResponse, reportResponse, deadlineResponse]) expect(response.status()).toBe(200);
  const data = (await snapshotResponse.json()).data;
  const canonical = (await reportResponse.json()).data.currencies.find((row) => row.currency === 'MYR');
  for (const key of ['companyRevenue', 'netOperatingProfit', 'commissionReceivable']) {
    expect(data[key]).toBe(canonical[key]);
    expect(typeof data[key]).toBe('string');
  }
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  // Finance snapshot moved under Finance page
  await page.goto('/finance');
  for (const [label, key] of [
    ['Earned revenue', 'companyRevenue'],
    ['Net operating profit', 'netOperatingProfit'],
    ['Outstanding university commissions', 'commissionReceivable'],
  ]) {
    await expect(valueRow(page, label)).toContainText(decimalText(data[key], data.currency));
  }
  await expect(snapshot(page).getByRole('link', { name: 'Full dashboard' })).toBeVisible();

  // Deadlines moved under Tasks page
  await page.goto('/tasks');
  await expect(deadlines(page).getByTestId('deadlines-count')).toHaveText(String((await deadlineResponse.json()).data.total));
  expect(errors).toEqual([]);
});

test('snapshot keeps exact large and negative values, displays numeric zero, and dashboard logo uses authenticated bytes', async ({ page, request }) => {
  const response = await request.post(`${apiURL}/auth/login`, { data: { email: 'admin@mashroute.example', password: PASSWORD } });
  expect(response.ok()).toBeTruthy();
  const auth = (await response.json()).data;
  const logo = 'http://127.0.0.1:3001/uploads/tenant-logos/synthetic-dashboard.png';
  auth.user.tenant.logo = logo;
  await page.addInitScript((auth) => {
    localStorage.setItem('mashroute-auth', JSON.stringify({ state: { user: auth.user, accessToken: auth.accessToken, isAuthenticated: true }, version: 0 }));
  }, auth);
  const fileAuth = [];
  await page.route('**/api/v1/files?*', (route) => {
    fileAuth.push(route.request().headers().authorization);
    return route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lYkAAAAASUVORK5CYII=', 'base64') });
  });
  await page.route('**/api/v1/analytics/finance-snapshot', (route) => json(route, {
    ...summary, companyRevenue: '900719925474099.99', netOperatingProfit: '-123456789012345.67', commissionReceivable: 0,
  }));
  await page.route('**/api/v1/analytics/upcoming-deadlines', (route) => json(route, emptyDeadlines));
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  // Verify Finance snapshot on /finance
  await page.goto('/finance');
  await expect(valueRow(page, 'Earned revenue')).toContainText('MYR 900,719,925,474,099.99');
  await expect(valueRow(page, 'Net operating profit')).toContainText('MYR −123,456,789,012,345.67');
  await expect(valueRow(page, 'Outstanding university commissions')).toContainText('MYR 0.00');
  await expect(snapshot(page)).toContainText('As of 12 Nov 2026');

  // Verify Dashboard logo
  await page.goto('/dashboard');
  const image = page.getByRole('main').locator('img[src^="blob:"]').first();
  await expect(image).toBeVisible();
  expect(await image.evaluate((element) => element.complete && element.naturalWidth > 0)).toBe(true);
  expect(fileAuth.length).toBeGreaterThan(0);
  expect(fileAuth.every((header) => header?.startsWith('Bearer '))).toBe(true);

  // Verify pipeline under /tasks
  await page.goto('/tasks');
  const pipeline = page.getByTestId('pipeline');
  await expect(pipeline).not.toContainText('active applications');
  await expect(pipeline.getByRole('img')).toHaveCount(0);
  await expect(pipeline.getByRole('link', { name: /^Completed:/ })).toBeVisible();
  const separated = await pipeline.locator('li').evaluateAll((stages) => stages.every((stage) => {
    const band = stage.querySelector('[data-testid="pipeline-route-band"]');
    const content = stage.lastElementChild;
    const bandBounds = band.getBoundingClientRect();
    return bandBounds.bottom < content.getBoundingClientRect().top
      && [...band.children].every((decoration) => {
        const bounds = decoration.getBoundingClientRect();
        return bounds.top >= bandBounds.top && bounds.bottom <= bandBounds.bottom;
      });
  }));
  expect(separated, 'route dots and lines stay in their own band above every stage label/count').toBe(true);
  await expectNothingClipped(page, 'tasks pipeline exact values');
  expect(errors).toEqual([]);
});

test('snapshot and empty deadline refresh failures remain visible and can be retried', async ({ page, request }) => {
  await signInAs(page, request);
  let failure = true;
  const respond = (route, data) => failure
    ? route.fulfill({ status: 503, json: { success: false, message: 'Synthetic unavailable' } })
    : json(route, data);
  await page.route('**/api/v1/analytics/finance-snapshot', (route) => respond(route, summary));
  await page.route('**/api/v1/analytics/upcoming-deadlines', (route) => respond(route, emptyDeadlines));

  // Finance snapshot retry on /finance
  await page.goto('/finance');
  await expect(snapshot(page).getByRole('alert')).toContainText('Could not load finance');
  failure = false;
  await snapshot(page).getByRole('button', { name: 'Retry' }).click();
  await expect(valueRow(page, 'Earned revenue')).toContainText('MYR 123.45');

  // Deadlines retry on /tasks
  failure = true;
  await page.goto('/tasks');
  await expect(deadlines(page).getByRole('alert')).toContainText('Could not load deadlines');
  failure = false;
  await deadlines(page).getByRole('button', { name: 'Retry' }).click();
  await expect(deadlines(page)).toContainText('No upcoming deadlines');
});

test('deadline links retain the case and View all selects the overdue-and-soon queue', async ({ page, request }) => {
  await signInAs(page, request);
  await page.route('**/api/v1/analytics/finance-snapshot', (route) => json(route, summary));
  await page.route('**/api/v1/analytics/upcoming-deadlines', (route) => json(route, {
    ...emptyDeadlines, total: 12, shown: 2, items: [
      { id: 'due-app', title: 'Synthetic overdue case', applicationId: 'synthetic-app', applicationRef: 'APP-SYNTHETIC', dueAt: '2020-01-01T00:00:00Z', priority: 'HIGH' },
      { id: 'due-student', title: 'Synthetic student task', studentId: 'synthetic-student', studentRef: 'Synthetic Student', dueAt: '2099-01-01T00:00:00Z', priority: 'MEDIUM' },
    ],
  }));
  const taskQueries = [];
  await page.route('**/api/v1/workspace/tasks?*', (route) => {
    taskQueries.push(new URL(route.request().url()).searchParams.get('view'));
    return json(route, { rows: [], pagination: { total: 0 } });
  });
  await page.goto('/tasks');
  await expect(deadlines(page).getByRole('link', { name: /Synthetic overdue case/ })).toHaveAttribute('href', '/applications/synthetic-app');
  await expect(deadlines(page).getByRole('link', { name: /Synthetic overdue case/ })).toContainText('Overdue');
  await expect(deadlines(page).getByRole('link', { name: /Synthetic student task/ })).toHaveAttribute('href', '/students/synthetic-student');
  const all = deadlines(page).getByRole('link', { name: 'View all' });
  await all.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/tasks\?view=deadlines$/);
  await expect(page.getByRole('button', { name: 'Overdue & due soon', exact: true })).toBeVisible();
  await expect.poll(() => taskQueries).toContain('deadlines');
});
