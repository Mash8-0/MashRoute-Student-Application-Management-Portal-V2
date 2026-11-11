// Browser verification of the two Finance concept previews (src/design-preview). Synthetic data only; nothing is posted.
//
//   1. start the dev server:            npm run dev            (http://127.0.0.1:5173)
//   2. run every check:                 node tests/finance-concepts-verify.mjs
//      run a subset (regex on name):    node tests/finance-concepts-verify.mjs "newest selection"
//   Optional: PLAYWRIGHT_BASE_URL=http://127.0.0.1:5173   FAILURE_SHOTS=/some/dir  (screenshots of failing checks)
//
// Journeys covered per concept: first view, period + currency switching, newest-selection-wins with a slow request,
// cached refresh, loading / error+retry / empty states, partial-commission history, the phone and desktop round trip to
// an application and back (period, currency, rows, scroll, focus), keyboard + drawer focus return, motion and reduced
// motion, overflow at seven widths in both themes, storage isolation, and the review page.
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');

const BASE = `${process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5173'}/design-preview/finance-concepts.html`;
const SHOTS = process.env.FAILURE_SHOTS || tmpdir();
const url = (concept, { theme = 'light', state = 'normal', motion = 'system', hash = '/finance' } = {}) => `${BASE}?frame=${concept}&theme=${theme}&state=${state}&motion=${motion}#${hash}`;
const only = process.argv[2] ? new RegExp(process.argv[2], 'i') : null;
const browser = await chromium.launch();
const results = [];

