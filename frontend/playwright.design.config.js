import { defineConfig } from '@playwright/test';
import profileConfig from './playwright.profile.config';

export default defineConfig({
  ...profileConfig,
  testMatch: 'portal-design.spec.js',
  reporter: [['list'], ['json', { outputFile: '../docs/qa/review-2026-11-11/design-results.json' }]],
});
