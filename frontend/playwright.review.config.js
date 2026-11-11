import { defineConfig } from '@playwright/test';
import profile from './playwright.profile.config';
export default defineConfig({ ...profile, testMatch: 'review-regressions.spec.js', outputDir: 'test-results/review-regressions', timeout: 45000,
  reporter: [['list'], ['json', { outputFile: '../docs/qa/review-2026-11-11/frontend-regressions.json' }]],
});
