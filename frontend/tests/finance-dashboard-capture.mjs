import { chromium, expect, request } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5173';
const apiURL = process.env.PLAYWRIGHT_API_URL || 'http://127.0.0.1:3001/api/v1';
const output = fileURLToPath(new URL('../../docs/qa/finance-dashboard-2026-11-11/', import.meta.url));
await mkdir(output, { recursive: true });
const client = await request.newContext();
const login = await client.post(`${apiURL}/auth/login`, { data: { email: 'admin@mashroute.example', password: 'MashRoutePreview!2026' } });
expect(login.ok()).toBe(true);
const auth = (await login.json()).data;
const browser = await chromium.launch();
try {
  for (const theme of ['light', 'dark']) {
    for (const [size, width, height] of [['desktop', 1440, 1050], ['tablet', 768, 1024], ['phone', 390, 844]]) {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: size === 'phone', colorScheme: theme, reducedMotion: 'reduce' });
      try {
        await context.addInitScript(({ auth, theme }) => {
          localStorage.setItem('mashroute-auth', JSON.stringify({ state: { user: auth.user, accessToken: auth.accessToken, isAuthenticated: true }, version: 0 }));
          localStorage.setItem('mashroute-theme', theme);
        }, { auth, theme });
        const page = await context.newPage();
        const loaded = page.waitForResponse(response => response.url().includes('/finance/ledger/report?') && response.ok());
        await page.goto(`${baseURL}/finance`);
        await loaded;
        await expect(page.getByRole('heading', { name: 'Finance', exact: true })).toBeVisible();
        const summary = page.getByRole('region', { name: 'Finance summary', exact: true });
        await expect(summary.locator('article')).toHaveCount(4);
        await expect(summary.getByTestId('summary-amount').first()).not.toHaveText('—');
        await expect(page.getByTestId('finance-reporting-period')).toBeVisible();
        // The portal scrolls its main region. Extend height only for this
        // artifact so the heading, period and all cards fit in one image.
        const captureHeight = await page.locator('main').evaluate(element => Math.ceil(element.scrollHeight + element.getBoundingClientRect().top + 32));
        await page.setViewportSize({ width, height: Math.max(height, captureHeight) });
        await page.locator('main').evaluate(element => { element.scrollTop = 0; });
        await summary.evaluate(element => Promise.all(element.getAnimations({ subtree: true }).map(animation => animation.finished.catch(() => {}))));
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        const filename = `finance-overview-${size}-${theme}.png`;
        await page.screenshot({ path: `${output}/${filename}`, fullPage: true, animations: 'disabled' });
        await page.setViewportSize({ width, height });
        console.log(`${filename}: ${width}px CSS width; ${Math.max(height, captureHeight)}px full-content capture height; four verified cards`);
      } finally { await context.close(); }
    }
  }
} finally { await browser.close(); await client.dispose(); }
