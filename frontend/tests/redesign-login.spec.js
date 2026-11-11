import { test, expect } from '@playwright/test';
import { PASSWORD, accounts, expectNoHorizontalScroll, signInAs, tabTo } from './redesign-helpers';

const email = (page) => page.getByLabel('Email address');
const password = (page) => page.getByLabel('Password', { exact: true });
const destinations = { admin: /\/dashboard$/, staff: /\/dashboard$/, agent: /\/agent\/commissions$/, pending: /\/pending$/, rejected: /\/rejected$/ };

test.describe('Login', () => {
  for (const role of Object.keys(destinations)) {
    test(`keyboard-only sign-in reaches the ${role} destination`, async ({ page }) => {
      await page.goto('/login');
      await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
      await tabTo(page, email(page));
      await page.keyboard.type(accounts[role]);
      await page.keyboard.press('Tab');
      await expect(password(page)).toBeFocused();
      await page.keyboard.type(PASSWORD);
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(destinations[role]);
      if (role === 'pending') await expect(page.getByRole('heading', { level: 1, name: 'Waiting for approval' })).toBeVisible();
      if (role === 'rejected') await expect(page.getByRole('heading', { level: 1, name: 'Account request not approved' })).toBeVisible();
    });
  }

  test('invalid credentials: announced, the email stays, the password is cleared and focused, then recovery works', async ({ page }) => {
    await page.goto('/login');
    await email(page).fill(accounts.admin);
    await password(page).fill('not-the-password');
    await page.keyboard.press('Enter');
    // the server's own wording is shown as sent, followed by what to do next
    const rejected = page.getByRole('alert').filter({ hasText: 'Invalid credentials' });
    await expect(rejected).toBeVisible();
    await expect(rejected).toContainText('Check your email address and password, then try again.');
    await expect(email(page)).toHaveValue(accounts.admin);
    await expect(password(page)).toHaveValue('');
    await expect(password(page)).toBeFocused();
    await expect(page.getByRole('link', { name: 'Reset your password' })).toBeVisible();
    await page.keyboard.type(PASSWORD);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test('validation appears next to the field, is announced, and focus moves to the first invalid field', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Enter your email address' })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'Enter your password' })).toBeVisible();
    await expect(email(page)).toBeFocused();
    await expect(email(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(email(page)).toHaveAttribute('aria-describedby', /.+/);
    await email(page).fill('not-an-email');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Enter a valid email address' })).toBeVisible();
  });

  test('one request is sent however many times submit is triggered, and the layout does not move', async ({ page }) => {
    let calls = 0;
    await page.route('**/auth/login', async (route) => { calls++; await new Promise((resolve) => setTimeout(resolve, 700)); await route.continue(); });
    await page.goto('/login');
    await email(page).fill(accounts.staff);
    await password(page).fill(PASSWORD);
    const button = page.locator('form button[type="submit"]');
    const before = await button.boundingBox();
    await button.dblclick();
    await page.keyboard.press('Enter');
    await expect(button).toBeDisabled();
    await expect(button).toHaveAttribute('aria-busy', 'true');
    await expect(page.getByRole('button', { name: /Signing in/ })).toBeVisible();
    const during = await button.boundingBox();
    expect(Math.abs(during.width - before.width) + Math.abs(during.height - before.height) + Math.abs(during.y - before.y)).toBeLessThan(2);
    await expect(page).toHaveURL(/\/dashboard$/);
    expect(calls).toBe(1);
  });

  test('the password toggle has a name and state, and the caret does not move (pointer and keyboard)', async ({ page }) => {
    await page.goto('/login');
    await password(page).fill('abc123XYZ');
    await password(page).evaluate((element) => element.setSelectionRange(4, 4));
    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(password(page)).toHaveAttribute('type', 'text');
    await expect(page.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => password(page).evaluate((element) => [element.selectionStart, element.selectionEnd])).toEqual([4, 4]);
    await expect(password(page)).toBeFocused();
    const hide = page.getByRole('button', { name: 'Hide password' });
    await hide.focus();
    await page.keyboard.press('Enter');
    await expect(password(page)).toHaveAttribute('type', 'password');
    await expect(page.getByRole('button', { name: 'Show password' })).toBeFocused();
    await expect.poll(() => password(page).evaluate((element) => element.selectionStart)).toBe(4);
  });

  test('Forgot password opens and confirms without revealing whether the account exists', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Reset your password' })).toBeVisible();
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Enter your email address' })).toBeVisible();
    await email(page).fill('nobody.at.all@example.invalid');
    await page.getByRole('button', { name: 'Send reset link' }).click();
    const sent = page.getByTestId('reset-sent');
    await expect(sent).toContainText('If an account exists for');
    await expect(sent).toContainText('nobody.at.all@example.invalid');
    await page.getByRole('link', { name: 'Back to sign in' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('offline: the failure says so, the email is kept, and Try again works once reconnected', async ({ page, context }) => {
    await page.goto('/login');
    await email(page).fill(accounts.admin);
    await password(page).fill(PASSWORD);
    await context.setOffline(true);
    await expect(page.getByRole('status').filter({ hasText: 'You are offline' })).toBeVisible();
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert').filter({ hasText: /offline|could not be reached/ })).toBeVisible();
    await expect(email(page)).toHaveValue(accounts.admin);
    await context.setOffline(false);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test('an expired session and a completed password reset each explain themselves, once', async ({ page }) => {
    await page.goto('/login?session=expired');
    await expect(page.getByRole('status').filter({ hasText: 'Your session expired' })).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto('/login?reset=success');
    await expect(page.getByRole('status').filter({ hasText: 'Password updated' })).toBeVisible();
  });

  test('suspended company: sign-in is refused with a readable reason and no way to retry blindly', async ({ page }) => {
    await page.goto('/login');
    await email(page).fill(accounts.suspended);
    await password(page).fill(PASSWORD);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert').filter({ hasText: 'suspended' })).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('pending company can re-check its status, and rejected shows the reason and next step', async ({ page }) => {
    await page.goto('/login');
    await email(page).fill(accounts.pending);
    await password(page).fill(PASSWORD);
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Check approval status' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Still waiting for approval' })).toBeVisible();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await email(page).fill(accounts.rejected);
    await password(page).fill(PASSWORD);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('rejected-account')).toContainText('registration certificate was unreadable');
    await expect(page.getByRole('link', { name: 'Contact support' })).toHaveAttribute('href', /^mailto:/);
  });

  test('a signed-in visitor is sent straight to their workspace', async ({ page, request }) => {
    await signInAs(page, request, 'agent');
    await page.goto('/login');
    await expect(page).toHaveURL(/\/agent\/commissions$/);
  });

  test('layout: the form comes first on a phone, the brand panel shows on a wide screen, nothing scrolls sideways', async ({ page }, info) => {
    await page.goto('/login');
    await expectNoHorizontalScroll(page);
    const box = await email(page).boundingBox();
    if (info.project.name === 'phone') {
      expect(box.y).toBeLessThan(420);
      await expect(page.locator('aside')).toBeHidden();
    } else {
      await expect(page.locator('aside')).toBeVisible();
      await expect(page.locator('aside [data-testid="route-line"] [data-stop]')).toHaveCount(4);
    }
    await expect(page.locator('aside a, aside button')).toHaveCount(0);
  });
});
