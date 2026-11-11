// Captures the six experiences (plus the application form) at the representative sizes, verifying route, page heading,
// signed-in role and fixture BEFORE each capture, and writes a manifest next to the images.
//   node tests/redesign-capture.mjs <outDir> [baseUrl]            e.g. docs/qa/portal-redesign-2026-11-11/after http://127.0.0.1:5173
// Env: STUDENT_ID, APPLICATION_ID (fixture records), THEME (light|dark), ROLE (admin|staff|agent)
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');

const out = process.argv[2]; const base = process.argv[3] || 'http://127.0.0.1:5173';
const api = process.env.PLAYWRIGHT_API_URL || 'http://127.0.0.1:3001/api/v1';
const STUDENT = process.env.STUDENT_ID || 'preview-student', APPLICATION = process.env.APPLICATION_ID || 'preview-application-1', THEME = process.env.THEME || 'light';
mkdirSync(out, { recursive: true });

const pages = [
  { name: '01-home', path: '/', auth: false },
  { name: '02-login', path: '/login', auth: false },
  { name: '03-dashboard', path: '/dashboard', auth: true },
  { name: '04-finance', path: '/finance', auth: true },
  { name: '05-student-profile', path: `/students/${STUDENT}`, auth: true },
  { name: '06a-applications-list', path: '/applications', auth: true },
  { name: '06b-application-form', path: '/applications/new', auth: true },
  { name: '06c-application-detail', path: `/applications/${APPLICATION}`, auth: true },
];
const sizes = [{ key: 'desktop', width: 1440, height: 900 }, { key: 'phone', width: 390, height: 844 }];

const login = await fetch(`${api}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: `${process.env.ROLE || 'admin'}@mashroute.example`, password: 'MashRoutePreview!2026' }) });
const auth = (await login.json()).data;
const browser = await chromium.launch();
const manifest = [];
for (const size of sizes) for (const page of pages) {
  const phone = size.width < 500;
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: phone, hasTouch: phone, colorScheme: THEME });
  await ctx.addInitScript(({ auth, theme, signedIn }) => {
    localStorage.setItem('mashroute-theme', theme);
    if (signedIn) localStorage.setItem('mashroute-auth', JSON.stringify({ state: { user: auth.user, accessToken: auth.accessToken, isAuthenticated: true }, version: 0 }));
  }, { auth, theme: THEME, signedIn: page.auth });
  const tab = await ctx.newPage();
  const errors = []; tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}${page.path}`, { waitUntil: 'networkidle' });
  await tab.waitForTimeout(900);
  const h1 = (await tab.locator('h1').first().textContent().catch(() => null))?.trim() ?? null;
  const role = page.auth ? ((await tab.getByTestId('active-role').textContent().catch(() => null))?.trim() ?? null) : 'guest';
  const record = { name: page.name, size: size.key, route: new URL(tab.url()).pathname, expected: page.path, h1, role, theme: THEME, pageErrors: errors.length };
  const verified = record.route === page.path.split('?')[0] && !!h1 && (page.auth ? !!role : true);
  manifest.push({ ...record, verified });
  console.log(`${verified ? 'ok  ' : 'CHECK'} ${page.name}-${size.key}  route=${record.route}  h1=${JSON.stringify(h1)}  role=${role}${errors.length ? '  pageErrors=' + errors.length : ''}`);
  await tab.screenshot({ path: `${out}/${page.name}-${size.key}-${THEME}.png` });
  await ctx.close();
}
await browser.close();
writeFileSync(`${out}/manifest.json`, JSON.stringify({ base, student: STUDENT, application: APPLICATION, theme: THEME, capturedAt: new Date().toISOString(), pages: manifest }, null, 2));
