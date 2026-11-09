import { test, expect } from '@playwright/test';
const api = 'http://127.0.0.1:3001/api/v1';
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
  await page.goto('/finance');
  await expect(
    page.getByRole('heading', { name: 'Finance', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Company Revenue', { exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'University commissions/claims', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Add contract version', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.getByRole('button', { name: 'Reports', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Export CSV' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export PDF' })).toBeVisible();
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
    path: `../docs/qa/finance-${info.project.name}.png`,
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
    page.getByText('Company Revenue', { exact: true }),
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
      page.getByText('Company Revenue', { exact: true }),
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
  await page
    .getByRole('button', { name: 'Accounts/reconciliation', exact: true })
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
