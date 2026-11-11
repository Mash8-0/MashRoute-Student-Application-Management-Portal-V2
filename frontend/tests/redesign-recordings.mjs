// Short screen recordings for the review (webm): the Home stage selector, and one saved application update.
//   node tests/redesign-recordings.mjs <outDir> [baseUrl]
// The application update uses a throwaway draft application for the synthetic Bangla-name student and removes it afterwards.
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const out = process.argv[2]; const base = process.argv[3] || 'http://127.0.0.1:5173';
const api = process.env.PLAYWRIGHT_API_URL || 'http://127.0.0.1:3001/api/v1';
mkdirSync(out, { recursive: true });
const login = await (await fetch(`${api}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@mashroute.example', password: 'MashRoutePreview!2026' }) })).json();
const auth = login.data; const headers = { Authorization: `Bearer ${auth.accessToken}`, 'content-type': 'application/json' };
const browser = await chromium.launch();

async function record(name, viewport, run) {
  const dir = `${out}/.tmp-${name}`; rmSync(dir, { recursive: true, force: true });
  const context = await browser.newContext({ viewport, recordVideo: { dir, size: viewport } });
  await context.addInitScript(({ auth }) => { localStorage.setItem('mashroute-theme', 'light'); if (auth) localStorage.setItem('mashroute-auth', JSON.stringify({ state: { user: auth.user, accessToken: auth.accessToken, isAuthenticated: true }, version: 0 })); }, { auth: name === 'home-stage-selector' ? null : auth });
  const page = await context.newPage();
  await run(page);
  await context.close();
  const file = readdirSync(dir).find((f) => f.endsWith('.webm'));
  renameSync(`${dir}/${file}`, `${out}/${name}.webm`); rmSync(dir, { recursive: true, force: true });
  console.log('recorded', `${out}/${name}.webm`);
}

await record('home-stage-selector', { width: 1280, height: 720 }, async (page) => {
  await page.goto(base + '/'); await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Explore the workflow' }).click(); await page.waitForTimeout(900);
  const stage = (name) => page.getByRole('radio', { name, exact: true });
  await stage('Application').focus(); await page.waitForTimeout(500);
  for (const _ of ['Offer', 'EMGS', 'Arrival']) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(900); }
  await stage('Offer').click(); await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Next stage' }).click(); await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Previous stage' }).click(); await page.waitForTimeout(900);
});

// one saved application update: submit a draft; the marker moves only after the server has saved it
const students = (await (await fetch(`${api}/students?limit=100`, { headers })).json()).data;
const student = students.find((row) => row.fullName.includes('(Synthetic review)'));
const created = (await (await fetch(`${api}/applications`, { method: 'POST', headers, body: JSON.stringify({ studentId: student.id, universityId: 'preview-university', program: 'Recording — Diploma in Business', intake: 'May 2027' }) })).json()).data;
try {
  await record('application-saved-update', { width: 1280, height: 720 }, async (page) => {
    await page.goto(`${base}/applications/${created.id}`); await page.waitForTimeout(1500);
    const steps = page.getByRole('list', { name: 'Application process' });
    await steps.scrollIntoViewIfNeeded(); await page.waitForTimeout(900);
    await page.getByRole('button', { name: 'Submit application', exact: true }).click();
    await page.waitForFunction(() => /Application submitted/.test(document.querySelector('[aria-current=step]')?.textContent || ''), null, { timeout: 15000 });
    await page.waitForTimeout(1800);
  });
} finally {
  await fetch(`${api}/applications/${created.id}`, { method: 'DELETE', headers });
}
await browser.close();
