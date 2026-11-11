import { test, expect } from '@playwright/test';

const apiURL = process.env.PLAYWRIGHT_API_URL || 'http://127.0.0.1:3001/api/v1';

async function signIn(page, request, account = 'admin') {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const response = await request.post(`${apiURL}/auth/login`, { data: { email: `${account}@mashroute.example`, password: 'MashRoutePreview!2026' } });
  expect(response.ok()).toBeTruthy();
  const auth = (await response.json()).data;
  await page.addInitScript((value) => {
    localStorage.setItem('mashroute-auth', JSON.stringify({ state: { user: value.user, accessToken: value.accessToken, isAuthenticated: true }, version: 0 }));
    localStorage.setItem('mashroute-theme', 'light');
  }, auth);
  return auth;
}

async function capture(page, info, name, heading, role) {
  await expect(page.getByRole('heading', { name: heading, exact: true }).first()).toBeVisible();
  if (role) await expect(page.getByTestId('active-role')).toHaveText(role);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: `../docs/qa/review-2026-11-11/${name}-${info.project.name}.png`, fullPage: true, animations: 'disabled' });
}

test('admin dashboard and analytics share semantic status colors with visible recovery', async ({ page, request }, info) => {
  await signIn(page, request);
  let fail = true;
  await page.route('**/analytics/dashboard', (route) => fail ? route.fulfill({ status: 503, json: { message: 'Synthetic analytics outage' } }) : route.continue());
  await page.goto('/analytics');
  await expect(page.getByRole('alert')).toContainText('Synthetic analytics outage');
  fail = false;
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByText('Paid invoices', { exact: true })).toBeVisible();
  await expect(page.getByText('Total Revenue', { exact: true })).toHaveCount(0);
  await expect(page.locator('.recharts-pie-sector path').first()).toBeVisible();
  const analyticsColors = await page.locator('.recharts-pie-sector path').evaluateAll((paths) => paths.map((path) => path.getAttribute('fill')).sort());
  await capture(page, info, 'analytics-light', 'Analytics', 'tenant admin');
  await page.getByRole('button', { name: 'Toggle color theme' }).click();
  await capture(page, info, 'analytics-dark', 'Analytics', 'tenant admin');
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Your next actions' })).toBeVisible();
  await expect(page.getByText('Total Students', { exact: true })).toBeVisible();
  await expect(page.getByText('Total Students', { exact: true }).locator('xpath=../..')).toHaveCSS('opacity', '1');
  await expect(page.locator('.recharts-pie-sector path').first()).toBeVisible();
  expect(await page.locator('.recharts-pie-sector path').evaluateAll((paths) => paths.map((path) => path.getAttribute('fill')).sort())).toEqual(analyticsColors);
  await capture(page, info, 'dashboard-light', 'Your next actions', 'tenant admin');
  await page.getByRole('button', { name: 'Toggle color theme' }).click();
  await capture(page, info, 'dashboard-dark', 'Your next actions', 'tenant admin');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.portal-navigation')).not.toBeVisible();
  await expect(page.locator('.portal-toolbar')).not.toBeVisible();
  await expect(page.locator('main')).toHaveCSS('overflow', 'visible');
});

test('payment setup traps focus, closes with Escape, restores focus and retries failed accounts', async ({ page, request }, info) => {
  await signIn(page, request);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/applications/preview-application-1?tab=payments');
  const trigger = page.getByRole('button', { name: /^(Initial \/ University Fees|Edit Initial Fees)$/ });
  await expect(trigger).toBeVisible();
  let fail = true;
  await page.route('**/emgs-payments/accounts?**', (route) => fail ? route.fulfill({ status: 503, json: { message: 'Synthetic account outage' } }) : route.continue());
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: /Initial \/ University Fees/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('alert')).toContainText('Synthetic account outage');
  fail = false;
  await dialog.getByRole('button', { name: 'Retry payment accounts' }).click();
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  for (let index = 0; index < 24; index++) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBeTruthy();
  }
  await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeVisible();
  await dialog.evaluate((element) => { element.scrollTop = 0; });
  await capture(page, info, 'payment-setup-light', /Initial \/ University Fees/, 'tenant admin');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.getByRole('button', { name: 'Toggle color theme' }).click();
  await trigger.click();
  await expect(dialog.getByRole('combobox', { name: 'Payment account' })).toBeEnabled();
  await capture(page, info, 'payment-setup-dark', /Initial \/ University Fees/, 'tenant admin');
});

for (const [account, role] of [['staff', 'staff'], ['agent', 'registered agent']]) {
  test(`${account} sees immediate tasks and personal earnings in both themes`, async ({ page, request }, info) => {
    await signIn(page, request, account);
    await page.goto('/tasks');
    await expect(page.getByRole('status').filter({ hasText: /Loading/ })).toHaveCount(0);
    await capture(page, info, `${account}-tasks-light`, 'Tasks', role);
    await page.getByRole('button', { name: 'Toggle color theme' }).click();
    await capture(page, info, `${account}-tasks-dark`, 'Tasks', role);
    await page.goto('/finance');
    await expect(page.getByRole('status').filter({ hasText: /Loading financial overview/ })).toHaveCount(0);
    await capture(page, info, `${account}-earnings-light`, 'My earnings', role);
  });
}

