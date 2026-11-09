import { defineConfig } from '@playwright/test';
import profileConfig from './playwright.profile.config';
export default defineConfig({...profileConfig,testMatch:'finance.spec.js',reporter:[['list'],['json',{outputFile:'test-results/finance-results.json'}]]});
