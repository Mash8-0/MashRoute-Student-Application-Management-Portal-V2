import { test, expect } from '@playwright/test';
const api = process.env.PLAYWRIGHT_API_URL || 'http://127.0.0.1:3001/api/v1';
const amount = (value) => { const [whole, fraction = '00'] = String(value).split('.'); return `${BigInt(whole).toLocaleString('en-MY')}.${fraction}`; };
test.beforeEach(async ({ page, request }) => {
  const response = await request.post(`${api}/auth/login`, {
    data: {
      email: 'admin@mashroute.example',
      password: 'MashRoutePreview!2026',
    },
  });
  expect(response.ok()).toBeTruthy();
  const auth = (await response.json()).data;
  await page.addInitScript(
    (value) =>
      localStorage.setItem(
        'mashroute-auth',
        JSON.stringify({
          state: {
            user: value.user,
            accessToken: value.accessToken,
            isAuthenticated: true,
          },
          version: 0,
        }),
      ),
    auth,
  );
});
test('finance navigation, reports, keyboard dialog, integration diagnostics and responsive layout', async ({
  page,
}, info) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const reportResponse = page.waitForResponse((response) => new URL(response.url()).pathname.endsWith('/finance/ledger/report') && response.ok());
  await page.goto('/finance');
  const report = (await (await reportResponse).json()).data;
  const totals = report.currencies.find((row) => row.currency === 'MYR');
  await expect(page.getByTestId('active-role')).toHaveText('tenant admin');
  await expect(
    page.getByRole('heading', { name: 'Finance', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Earned revenue', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('main').getByText(/MYR [\d,]+\.\d{2}/).first()).toBeVisible();
  for (const key of ['companyRevenue', 'netOperatingProfit', 'totalRecognizedExpenses', 'commissionReceivable']) {
    await expect(page.getByTestId(`finance-summary-${key}`).getByTestId('summary-amount')).toHaveText(amount(totals[key]));
  }
  for (const theme of ['light', 'dark']) {
    if ((await page.locator('html').getAttribute('class') || '').includes('dark') !== (theme === 'dark')) await page.getByRole('button', { name: 'Toggle color theme' }).click();
    await expect(page.getByRole('heading', { name: 'Finance', exact: true })).toBeVisible();
    await expect(page.getByTestId('active-role')).toHaveText('tenant admin');
    await page.screenshot({ path: `../docs/qa/finance-dashboard-2026-11-11/legacy-regressions/finance-overview-${info.project.name}-${theme}.png`, fullPage: true, animations: 'disabled' });
    const cash = page.getByRole('region', { name: 'Recorded cash movements' });
    await cash.scrollIntoViewIfNeeded();
    await expect(cash.getByRole('heading', { name: 'Cash in and out' })).toBeVisible();
    await expect(cash.getByText('Cash in', { exact: false }).first()).toBeVisible();
    await page.screenshot({ path: `../docs/qa/finance-dashboard-2026-11-11/legacy-regressions/finance-cash-${info.project.name}-${theme}.png`, fullPage: true, animations: 'disabled' });
    await page.locator('main').evaluate((element) => { element.scrollTop = 0; });
  }
  await page.getByTestId('finance-summary-companyRevenue').getByRole('button', { name: 'View records for Earned revenue', exact: true }).click();
  const records = page.getByRole('dialog', { name: 'Earned revenue', exact: true });
  await expect(records).toBeVisible();
  for (const journal of report.journals.filter((row) => row.lines.some((line) => ['REVENUE_COMMISSION', 'REVENUE_FEE'].includes(line.account)))) {
    await expect(records).toContainText(journal.reference);
    for (const line of journal.lines.filter((row) => ['REVENUE_COMMISSION', 'REVENUE_FEE'].includes(row.account))) await expect(records).toContainText(`Debit ${amount(line.debit)} · Credit ${amount(line.credit)} MYR`);
  }
  await page.screenshot({ path: `../docs/qa/finance-dashboard-2026-11-11/legacy-regressions/finance-revenue-records-${info.project.name}-dark.png`, fullPage: true, animations: 'disabled' });
  await page.keyboard.press('Escape');
  await page.getByRole('navigation', { name: 'Finance sections' }).getByRole('link', { name: 'University commissions/claims', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Application commission schedule' })).toBeVisible();
  for (const theme of ['light', 'dark']) {
    if ((await page.locator('html').getAttribute('class') || '').includes('dark') !== (theme === 'dark')) await page.getByRole('button', { name: 'Toggle color theme' }).click();
    await expect(page.getByRole('heading', { name: 'Finance', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Application commission schedule' })).toBeVisible();
    await expect(page.getByTestId('active-role')).toHaveText('tenant admin');
    await page.screenshot({ path: `../docs/qa/finance-dashboard-2026-11-11/legacy-regressions/finance-commissions-${info.project.name}-${theme}.png`, fullPage: true, animations: 'disabled' });
  }
  await page
    .getByRole('button', { name: 'Add contract version', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.getByRole('navigation', { name: 'Finance sections' }).getByRole('link', { name: 'Reports', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Export CSV' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export PDF' })).toBeVisible();
  const csvResponse = page.waitForResponse((response) => new URL(response.url()).pathname.endsWith('/finance/ledger/report.csv') && response.ok());
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const csv = (await (await csvResponse).text()).replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).map((line) => line.split(',').map((cell) => cell.replace(/^"|"$/g, '')));
  const myr = csv.slice(1).find((row) => row[0] === 'MYR');
  for (const key of ['companyRevenue', 'operatingExpenses', 'netOperatingProfit', 'cashBalance', 'expensePayable', 'commissionReceivable']) expect(myr[csv[0].indexOf(key)]).toBe(totals[key]);
  await page.goto('/settings');
  await page
    .getByRole('button', { name: 'Email & storage', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Email & private storage' }),
  ).toBeVisible();
  await expect(page.getByText(/Outbound sending: Disabled/)).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  await page.screenshot({
    path: `../docs/qa/finance-dashboard-2026-11-11/legacy-regressions/settings-integrations-${info.project.name}-dark.png`,
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
test('rocket respects reduced motion and finance retains data during refresh', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/finance');
  await expect(
    page.getByText('Earned revenue', { exact: true }),
  ).toBeVisible();
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/finance/ledger/report?**', async (route) => {
    await gate;
    await route.continue();
  });
  try {
    await page.getByRole('combobox').first().selectOption('BDT');
    await expect(
      page.getByText('Earned revenue', { exact: true }),
    ).toBeVisible();
    await expect(page.locator('.rocket-body').first()).toHaveCSS(
      'animation-name',
      'none',
    );
  } finally {
    release();
  }
  await expect(page.getByText(/BDT 0.00/).first()).toBeVisible();
});
test('a committed finance request with a lost response reconciles without posting twice', async ({
  page,
}) => {
  const name = `Browser reconciliation ${Date.now()}`;
  let posts = 0;
  await page.goto('/finance');
  await page.getByRole('navigation', { name: 'Finance sections' }).getByRole('link', { name: 'Accounts/reconciliation', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Add cash or bank account', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  await page.route(
    '**/finance/ledger/actions/CREATE_ACCOUNT',
    async (route) => {
      posts++;
      await route.fetch();
      await route.abort('timedout');
    },
  );
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    dialog.getByText(
      'The result is unconfirmed. Check the operation before retrying.',
    ),
  ).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Save', exact: true }),
  ).toBeDisabled();
  await dialog
    .getByRole('button', { name: 'Check result / safely resume', exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  expect(posts).toBe(1);
});
