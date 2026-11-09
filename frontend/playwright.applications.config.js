import { defineConfig } from '@playwright/test';
import profileConfig from './playwright.profile.config';
export default defineConfig({
  ...profileConfig,
  testMatch: 'applications.spec.js',
  reporter: [['list'], ['json', { outputFile: 'test-results/application-results.json' }]],
});
