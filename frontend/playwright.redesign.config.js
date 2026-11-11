import { defineConfig, devices } from '@playwright/test';

// Browser checks for the portal redesign (tests/redesign-*.spec.js). Needs the API and `npm run dev` running against the
// disposable local database. Override with PLAYWRIGHT_BASE_URL / PLAYWRIGHT_API_URL.
export default defineConfig({
  testDir: './tests',
  testMatch: 'redesign-*.spec.js',
  timeout: 60000,
  expect: { timeout: 10000 },
  workers: 1,
  retries: 0,
  outputDir: '../docs/qa/portal-redesign-2026-11-11/browser-artifacts',
  reporter: [['list'], ['json', { outputFile: '../docs/qa/portal-redesign-2026-11-11/browser-results.json' }]],
  use: { baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5173', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium', viewport: { width: 390, height: 844 } } },
  ],
});