test('public landing and authentication retain the shared theme on mobile and desktop', async ({ page }, info) => {
  await page.addInitScript(() => { localStorage.removeItem('mashroute-auth'); localStorage.setItem('mashroute-theme', 'light'); });
  await page.goto('/');
  await expect(page.locator('h1')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: `../docs/qa/review-2026-11-11/public-landing-${info.project.name}-light.png`, fullPage: true, animations: 'disabled' });
  await page.goto('/login');
  await expect(page.getByRole('button', { name: /Sign in/i })).toBeVisible();
  await page.screenshot({ path: `../docs/qa/review-2026-11-11/auth-login-${info.project.name}-light.png`, fullPage: true, animations: 'disabled' });
  await page.getByRole('button', { name: /Switch to dark mode/i }).click();
  await page.screenshot({ path: `../docs/qa/review-2026-11-11/auth-login-${info.project.name}-dark.png`, fullPage: true, animations: 'disabled' });
});

test('super administrator sees platform actions in both themes', async ({ page, request }, info) => {
  await signIn(page, request, 'superadmin');
  await page.goto('/super-admin');
  await expect(page.getByText('Total Tenants', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Review company approvals' })).toBeVisible();
  await capture(page, info, 'superadmin-platform-light', 'Platform Overview', 'super admin');
  await page.getByRole('button', { name: 'Toggle color theme' }).click();
  await capture(page, info, 'superadmin-platform-dark', 'Platform Overview', 'super admin');
});

test('private payment proof uses the authenticated file endpoint inside an accessible dialog', async ({ page, request }, info) => {
  const auth = await signIn(page, request);
  const privatePath = '/uploads/synthetic-review-proof.png';
  let authenticated = false;
  await page.route('**/emgs-payments/applications/preview-application-1', (route) => route.fulfill({ json: { data: { fees: [], totals: [], transactions: [{ id: 'synthetic-proof', amount: '1000', currency: 'MYR', status: 'PROOF_UPLOADED', paymentDate: '2026-11-11', proofFileUrl: privatePath }] } } }));
  await page.route('**/api/v1/files?**', (route) => {
    expect(new URL(route.request().url()).searchParams.get('url')).toBe(privatePath);
    authenticated = route.request().headers().authorization === `Bearer ${auth.accessToken}`;
    return route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64') });
  });
  await page.goto('/applications/preview-application-1?tab=payments');
  const trigger = page.getByRole('button', { name: 'Proof', exact: true }).first();
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Payment Proof Preview' });
  await expect(dialog.locator('iframe')).toHaveAttribute('src', /^blob:/);
  expect(authenticated).toBeTruthy();
  await capture(page, info, 'private-proof-dialog-light', 'Payment Proof Preview', 'tenant admin');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('payment account options cannot be replaced by a slower currency selection', async ({ page, request }) => {
  await signIn(page, request);
  let release;
  let delayed = false;
  const gate = new Promise((resolve) => { release = resolve; });
  await page.route('**/emgs-payments/accounts?**', async (route) => {
    if (new URL(route.request().url()).searchParams.get('currency') !== 'USD') return route.continue();
    delayed = true;
    await gate;
    return route.fulfill({ json: { data: [{ id: 'synthetic-usd-account', currency: 'USD', label: 'Delayed USD account', bankName: 'Synthetic', maskedAccountNumber: '***USD', isDefault: true }] } });
  });
  await page.goto('/applications/preview-application-1?tab=payments');
  await page.getByRole('button', { name: /^(Initial \/ University Fees|Edit Initial Fees)$/ }).click();
  const dialog = page.getByRole('dialog', { name: /Initial \/ University Fees/ });
  const account = dialog.getByRole('combobox', { name: 'Payment account' });
  await expect(account).toBeEnabled();
  await expect(account).not.toHaveValue('');
  const originalAccount = await account.inputValue();
  const currency = dialog.getByRole('combobox', { name: 'Currency' });
  try {
    await currency.selectOption('USD');
    await expect.poll(() => delayed).toBeTruthy();
    await expect(account).toBeDisabled();
    await expect(account).toHaveValue('');
    await currency.selectOption('MYR');
    await expect(account).toHaveValue(originalAccount);
    const response = page.waitForResponse((result) => result.url().includes('/emgs-payments/accounts?') && result.url().includes('USD'));
    release();
    await response;
    await expect(currency).toHaveValue('MYR');
    await expect(account).toHaveValue(originalAccount);
    await expect(account.locator('option')).not.toContainText(['Delayed USD account']);
  } finally { release(); }
});
