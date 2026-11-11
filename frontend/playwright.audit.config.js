import { defineConfig } from '@playwright/test';
import profileConfig from './playwright.profile.config';

export default defineConfig({
  ...profileConfig,
  testMatch: [
    'applications.spec.js', 'student-profile.spec.js', 'experience.spec.js',
    'finance.spec.js', 'portal-design.spec.js', 'review-regressions.spec.js',
    'signup.spec.js',
  ],
  outputDir: '../docs/qa/review-2026-11-11/browser-artifacts',
  reporter: [['list'], ['json', { outputFile: '../docs/qa/review-2026-11-11/final-browser-results.json' }]],
});
