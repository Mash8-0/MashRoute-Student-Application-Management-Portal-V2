// Shared helpers for the redesign specs. All accounts and records are synthetic and live in the disposable local database
// (docs/LOCAL_SETUP.md). Pending / rejected / suspended company users are created by the seed step in docs/PORTAL_REDESIGN.
import { expect } from '@playwright/test';
import { measureFit } from './fit-check.js';

export const apiURL = process.env.PLAYWRIGHT_API_URL || 'http://127.0.0.1:3001/api/v1';
export const PASSWORD = 'MashRoutePreview!2026';
export const accounts = {
  admin: 'admin@mashroute.example',
  super: 'superadmin@mashroute.example',
  staff: 'staff@mashroute.example',
  agent: 'agent@mashroute.example',
  pending: 'pending.owner@mashroute.example',
  rejected: 'rejected.owner@mashroute.example',
  suspended: 'suspended.owner@mashroute.example',
};

// Signs in through the API and seeds the persisted session (same shape the app stores), so non-login specs start signed in.
export async function signInAs(page, request, role = 'admin', { theme = 'light' } = {}) {
  const response = await request.post(`${apiURL}/auth/login`, { data: { email: accounts[role], password: PASSWORD } });
  expect(response.ok(), `API sign-in for ${role}`).toBeTruthy();
  const auth = (await response.json()).data;
  await page.addInitScript(({ auth, theme }) => {
    localStorage.setItem('mashroute-auth', JSON.stringify({ state: { user: auth.user, accessToken: auth.accessToken, isAuthenticated: true }, version: 0 }));
    localStorage.setItem('mashroute-theme', theme);
  }, { auth, theme });
  return auth;
}

export async function useTheme(page, theme) {
  await page.addInitScript((value) => localStorage.setItem('mashroute-theme', value), theme);
}

// Presses Tab until the target has focus, so a spec proves the control is reachable by keyboard and in what order.
export async function tabTo(page, locator, max = 14) {
  for (let i = 0; i < max; i++) {
    if (await locator.evaluate((element) => element === document.activeElement).catch(() => false)) return i;
    await page.keyboard.press('Tab');
  }
  throw new Error('Control was not reachable with the Tab key');
}

export async function expectNoHorizontalScroll(page) {
  const overflow = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth }));
  expect(overflow.doc, 'page scrolls sideways').toBeLessThanOrEqual(0);
  expect(overflow.body, 'body scrolls sideways').toBeLessThanOrEqual(0);
}

// The page shell scrolls on its own and hides a few pixels of overflow from the document, so this also checks sideways scrolling inside the
// shell and controls that run past the right edge without a scroller of their own (see fit-check.js).
export async function expectNothingClipped(page, where = '') {
  const fit = await page.evaluate(measureFit);
  const at = where ? `${where}: ` : '';
  expect(fit.document, `${at}page scrolls sideways`).toBeLessThanOrEqual(0);
  expect(fit.shell, `${at}the page shell scrolls sideways`).toBeLessThanOrEqual(0);
  expect(fit.clipped, `${at}controls run past the right edge: ${fit.examples.join('; ')}`).toBe(0);
}
