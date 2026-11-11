// Platform operator (super admin): the platform screens load cleanly, and destructive actions on a company ask in the portal's own
// dialog (permanent deletion needs the typed word) without changing anything when cancelled.
import { test, expect } from '@playwright/test';
import { apiURL, expectNoHorizontalScroll, signInAs } from './redesign-helpers.js';

test('platform screens load as the operator without errors or overflow', async ({ page, request }) => {
  const problems = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('response', (response) => { if (response.url().includes('/api/') && response.status() >= 400) problems.push(`${response.status()} ${new URL(response.url()).pathname}`); });
  const auth = await signInAs(page, request, 'super');
  const read = async (path) => (await (await request.get(`${apiURL}${path}`, { headers: { Authorization: `Bearer ${auth.accessToken}` } })).json()).data || [];
  const tenants = await read('/tenants?limit=100'), universities = await read('/universities');
  const tenant = tenants.find((row) => row.slug === 'mashroute-upgrade-preview') || tenants[0], university = universities[0];
  const screens = [['/super-admin', 'Platform Overview'], ['/super-admin/tenants', 'Manage Tenants'], ['/super-admin/approvals', 'Company Approval Requests'], ['/super-admin/analytics', 'Analytics'], ['/super-admin/activity', 'Activity Log'], ['/super-admin/tenants/new', 'Create Company / Tenant'], ['/super-admin/universities', 'Universities']];
  if (tenant) screens.push([`/super-admin/tenants/${tenant.id}`, tenant.name], [`/super-admin/tenants/${tenant.id}/edit`, 'Edit Tenant']);
  if (university) screens.push([`/super-admin/universities/${university.id}`, university.name]);
  expect(screens.length, 'the synthetic tenant and a university exist, so every platform screen is visited').toBe(10);
  for (const [path, heading] of screens) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
  expect(problems, 'no failed requests or script errors').toEqual([]);
});

test('suspending or deleting a company asks first; Escape cancels and returns focus', async ({ page, request }) => {
  const native = [];
  page.on('dialog', async (dialog) => { native.push(dialog.message()); await dialog.dismiss(); });
  await signInAs(page, request, 'super');
  await page.goto('/super-admin/tenants');
  const suspend = page.locator('button[title="Suspend"]').first();
  await suspend.waitFor({ state: 'visible', timeout: 10000 });
  await suspend.click();
  const first = page.getByRole('dialog', { name: 'Suspend this company?' });
  await expect(first).toContainText('All their users will lose access');
  await expect(first.getByRole('button', { name: 'Cancel' }), 'focus has moved into the dialog before a key is pressed, as it has for a person').toBeFocused();
  await page.keyboard.press('Escape');
  await expect(first).toHaveCount(0);
  await expect(suspend).toBeFocused();

  const remove = page.locator('button[title="Delete"]').first();
  await remove.click();
  const dialog = page.getByRole('dialog', { name: /^Permanently delete / });
  await expect(dialog).toContainText('It cannot be undone.');
  const confirm = dialog.getByRole('button', { name: 'Delete company permanently' });
  await expect(confirm, 'permanent deletion is gated by the typed word').toBeDisabled();
  await dialog.getByLabel(/Type DELETE to confirm/).fill('DELETE');
  await expect(confirm).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(remove).toBeFocused();
  expect(native, 'no browser pop-ups').toEqual([]);
});
