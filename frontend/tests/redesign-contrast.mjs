// Text contrast (WCAG 1.4.3: 4.5:1, or 3:1 for large text) on the real routes, both themes, desktop and phone.
// Each text node is measured against its composited background (opacity and translucent layers included).
//   node tests/redesign-contrast.mjs [outFile] [baseUrl]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const outFile = process.argv[2]; const base = process.argv[3] || 'http://127.0.0.1:5173';
const api = process.env.PLAYWRIGHT_API_URL || 'http://127.0.0.1:3001/api/v1';
const STUDENT = process.env.STUDENT_ID || 'preview-student', APPLICATION = process.env.APPLICATION_ID || 'preview-application-1';
const auth = (await (await fetch(`${api}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@mashroute.example', password: 'MashRoutePreview!2026' }) })).json()).data;
const pages = [['/', false], ['/login', false], ['/dashboard', true], [`/dashboard?open=${APPLICATION}`, true], ['/finance', true], ['/finance?tab=claims', true], ['/finance?tab=reports', true], [`/students/${STUDENT}`, true], ['/applications', true], ['/applications/new', true], [`/applications/${APPLICATION}`, true], [`/students/${STUDENT}?tab=profile`, true], [`/students/${STUDENT}?tab=documents`, true], [`/students/${STUDENT}?tab=education%20and%20english`, true], [`/students/${STUDENT}/edit?step=5`, true], ['/settings', true]];
const browser = await chromium.launch();
const report = [];
let total = 0;
for (const theme of ['light', 'dark']) for (const [w, h] of [[1440, 900], [390, 844]]) for (const [path, signedIn] of pages) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: theme, isMobile: w < 500, hasTouch: w < 500 });
  await ctx.addInitScript(({ auth, theme, signedIn }) => { localStorage.setItem('mashroute-theme', theme); if (signedIn) localStorage.setItem('mashroute-auth', JSON.stringify({ state: { user: auth.user, accessToken: auth.accessToken, isAuthenticated: true }, version: 0 })); }, { auth, theme, signedIn });
  const page = await ctx.newPage();
  await page.goto(base + path, { waitUntil: 'networkidle' }); await page.waitForTimeout(900);
const found = await page.evaluate(() => {
    const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
    const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
    const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const bgOf = (el) => { const chain = []; for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0) { chain.push(c); if (c.a >= 1) break; } } let base = { r: 255, g: 255, b: 255, a: 1 }; if (document.documentElement.classList.contains('dark')) base = parse(getComputedStyle(document.body).backgroundColor) ?? { r: 10, g: 14, b: 26, a: 1 }; for (const c of chain.reverse()) base = over(c, base); return base; };
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n.textContent.trim(); if (!t) continue;
      const el = n.parentElement; if (seen.has(el)) continue; seen.add(el);
      const cs = getComputedStyle(el); const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0 || cs.visibility === 'hidden' || cs.display === 'none' || el.closest('.sr-only,[aria-hidden="true"]:not(svg)') && false) continue;
      if (el.closest('[class*="sr-only"]') || el.closest('svg')) continue;
      if (el.closest('button:disabled, [aria-disabled="true"], fieldset:disabled')) continue; // inactive controls are exempt (WCAG 1.4.3)
      if (cs.webkitTextFillColor === 'rgba(0, 0, 0, 0)') continue;          // gradient wordmark
      const fg0 = parse(cs.color); if (!fg0) continue;
      let op = 1; for (let e = el; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
      const bg = bgOf(el); const fg = over({ ...fg0, a: fg0.a * op }, bg);
      const L1 = lum(fg), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      const px = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 600;
      const large = px >= 24 || (px >= 18.66 && bold);
      const need = large ? 3 : 4.5;
      if (ratio < need) out.push({ text: t.slice(0, 48), ratio: Math.round(ratio * 100) / 100, need, px, cls: String(el.className).slice(0, 70), fg: cs.color, bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})` });
    }
    return out;
  });
  total += 1;
  report.push({ path, theme, width: w, failures: found });
  console.log(`${theme.padEnd(5)} ${String(w).padEnd(5)} ${path.slice(0, 54).padEnd(55)} failing text nodes: ${found.length}`);
  for (const f of found.slice(0, 4)) console.log(`      ${f.ratio} < ${f.need}  ${JSON.stringify(f.text)}  ${f.cls}`);
  await ctx.close();
}
await browser.close();
const failing = report.reduce((n, r) => n + r.failures.length, 0);
console.log(`\n${total} page views measured, ${failing} text nodes below the minimum`);
if (outFile) writeFileSync(outFile, JSON.stringify({ criterion: 'WCAG 1.4.3 AA', measuredAt: new Date().toISOString(), pageViews: total, failingTextNodes: failing, report }, null, 2));
