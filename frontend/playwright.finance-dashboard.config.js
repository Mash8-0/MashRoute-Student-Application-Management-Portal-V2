import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: 'finance-dashboard.spec.js',
  timeout: 60000,
  expect: { timeout: 10000 },
  workers: 1,
  retries: 0,
  outputDir: '../docs/qa/finance-dashboard-2026-11-11/browser-artifacts',
  reporter: [
    ['list'],
    ['json', { outputFile: '../docs/qa/finance-dashboard-2026-11-11/browser-results.json' }],
  ],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    reducedMotion: 'reduce',
  },
  projects: ['light', 'dark'].flatMap(theme => [
    { name: `desktop-${theme}`, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1050 }, colorScheme: theme } },
    { name: `tablet-${theme}`, use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 }, colorScheme: theme } },
    { name: `phone-${theme}`, use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium', viewport: { width: 390, height: 844 }, colorScheme: theme } },
  ]),
});
