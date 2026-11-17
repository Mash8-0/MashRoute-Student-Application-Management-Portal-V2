import { test, expect } from '@playwright/test';
import { expectNoHorizontalScroll, tabTo } from './redesign-helpers';

const stage = (page, name) => page.getByRole('radio', { name, exact: true });
const markerLeft = (page) => page.getByTestId('route-marker').evaluate((element) => parseFloat(element.style.left));

test.describe('Home', () => {
  test('one promise, one heading, and the account destinations are in the header and the hero', async ({ page }, info) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Manage student applications from first enquiry to arrival.');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    const header = page.getByRole('banner');
    await expect(header.getByRole('link', { name: 'MashRoute home' })).toBeVisible();
    await expect(header.getByRole('link', { name: 'Sign in' })).toBeVisible();
    if (info.project.name === 'desktop') await expect(header.getByRole('link', { name: 'Register your agency' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: 'Register your agency' }).first()).toHaveAttribute('href', '/signup');
    await expect(page.getByRole('button', { name: 'Explore the workflow' })).toBeVisible();
    await expectNoHorizontalScroll(page);
  });

  test('selecting EMGS moves the single marker and updates the sample stage, document and next step', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('sample-label')).toContainText('Sample');
    await expect(page.getByTestId('journey-stage')).toHaveText('Application submitted');
    const before = await markerLeft(page);
    await stage(page, 'EMGS').click();
    await expect(stage(page, 'EMGS')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('journey-stage')).toHaveText('EMGS processing');
    await expect(page.getByTestId('journey-document')).toContainText('EMGS approval letter');
    await expect(page.getByTestId('journey-document')).toContainText('Waiting for EMGS');
    await expect(page.getByTestId('journey-next')).toContainText('confirms EMGS progress');
    await expect.poll(() => markerLeft(page)).toBeCloseTo(200 / 3, 0);
    expect(before).toBe(0);
    await expect(page.getByTestId('route-marker')).toHaveCount(1);
    // the live region that announces the change carries the same sample
    await expect(page.getByRole('status', { name: 'Sample application details' })).toContainText('EMGS processing');
  });

  test('keyboard: arrows, Home and End move between all four stages; the route has one tab stop', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('[role=radio][tabindex="0"]')).toHaveCount(1);
    await stage(page, 'Application').focus();
    await page.keyboard.press('ArrowRight'); await expect(stage(page, 'Offer')).toBeFocused();
    await expect(page.getByTestId('journey-stage')).toHaveText('Offer letter issued');
    await page.keyboard.press('ArrowRight'); await expect(page.getByTestId('journey-stage')).toHaveText('EMGS processing');
    await page.keyboard.press('End'); await expect(page.getByTestId('journey-stage')).toHaveText('Arrival confirmed');
    await expect.poll(() => markerLeft(page)).toBeCloseTo(100, 0);
    await page.keyboard.press('ArrowLeft'); await expect(page.getByTestId('journey-stage')).toHaveText('EMGS processing');
    await page.keyboard.press('Home'); await expect(page.getByTestId('journey-stage')).toHaveText('Application submitted');
    await page.getByRole('button', { name: 'Next stage' }).click();
    await expect(page.getByTestId('journey-stage')).toHaveText('Offer letter issued');
    await expect(page.getByRole('button', { name: 'Previous stage' })).toBeEnabled();
  });

  test('nothing advances without the visitor: the pace is theirs', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(2500);
    await expect(page.getByTestId('journey-stage')).toHaveText('Application submitted');
  });

  test('reduced motion: every stage stays selectable and the final state appears at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const draw = await page.locator('.route-draw').evaluate((element) => parseFloat(getComputedStyle(element).animationDuration));
    expect(draw, 'the route draw is not animated').toBeLessThanOrEqual(0.01);
    for (const [name, text, fraction] of [['Offer', 'Offer letter issued', 100 / 3], ['EMGS', 'EMGS processing', 200 / 3], ['Arrival', 'Arrival confirmed', 100], ['Application', 'Application submitted', 0]]) {
      await stage(page, name).click();
      await expect(page.getByTestId('journey-stage')).toHaveText(text);
      await expect.poll(() => markerLeft(page)).toBeCloseTo(fraction, 0);
    }
    const transition = await page.getByTestId('route-marker').evaluate((element) => parseFloat(getComputedStyle(element).transitionDuration));
    expect(transition).toBeLessThanOrEqual(0.01);
  });

  test('"Explore the workflow" scrolls to the sample and moves focus to its heading', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Explore the workflow' }).click();
    await expect(page.getByRole('heading', { name: 'Follow one application' })).toBeFocused();
    await expect(page.getByTestId('journey-demo')).toBeInViewport();
  });

  test('sign-in and registration are reachable from the header, the hero, the menu or footer, and the contact section', async ({ page }, info) => {
    const phone = info.project.name === 'phone';
    const visit = async (open, name, url) => {
      await page.goto('/');
      await open();
      await page.getByRole('link', { name, exact: true }).first().click();
      await expect(page).toHaveURL(url);
    };
    await visit(async () => {}, 'Sign in', /\/login$/);
    await visit(async () => { if (phone) await page.getByRole('button', { name: 'Open menu' }).click(); }, 'Register your agency', /\/signup$/);
    await page.goto('/');
    await page.getByRole('contentinfo').getByRole('link', { name: 'Register your agency' }).click();
    await expect(page).toHaveURL(/\/signup$/);
    await page.goto('/');
    await page.getByRole('contentinfo').getByRole('link', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto('/');
    await page.locator('#contact').getByRole('link', { name: 'Register your agency' }).click();
    await expect(page).toHaveURL(/\/signup$/);
  });

  test('phone: the promise and the signup action come before the product preview; the menu is a right-edge drawer with focus return', async ({ page }, info) => {
    test.skip(info.project.name !== 'phone', 'phone-only layout');
    await page.goto('/');
    const heading = await page.getByRole('heading', { level: 1 }).boundingBox();
    const signup = await page.getByRole('main').getByRole('link', { name: 'Register your agency' }).first().boundingBox();
    const demo = await page.getByTestId('journey-demo').boundingBox();
    expect(heading.y).toBeLessThan(signup.y);
    expect(signup.y).toBeLessThan(demo.y);
    expect(signup.y + signup.height).toBeLessThan(844);
    const open = page.getByRole('button', { name: 'Open menu' });
    await open.click();
    const menu = page.getByRole('dialog', { name: 'Menu' });
    await expect(menu).toHaveAttribute('data-drawer-edge', 'right');
    await expect(menu.getByRole('link', { name: 'Register your agency' })).toBeVisible();
    await expect(menu.getByRole('link', { name: 'Sign in' })).toBeVisible();
    await menu.getByRole('link', { name: 'Features' }).click();
    await expect(menu).toBeHidden();
    await expect(page.getByRole('heading', { name: 'What it covers' })).toBeFocused();
    await open.click();
    await expect(menu.getByRole('button', { name: 'Close' })).toBeFocused(); // focus has entered the drawer, so its key handling is live
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(open).toBeFocused();
  });

  test('only supported contact details are published, and the sample never touches tenant records', async ({ page }) => {
    const calls = [];
    page.on('request', (request) => { if (/\/api\/v1\//.test(request.url())) calls.push(request.url()); });
    await page.goto('/');
    await stage(page, 'Arrival').click();
    const contact = page.locator('#contact');
    await expect(contact).toContainText('support@mashroute.com');
    await expect(page.locator('body')).not.toContainText('1700-000000');
    await expect(page.locator('body')).not.toContainText('Dhaka, Bangladesh');
    expect(calls, 'public Home makes no API requests').toEqual([]);
  });

  test('both themes keep the page readable (no sideways scroll, headings in order)', async ({ page }) => {
    for (const theme of ['light', 'dark']) {
      await page.addInitScript((value) => localStorage.setItem('mashroute-theme', value), theme);
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(theme === 'dark');
      await expectNoHorizontalScroll(page);
      const levels = await page.locator('h1, h2, h3').evaluateAll((nodes) => nodes.map((node) => Number(node.tagName[1])));
      expect(levels[0]).toBe(1);
      expect(levels.every((level, i) => i === 0 || level - levels[i - 1] <= 1), `heading levels ${levels}`).toBe(true);
    }
  });
});
