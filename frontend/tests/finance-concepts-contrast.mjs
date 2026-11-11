// WCAG AA contrast sweep for the Finance concept previews: every visible text element, both concepts, both themes,
// desktop and phone, with the partial-commission panel open. Dev server must be running (npm run dev).
//   node tests/finance-concepts-contrast.mjs          (prints offending text styles, or that there are none; exit 1 if any)
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const BASE = `${process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5173'}/design-preview/finance-concepts.html`;
const browser = await chromium.launch();
const rows = new Map();
for (const concept of ['a', 'b']) for (const theme of ['light', 'dark']) for (const [w, h] of [[1440, 1000], [390, 900]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: theme, isMobile: w < 500, hasTouch: w < 500 });
  const page = await ctx.newPage();
  await page.goto(`${BASE}?frame=${concept}&theme=${theme}#/finance?x=c-06&g=u-siust,u-npumt,u-bhuc,u-pcadm&all=1`);
  await page.waitForFunction(() => document.querySelector('[data-testid="hero-profit"] [aria-label]'));
  if (concept === 'b' && w < 500) await page.getByRole('button', { name: /Period & detail/ }).click();
  await page.waitForTimeout(500);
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
  for (const f of found) { const key = `${theme}|${f.cls}|${f.fg}|${f.bg}`; if (!rows.has(key)) rows.set(key, { ...f, theme, where: [] }); rows.get(key).where.push(`${concept}${w < 500 ? '-phone' : ''}`); }
  await ctx.close();
}
await browser.close();
const list = [...rows.values()].sort((x, y) => x.ratio - y.ratio);
console.log(list.length ? `${list.length} distinct low-contrast text styles:` : 'NO text below its WCAG AA threshold in any checked state');
for (const f of list) console.log(`  ${f.theme.padEnd(5)} ${String(f.ratio).padEnd(5)} (needs ${f.need}) ${f.px}px  “${f.text}”  fg ${f.fg} on ${f.bg}  [${[...new Set(f.where)].join(',')}]  .${f.cls}`);
process.exit(list.length ? 1 : 0);
