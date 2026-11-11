// Measures interactive controls on a phone: anything smaller than 24 x 24 CSS px fails WCAG 2.5.8 (target size minimum);
// controls under 44 px are listed for review. Inline links inside a sentence are exempt, as the criterion allows.
//   node tests/redesign-touch-targets.mjs [outFile] [baseUrl]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const outFile = process.argv[2]; const base = process.argv[3] || 'http://127.0.0.1:5173';
const api = process.env.PLAYWRIGHT_API_URL || 'http://127.0.0.1:3001/api/v1';
const STUDENT = process.env.STUDENT_ID || 'preview-student', APPLICATION = process.env.APPLICATION_ID || 'preview-application-1';
const auth = (await (await fetch(`${api}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@mashroute.example', password: 'MashRoutePreview!2026' }) })).json()).data;
const pages = [['/', false], ['/login', false], ['/dashboard', true], ['/finance', true], ['/finance?tab=claims', true], [`/students/${STUDENT}`, true], ['/applications', true], ['/applications/new', true], [`/applications/${APPLICATION}`, true], [`/students/${STUDENT}?tab=profile`, true], [`/students/${STUDENT}?tab=documents`, true], [`/students/${STUDENT}?tab=education%20and%20english`, true], [`/students/${STUDENT}/edit?step=5`, true], ['/settings', true]];
const browser = await chromium.launch();
const report = [];
for (const [path, signedIn] of pages) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(({ auth, signedIn }) => { localStorage.setItem('mashroute-theme', 'light'); if (signedIn) localStorage.setItem('mashroute-auth', JSON.stringify({ state: { user: auth.user, accessToken: auth.accessToken, isAuthenticated: true }, version: 0 })); }, { auth, signedIn });
  const page = await ctx.newPage();
  await page.goto(base + path, { waitUntil: 'networkidle' }); await page.waitForTimeout(900);
  const found = await page.evaluate(() => {
    const inSentence = (el) => { if (el.tagName !== 'A') return false; const p = el.parentElement; const own = [...p.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim().length > 12); return own.length > 0 && getComputedStyle(el).display === 'inline'; };
    const rows = [];
    for (const el of document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, [role=radio], [role=tab], summary')) {
      const r = el.getBoundingClientRect(); const style = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || style.visibility === 'hidden' || el.closest('[hidden], [aria-hidden=true]') || el.matches('.sr-only') || el.closest('.sr-only')) continue;
      if (el.tagName === 'INPUT' && ['checkbox', 'radio', 'file'].includes(el.type)) { const lab = el.closest('label'); if (lab) { const lr = lab.getBoundingClientRect(); if (lr.width >= 24 && lr.height >= 24) continue; } }
      if (inSentence(el)) continue;
      const name = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.id || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
      rows.push({ tag: el.tagName.toLowerCase(), name, w: Math.round(r.width), h: Math.round(r.height), hint: (el.getAttribute('href') || el.className || '').toString().slice(0, 60) });
    }
    return rows;
  });
  const under24 = found.filter((x) => Math.min(x.w, x.h) < 24), under44 = found.filter((x) => Math.min(x.w, x.h) < 44 && Math.min(x.w, x.h) >= 24);
  report.push({ path, controls: found.length, under24, under44: under44.length, smallest: found.reduce((m, x) => Math.min(m, Math.min(x.w, x.h)), 999) });
  console.log(`${path.padEnd(60)} controls=${String(found.length).padEnd(4)} under24=${under24.length} under44=${under44.length}`);
  if (process.env.DETAIL) for (const x of under24) console.log(`     ${x.tag} ${JSON.stringify(x.name)} ${x.w}x${x.h} ${x.hint}`);
  await ctx.close();
}
await browser.close();
if (outFile) writeFileSync(outFile, JSON.stringify({ viewport: '390x844 touch', criterion: 'WCAG 2.5.8 target size (minimum 24x24 CSS px)', measuredAt: new Date().toISOString(), pages: report }, null, 2));
