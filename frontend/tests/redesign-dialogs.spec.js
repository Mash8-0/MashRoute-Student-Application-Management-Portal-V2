// Dialogs and confirmations across the portal: no browser pop-ups, every overlay is a named dialog that keeps focus inside, closes on
// Escape and gives focus back; destructive actions ask in the portal's own dialog (and permanent deletion asks for a typed word).
import { test, expect } from '@playwright/test';
import { signInAs } from './redesign-helpers.js';

const noNativeDialogs = (page) => {
  const seen = [];
  page.on('dialog', async (dialog) => { seen.push(`${dialog.type()}: ${dialog.message().slice(0, 60)}`); await dialog.dismiss(); });
  return seen;
};

test('permanent deletion asks in a dialog and needs the word DELETE; cancelling returns focus and deletes nothing', async ({ page, request }) => {
  const native = noNativeDialogs(page);
  await signInAs(page, request, 'admin');
  await page.goto('/restore');
  const trigger = page.getByRole('button', { name: /^Delete$/ }).first();
  await expect(trigger).toBeVisible();
  const rowText = await trigger.locator('xpath=ancestor::tr').innerText();
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: /^Permanently delete / });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('This cannot be undone.');
  const confirm = dialog.getByRole('button', { name: 'Delete permanently' });
  await expect(confirm, 'the button stays off until the word is typed').toBeDisabled();
  await dialog.getByLabel(/Type DELETE to confirm/).fill('delete');
  await expect(confirm, 'the word must match exactly').toBeDisabled();
  await dialog.getByLabel(/Type DELETE to confirm/).fill('DELETE');
  await expect(confirm).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger, 'focus returns to the control that asked').toBeFocused();
  await expect(page.getByRole('row').filter({ hasText: rowText.split('\n')[0] }).first(), 'nothing was deleted').toBeVisible();
  expect(native, 'no browser pop-ups').toEqual([]);
});

test('overlays are named dialogs: focus moves in and stays in, Escape closes, focus returns', async ({ page, request }) => {
  const native = noNativeDialogs(page);
  await signInAs(page, request, 'admin');
  for (const [path, opener, name] of [['/agents', 'Add Agent', 'Add agent'], ['/intakes', 'Create Intake', 'Create intake']]) {
    await page.goto(path);
    if (path === '/intakes') await expect(page.getByRole('dialog'), 'the intake dialog starts closed').toHaveCount(0);
    const button = page.getByRole('button', { name: opener, exact: true });
    await button.click();
    const dialog = page.getByRole('dialog', { name });
    await expect(dialog, `${name} is a named dialog`).toBeVisible();
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expect.poll(() => dialog.evaluate((element) => element.contains(document.activeElement)), 'focus moves into the dialog').toBe(true);
    for (let step = 0; step < 40; step += 1) await page.keyboard.press('Tab');
    expect(await dialog.evaluate((element) => element.contains(document.activeElement)), 'Tab stays inside the dialog').toBe(true);
    for (let step = 0; step < 40; step += 1) await page.keyboard.press('Shift+Tab');
    expect(await dialog.evaluate((element) => element.contains(document.activeElement)), 'Shift+Tab stays inside the dialog').toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(button, 'focus returns to the opener').toBeFocused();
  }
  expect(native).toEqual([]);
});

test('notifications close on Escape and give focus back to the bell', async ({ page, request }) => {
  await signInAs(page, request, 'admin');
  await page.goto('/dashboard');
  const bell = page.getByRole('button', { name: 'Notifications' });
  await bell.click();
  await expect(bell).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(bell).toHaveAttribute('aria-expanded', 'false');
  await expect(bell).toBeFocused();
});

test('staff actions are a named menu; removing someone asks first, names them, and Escape keeps them', async ({ page, request }) => {
  const native = noNativeDialogs(page);
  await signInAs(page, request, 'admin');
  await page.goto('/users');
  const trigger = page.getByRole('button', { name: /^Actions for / }).first();
  await trigger.waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
  test.skip(await trigger.count() === 0, 'No other staff member in this tenant');
  await trigger.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Delete User' }).click();
  const dialog = page.getByRole('dialog', { name: /^Delete .+\?$/ });
  await expect(dialog).toContainText('This cannot be undone.');
  await expect(dialog.getByRole('button', { name: 'Cancel' }), 'focus has moved into the dialog before a key is pressed, as it has for a person').toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger, 'focus returns to the menu button').toBeFocused();
  expect(native).toEqual([]);
});