class Fail extends Error {}
const ok = (condition, message) => { if (!condition) throw new Fail(message); };
const eq = (actual, expected, message) => ok(actual === expected, `${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);

async function test(name, options, fn) {
  if (only && !only.test(name)) return;
  const started = Date.now();
  const phone = options.width < 500;
  const ctx = await browser.newContext({ viewport: { width: options.width, height: options.height ?? (phone ? 844 : 900) }, colorScheme: options.theme ?? 'light', reducedMotion: options.reduced ? 'reduce' : 'no-preference', isMobile: phone, hasTouch: phone, ...(options.context || {}) });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const problems = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error' && !/fonts\.g|Failed to load resource/.test(message.text())) problems.push(`console.error: ${message.text().slice(0, 200)}`); });
  try {
    await fn(page, { phone, ctx });
    if (problems.length) throw new Fail(`browser reported: ${problems.join(' | ')}`);
    results.push({ name, pass: true, ms: Date.now() - started });
    console.log(`PASS  ${name}  (${Date.now() - started} ms)`);
  } catch (error) {
    results.push({ name, pass: false, error: error.message });
    console.log(`FAIL  ${name}\n      ${String(error.message).split('\n')[0].slice(0, 400)}`);
    try { await page.screenshot({ path: `${SHOTS}/FAIL-${name.replace(/\W+/g, '_').slice(0, 60)}.png` }); } catch { /* ignore */ }
  } finally { await ctx.close(); }
}

/* ───────── helpers ───────── */
const profit = (page) => page.evaluate(() => document.querySelector('[data-testid="hero-profit"] [aria-label]')?.getAttribute('aria-label') ?? null);
const waitProfit = (page, expected, timeout = 8000) => page.waitForFunction((value) => document.querySelector('[data-testid="hero-profit"] [aria-label]')?.getAttribute('aria-label') === value, expected, { timeout }).catch(async () => { throw new Fail(`profit never became ${expected}; it is ${await profit(page)}`); });
const text = (page, selector) => page.evaluate((s) => document.querySelector(s)?.textContent?.replace(/\s+/g, ' ').trim() ?? null, selector);
async function openPeriod(page, concept) { // B on a phone keeps the period control inside a collapsed summary
  const group = page.getByRole('radiogroup', { name: 'Reporting period' });
  if (!(await group.isVisible())) await page.getByRole('button', { name: /Period & detail/ }).click();
  await group.waitFor();
  return group;
}
async function showGroup(page, id) { const header = page.locator(`[data-university-id="${id}"] header button[aria-expanded]`).first(); if (await header.count() && (await header.getAttribute('aria-expanded')) === 'false') await header.click(); }

for (const concept of ['a', 'b']) {
  const C = concept.toUpperCase();

  await test(`${C}: first view answers "how much did we earn this month" and "what can I claim today"`, { width: 1440 }, async (page) => {
    await page.goto(url(concept));
    await waitProfit(page, 'MYR 16,781.10');
    eq(await text(page, '[data-testid="ready-total"]'), 'MYR 18,016.25', 'ready total');
    ok((await text(page, '[data-testid="ready-count"]')).startsWith('9 commissions'), 'ready count 9');
    ok((await text(page, '[data-testid="hero-period"]')).includes('Nov 2026'), 'period is stated beside the figure');
    ok((await text(page, '[data-testid="hero"]')).includes('+19.8%'), 'comparison shown for this month');
    eq(await page.locator('h1').count(), 1, 'one page heading');
    eq(await page.getByRole('button', { name: /^Create claim$/ }).count() >= 1, true, 'primary action present');
  });

  await test(`${C}: period switch updates figures, keeps the queue, and states when there is no comparison`, { width: 1440 }, async (page) => {
    await page.goto(url(concept)); await waitProfit(page, 'MYR 16,781.10');
    const queue = await text(page, '[data-testid="ready-total"]');
    await page.getByRole('radio', { name: 'Last month' }).click();
    await waitProfit(page, 'MYR 42,140.74');
    ok(page.url().includes('period=last-month'), 'period is in the URL');
    ok((await text(page, '[data-testid="hero-period"]')).includes('Oct 2026'), 'label follows period');
    eq(await text(page, '[data-testid="ready-total"]'), queue, 'queue is current work, unaffected by the period');
    await page.getByRole('radio', { name: 'YTD' }).click(); await waitProfit(page, 'MYR 292,122.10');
    ok((await text(page, '[data-testid="hero"]')).includes('No comparable previous period'), 'no invented percentage without a baseline');
    await page.getByRole('radio', { name: 'This month' }).click(); await waitProfit(page, 'MYR 16,781.10');
    ok(!page.url().includes('period='), 'default period leaves the URL clean');
  });

  await test(`${C}: currency switch shows large balances, a negative profit and a genuine zero`, { width: 1440 }, async (page) => {
    await page.goto(url(concept)); await waitProfit(page, 'MYR 16,781.10');
    await page.locator('select[aria-label="Currency"]').selectOption('BDT');
    await waitProfit(page, 'BDT 1,689,101.00');
    eq(await text(page, '[data-testid="ready-total"]'), 'BDT 1,444,150.50', 'BDT queue');
    ok((await page.getByRole('button', { name: /Recognized expenses/ }).textContent()).includes('BDT 0.00'), 'zero expenses shown as a real 0.00');
    ok(!(await page.locator('[data-testid="queue-empty"]').count()), 'a zero figure is not an empty state');
    await page.getByRole('radio', { name: 'YTD' }).click();
    await waitProfit(page, 'BDT −167,964.11');
  });

  await test(`${C}: newest selection wins while a previous request is slow (no stale or foreign figures)`, { width: 1440 }, async (page) => {
    await page.goto(url(concept, { state: 'slow' }));
    await waitProfit(page, 'MYR 16,781.10', 9000);
    await page.evaluate(() => { window.__seen = []; new MutationObserver(() => { const v = document.querySelector('[data-testid="hero-profit"] [aria-label]')?.getAttribute('aria-label'); if (v) window.__seen.push(v); }).observe(document.body, { subtree: true, childList: true, attributes: true }); });
    await page.getByRole('radio', { name: 'Last month' }).click();           // slow request #1
    await page.waitForTimeout(350);
    eq(await profit(page), null, 'no figures are shown under the new label while it loads');
    await page.getByRole('radio', { name: 'YTD' }).click();                  // newest selection
    await page.waitForTimeout(300);
    await waitProfit(page, 'MYR 292,122.10', 9000);
    await page.waitForTimeout(3200);                                          // let the abandoned request's time pass
    eq(await profit(page), 'MYR 292,122.10', 'the newest selection is still the one on screen');
    const seen = await page.evaluate(() => [...new Set(window.__seen)]);
    ok(!seen.includes('MYR 42,140.74'), `the abandoned selection never appeared (saw ${seen.join(', ')})`);
    await page.locator('select[aria-label="Currency"]').selectOption('BDT');   // currency change, then switch period immediately
    await page.getByRole('radio', { name: 'Last month' }).click();
    await page.waitForFunction(() => /^BDT /.test(document.querySelector('[data-testid="hero-profit"] [aria-label]')?.getAttribute('aria-label') ?? ''), null, { timeout: 9000 });
    ok(page.url().includes('currency=BDT') && page.url().includes('period=last-month'), 'final URL holds the newest currency and period');
  });

  await test(`${C}: cached figures stay while the same selection refreshes (quiet indicator, no flash)`, { width: 1440 }, async (page) => {
    await page.goto(url(concept, { state: 'slow' })); await waitProfit(page, 'MYR 16,781.10', 9000);
    await page.getByRole('radio', { name: 'Last month' }).click(); await waitProfit(page, 'MYR 42,140.74', 9000);
    await page.getByRole('radio', { name: 'This month' }).click();
    await page.waitForTimeout(150);
    eq(await profit(page), 'MYR 16,781.10', 'cached figure is on screen at once');
    ok((await text(page, '[data-testid="status-line"]')).includes('Updating'), 'a quiet updating indicator is shown');
    await page.waitForFunction(() => /Updated/.test(document.querySelector('[data-testid="status-line"]')?.textContent ?? ''), null, { timeout: 9000 });
  });

  await test(`${C}: loading shows the placeholder frame and the rocket only after a noticeable wait`, { width: 1440 }, async (page) => {
    await page.goto(url(concept, { state: 'slow' }));
    await page.waitForTimeout(500);
    eq(await profit(page), null, 'no figure while loading');
    ok(await page.locator('[data-testid="hero"] .ui-skeleton').count() > 0, 'placeholders keep the layout');
    ok(await page.evaluate(() => { const el = document.querySelector('.rocket-status'); return !!el && getComputedStyle(el).opacity === '1'; }), 'rocket visible after the delay');
    await waitProfit(page, 'MYR 16,781.10', 9000);
    ok(!(await page.locator('.rocket-status').count()), 'rocket gone once data arrives');
  });

  await test(`${C}: error shows a retry, then recovers`, { width: 1440 }, async (page) => {
    await page.goto(url(concept, { state: 'error' }));
    await page.locator('[data-testid="error-banner"]').waitFor();
    ok(await page.locator('[data-testid="queue-error"]').isVisible(), 'queue shows its own error');
    eq(await profit(page), null, 'no figures are invented on failure');
    await page.locator('[data-testid="error-banner"]').getByRole('button', { name: 'Retry' }).click();
    await waitProfit(page, 'MYR 16,781.10');
    ok(!(await page.locator('[data-testid="error-banner"]').count()), 'banner clears after a successful retry');
    ok(await page.locator('[data-testid="ready-claim-row"]').count() > 0, 'queue loads after retry');
  });

  await test(`${C}: empty period is a valid zero, distinct from loading and from errors`, { width: 1440 }, async (page) => {
    await page.goto(url(concept, { state: 'empty' }));
    await waitProfit(page, 'MYR 0.00');
    await page.locator('[data-testid="queue-empty"]').waitFor();
    ok((await text(page, '[data-testid="queue-empty"]')).includes('No commissions are ready to claim in MYR'), 'explicit empty queue');
    ok(await page.locator('[data-testid="cash-empty"]').isVisible(), 'explicit empty chart');
    ok((await text(page, '[data-testid="hero"]')).includes('No comparable previous period'), 'no percentage on a zero baseline');
    eq(await page.locator('[data-testid="error-banner"]').count(), 0, 'not an error');
  });

  for (const [label, width] of [['phone', 390], ['desktop', 1440]]) {
    await test(`${C} ${label}: partial commission opens with advance, claim and partial receipt in date order`, { width }, async (page, { phone }) => {
      await page.goto(url(concept)); await waitProfit(page, 'MYR 16,781.10');
      if (concept === 'b') await showGroup(page, 'u-bhuc');
      const row = page.locator('[data-component-id="c-06"]');
      await row.scrollIntoViewIfNeeded();
      ok((await row.textContent()).includes('Partial'), 'row is flagged Partial in words');
      await row.getByRole('button', { name: /^Details/ }).click();
      const panel = row.locator('[data-testid="commission-panel"]'); await panel.waitFor();
      const events = await panel.locator('[data-testid="commission-history"] > li').evaluateAll((items) => items.map((li) => ({ kind: li.dataset.kind, date: li.querySelector('time')?.getAttribute('datetime') })));
      eq(events.map((e) => e.kind).join(','), 'ADVANCE_RECEIPT,RECOGNIZE,ADVANCE_APPLIED,CLAIM_DRAFT,CLAIM_STATUS,RECOGNIZE,CLAIM_ELIGIBILITY,ALLOCATE_RECEIPT', 'history order');
      ok(events.every((e, i) => i === 0 || events[i - 1].date <= e.date), 'dates ascend');
      const body = (await panel.textContent()).replace(/\s+/g, ' ');
      for (const needle of ['Receipt allocated', 'Partial', 'Advance received', 'Claim submitted', 'Included in the earning above; no additional revenue or cash.', 'Earned MYR 3,850.00 = advance applied MYR 1,000.00 + claimed MYR 1,500.00 + ready MYR 1,350.00', 'Still owed on claims', 'MYR 600.00', 'Still to earn', 'MYR 1,150.00'])
        ok(body.includes(needle), `panel shows “${needle}”`);
      eq(await row.getByRole('button', { name: /^Details/ }).getAttribute('aria-expanded'), 'true', 'aria-expanded reflects state');
      if (phone) ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow with the panel open');
    });
  }

  for (const [label, width] of [['phone', 390], ['desktop', 1440]]) {
    await test(`${C} ${label}: open the application and come back to the same queue (period, currency, rows, scroll, focus)`, { width }, async (page) => {
      await page.goto(url(concept, { hash: '/finance?period=last-month&x=c-06,c-02' }));
      await waitProfit(page, 'MYR 42,140.74');
      if (concept === 'b') await showGroup(page, 'u-bhuc');
      const row = page.locator('[data-component-id="c-06"]'); await row.scrollIntoViewIfNeeded();
      // Playwright may scroll the target into view before clicking, so record the scroll position at the instant of the click.
      await page.evaluate(() => { document.addEventListener('click', () => { window.__atClick = document.querySelector('main').scrollTop; }, true); });
      await row.getByRole('button', { name: 'Open application' }).click();
      const before = await page.evaluate(() => window.__atClick);
      ok(before > 200, `the page was scrolled down (${before})`);
      await page.locator('[data-testid="application-peek"]').waitFor();
      ok(page.url().includes('#/applications/a-06'), 'on the application route');
      eq(await text(page, 'h1'), 'Rafiqul Islam Sarker', 'application heading');
      ok((await text(page, '[data-testid="back-to-finance"]')).includes('Back to Finance'), 'return link names where it goes');
      await page.locator('[data-testid="back-to-finance"]').click();
      await page.locator('[data-testid="ready-queue"]').waitFor();
      ok(page.url().includes('period=last-month') && page.url().includes('x=c-06'), `URL state restored: ${page.url().split('#')[1]}`);
      await waitProfit(page, 'MYR 42,140.74');
      const after = await page.evaluate(() => document.querySelector('main').scrollTop);
      ok(Math.abs(after - before) <= 4, `scroll restored (${before} → ${after})`);
      eq(await page.evaluate(() => document.activeElement?.getAttribute('data-focus-key')), 'panel:c-06', 'focus returns to the control that opened the application');
      ok(await row.locator('[data-testid="commission-panel"]').isVisible(), 'the opened row is still open');
      ok(await page.locator('[data-component-id="c-02"] [data-testid="commission-panel"]').count() === 1 || concept === 'b', 'other open rows stay open');
      // the browser's own Back button follows the same path
      await row.getByRole('button', { name: 'Open application' }).click();
      const second = await page.evaluate(() => window.__atClick);
      await page.locator('[data-testid="application-peek"]').waitFor();
      await page.goBack();
      await page.locator('[data-testid="ready-queue"]').waitFor();
      await page.waitForTimeout(150);
      const again = await page.evaluate(() => document.querySelector('main').scrollTop);
      ok(Math.abs(again - second) <= 4, `scroll restored by the browser Back button (${second} → ${again})`);
      eq(await page.evaluate(() => document.activeElement?.getAttribute('data-focus-key')), 'panel:c-06', 'focus restored after browser Back');
    });
  }
}

await test('B phone: summary is collapsed to one readable line and expands to change the period', { width: 390 }, async (page) => {
  await page.goto(url('b')); await waitProfit(page, 'MYR 16,781.10');
  eq(await page.getByRole('radiogroup', { name: 'Reporting period' }).isVisible(), false, 'period control hidden while collapsed');
  const toggle = page.getByRole('button', { name: /Period & detail/ });
  eq(await toggle.getAttribute('aria-expanded'), 'false', 'collapsed');
  await toggle.click();
  await page.getByRole('radio', { name: 'Last month' }).click();
  await waitProfit(page, 'MYR 42,140.74');
  ok((await text(page, '[data-testid="hero-period"]')).includes('Oct 2026'), 'collapsed header states the period');
});

await test('A: keyboard — period radiogroup, claim drawer focus return, chart arrows', { width: 1440 }, async (page) => {
  await page.goto(url('a')); await waitProfit(page, 'MYR 16,781.10');
  const radios = page.getByRole('radio');
  eq(await page.locator('[role=radio][tabindex="0"]').count(), 1, 'one tab stop in the radiogroup');
  await page.getByRole('radio', { name: 'This month' }).focus();
  await page.keyboard.press('ArrowRight'); await waitProfit(page, 'MYR 42,140.74');
  eq(await page.getByRole('radio', { name: 'Last month' }).getAttribute('aria-checked'), 'true', 'ArrowRight selects the next period');
  await page.keyboard.press('End'); await waitProfit(page, 'MYR 292,122.10');
  ok(await radios.count() >= 4, 'options exposed as radios');
  await page.getByRole('radio', { name: 'This month' }).click(); await waitProfit(page, 'MYR 16,781.10');
  // drawer: open from the keyboard, Escape closes, focus returns to the opener
  const opener = page.getByRole('button', { name: /^Create claim$/ }).first();
  await opener.focus(); await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Create university claim' }); await dialog.waitFor();
  eq(await dialog.getAttribute('data-drawer-edge'), 'right', 'drawer enters from the right edge on desktop');
  ok(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]')), 'focus moves into the drawer');
  await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.activeElement !== document.body && document.activeElement?.tagName === 'BUTTON' && document.activeElement.textContent.trim() === 'Create claim', null, { timeout: 2000 }).catch(async () => { throw new Fail(`focus did not return to the Create claim button (active: ${await page.evaluate(() => document.activeElement?.tagName)})`); });
  // chart: arrows move the exact-value readout without a pointer
  const chart = page.getByRole('group', { name: /Cash in and cash out by day/ });
  await chart.scrollIntoViewIfNeeded(); await chart.focus();
  const last = await text(page, '[data-testid="cash-readout"]');
  await page.keyboard.press('ArrowLeft'); const prev = await text(page, '[data-testid="cash-readout"]');
  ok(prev !== last, `readout follows ArrowLeft (${last} → ${prev})`);
  await page.keyboard.press('Home'); ok((await text(page, '[data-testid="cash-readout"]')).includes('Cash in MYR'), 'Home reads the first day with exact values');
  ok((await text(page, '[data-testid="cash-panel"]')).includes('Exact daily values'), 'table twin present');
});

await test('B phone: claim drawer arrives as a bottom sheet and returns focus', { width: 390 }, async (page) => {
  await page.goto(url('b')); await waitProfit(page, 'MYR 16,781.10');
  const opener = page.locator('[data-university-id="u-siust"]').getByRole('button', { name: /Create claim for 3/ });
  await opener.focus(); await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Create university claim' }); await dialog.waitFor();
  eq(await dialog.getAttribute('data-drawer-edge'), 'bottom', 'bottom sheet on a phone');
  eq(await dialog.locator('input[type=checkbox]:checked').count(), 3, 'the group’s three commissions are preselected');
  ok((await dialog.textContent()).includes('MYR 6,810.75'), 'total of the selection');
  await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.activeElement !== document.body && document.activeElement?.tagName === 'BUTTON' && /^Create claim for 3/.test(document.activeElement.textContent.trim()), null, { timeout: 2000 }).catch(async () => { throw new Fail(`focus did not return to the group action (active: ${await page.evaluate(() => document.activeElement?.tagName)})`); });
});

for (const reduced of [false, true]) {
  await test(`motion: expand ${reduced ? 'is instant under reduced motion' : 'animates over ~200 ms'}; drawer ${reduced ? 'appears in place' : 'slides in from its edge'}`, { width: 1440, reduced }, async (page) => {
    await page.goto(url('a')); await waitProfit(page, 'MYR 16,781.10');
    const measure = await page.evaluate(async () => {
      const region = () => document.querySelector('[data-component-id="c-06"] [role=region]');
      document.querySelector('[data-component-id="c-06"] button[aria-expanded]').click();
      let frames = 0;
      while (!region() && frames++ < 60) await new Promise((r) => requestAnimationFrame(r));
      const early = region().getBoundingClientRect().height;               // first frame the panel exists
      await new Promise((r) => setTimeout(r, 600));
      return { early, final: region().getBoundingClientRect().height };
    });
    if (reduced) ok(measure.early >= measure.final * 0.97, `instant: ${measure.early} vs ${measure.final}`);
    else ok(measure.early < measure.final * 0.75 && measure.early >= 0, `animated: ${measure.early} < ${measure.final}`);
    const drawer = await page.evaluate(async () => {
      const left = () => document.querySelector('[role=dialog]')?.getBoundingClientRect().left ?? null;
      [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Create claim')?.click();
      let frames = 0;
      while (left() === null && frames++ < 60) await new Promise((r) => requestAnimationFrame(r));
      const first = left();                                                 // the first frame it exists
      await new Promise((r) => setTimeout(r, 64));                          // ~4 frames later
      const early = left();
      await new Promise((r) => setTimeout(r, 600));
      return { first, early, final: left() };
    });
    if (reduced) ok(Math.abs(drawer.early - drawer.final) < 4, `drawer in place at once (${drawer.early} → ${drawer.final})`);
    else ok(drawer.first > drawer.final + 200 && drawer.early > drawer.final + 8 && drawer.early < drawer.first, `drawer enters from the right edge and is in transit (${Math.round(drawer.first)} → ${Math.round(drawer.early)} → ${Math.round(drawer.final)})`);
  });
}

await test('responsive: no horizontal overflow at any width, with long balances, Bangla names and every panel open', { width: 1440 }, async (page) => {
  for (const concept of ['a', 'b']) for (const theme of ['light', 'dark']) for (const width of [360, 390, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 500 ? 800 : 900 });
    for (const [currency, ids] of [['MYR', 'c-01,c-02,c-03,c-04,c-05,c-06,c-07,c-08,c-09'], ['BDT', 'd-01,d-02,d-03']]) {
      await page.goto(url(concept, { theme, hash: `/finance?currency=${currency}&period=ytd&all=1&x=${ids}&g=u-siust,u-npumt,u-bhuc,u-pcadm` }));
      await page.waitForFunction(() => document.querySelector('[data-testid="hero-profit"] [aria-label]'), null, { timeout: 8000 });
      await page.waitForTimeout(250);
      const { doc, main, wide } = await page.evaluate(() => { const m = document.querySelector('main'); return { doc: document.documentElement.scrollWidth - innerWidth, main: m.scrollWidth - m.clientWidth, wide: [...m.querySelectorAll('*')].filter((el) => { const r = el.getBoundingClientRect(); return r.right > innerWidth + 1 && getComputedStyle(el).position !== 'fixed' && !el.closest('.fp-fade-x') && !el.closest('details') && el.offsetParent; }).slice(0, 3).map((el) => el.tagName + '.' + String(el.className).slice(0, 50)) }; });
      ok(doc <= 0 && main <= 1 && wide.length === 0, `${concept.toUpperCase()} ${theme} ${width}px ${currency}: doc ${doc}, main ${main}, wide ${wide.join(';')}`);
    }
  }
});

await test('storage: the preview never touches the portal session or theme keys', { width: 1440 }, async (page, { ctx }) => {
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('mashroute-auth')) { localStorage.setItem('mashroute-auth', '{"state":{"user":null},"version":0}'); localStorage.setItem('mashroute-theme', 'dark'); localStorage.setItem('__probe', JSON.stringify(Object.keys(localStorage).sort())); } } catch { /* ignore */ } });
  await page.goto(url('a', { theme: 'light' })); await waitProfit(page, 'MYR 16,781.10');
  await page.getByRole('button', { name: 'Toggle color theme' }).click();
  await page.goto(BASE); await page.locator('[data-testid="stage"]').waitFor();
  await page.getByRole('radio', { name: 'Light' }).click();
  const state = await page.evaluate(() => ({ auth: localStorage.getItem('mashroute-auth'), theme: localStorage.getItem('mashroute-theme'), keys: Object.keys(localStorage).sort(), probe: JSON.parse(localStorage.getItem('__probe')), session: Object.keys(sessionStorage) }));
  eq(state.auth, '{"state":{"user":null},"version":0}', 'auth session untouched');
  eq(state.theme, 'dark', 'portal theme preference untouched');
  eq(JSON.stringify(state.keys.filter((key) => key !== '__probe')), JSON.stringify(state.probe), `no new storage keys (${state.keys.join(',')})`);
  eq(state.session.length, 0, 'sessionStorage untouched');
});

await test('stage: both concepts, desktop + phone frames, theme / data state / motion reach the frames', { width: 1500, height: 1000 }, async (page) => {
  await page.goto(`${BASE}?concept=a&device=both&theme=light`);
  const desktop = page.frameLocator('iframe[title*="desktop"]'), phone = page.frameLocator('iframe[title*="phone"]');
  await desktop.locator('h1').waitFor(); await phone.locator('h1').waitFor();
  eq(await page.locator('iframe').count(), 2, 'two frames');
  ok((await page.locator('[data-testid="suits"]').textContent()).includes('Suits the tenant admin'), 'sentence for A');
  await page.getByRole('radio', { name: 'Dark' }).click();
  await page.waitForFunction(() => [...document.querySelectorAll('iframe')].every((f) => f.contentDocument.documentElement.classList.contains('dark')));
  await page.getByRole('radio', { name: 'B · Claims first' }).click();
  await page.waitForFunction(() => document.querySelector('iframe[title*="concept B"]'));
  ok((await page.locator('[data-testid="suits"]').textContent()).includes('Suits the admin who works the claim queue'), 'sentence for B');
  await desktop.locator('[data-concept="b"]').waitFor();
  await page.getByRole('radio', { name: 'Empty' }).click();
  await desktop.locator('[data-testid="queue-empty"]').waitFor();
  await phone.locator('[data-testid="queue-empty"]').waitFor();
  await page.getByRole('radio', { name: 'Normal' }).click();
  await desktop.locator('[data-testid="ready-claim-row"]').first().waitFor();
  await page.getByRole('radio', { name: 'Phone' }).click();
  eq(await page.locator('iframe').count(), 1, 'phone only');
  await page.getByRole('radio', { name: 'Reduced' }).click();
  await page.waitForFunction(() => document.querySelector('iframe').contentDocument.documentElement.dataset.motion === 'reduced');
  ok(page.url().includes('concept=b') && page.url().includes('device=phone') && page.url().includes('motion=reduced'), 'review page state is in its URL');
});

await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed${failed.length ? `; ${failed.length} FAILED` : ''}`);
process.exit(failed.length ? 1 : 0);
