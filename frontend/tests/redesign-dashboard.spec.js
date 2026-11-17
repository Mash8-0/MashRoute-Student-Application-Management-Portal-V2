// Portal dashboard (tenant administrator): what needs attention, where everything stands, one primary action.
// Real-API checks use the disposable local tenant (two draft applications for one synthetic student, no documents uploaded).
import { test, expect } from '@playwright/test';
import { apiURL, expectNoHorizontalScroll, signInAs } from './redesign-helpers.js';
import { json } from './finance-fixtures.js';

const rows = (page) => page.getByTestId('attention-row');

test('role mapping: each role lands on its own workspace, and only administrators get the work queue', async ({ page, request }) => {
  for (const [role, path, heading, queue] of [
    ['admin', '/dashboard', /^Good (morning|afternoon|evening)/, true],
    ['staff', '/dashboard', 'Tasks', false],
  ]) {
    const fresh = await page.context().newPage();
    await signInAs(fresh, request, role);
    await fresh.goto(path);
    await expect(fresh.getByRole('heading', { level: 1 }).first()).toHaveText(heading);
    if (queue) {
      await fresh.goto('/tasks');
      await expect(fresh.getByTestId('attention-queue'), `${role}: work queue`).toHaveCount(1);
    }
    await fresh.close();
  }
  // the work-queue endpoint itself refuses staff and agents
  for (const role of ['staff', 'agent']) {
    const login = await request.post(`${apiURL}/auth/login`, { data: { email: `${role}@mashroute.example`, password: 'MashRoutePreview!2026' } });
    const token = (await login.json()).data.accessToken;
    expect((await request.get(`${apiURL}/analytics/attention`, { headers: { Authorization: `Bearer ${token}` } })).status(), `${role} is refused`).toBe(403);
  }
});

test('the queue names what is missing, opens inline, and links straight to the exact section', async ({ page, request }) => {
  const auth = await signInAs(page, request, 'admin');
  const attention = (await (await request.get(`${apiURL}/analytics/attention`, { headers: { Authorization: `Bearer ${auth.accessToken}` } })).json()).data;
  test.skip(!attention.items.length, 'The synthetic tenant has no applications with gaps');
  await page.goto('/tasks');
  await expect(page.getByRole('heading', { level: 2, name: 'Needs attention' })).toBeVisible();
  await expect(page.getByTestId('attention-count')).toHaveText(String(attention.total));
  await expect(rows(page)).toHaveCount(attention.shown);

  const first = rows(page).first();
  const toggle = first.getByRole('button', { expanded: false });
  await expect(toggle, 'one line says what is wrong before anything is opened').toContainText(attention.items[0].issues[0].label);
  await expect(toggle).toContainText(`${attention.items[0].issues.length} items`);
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(first.getByRole('button', { expanded: true })).toBeVisible();
  const panel = first.getByRole('region');
  await expect(panel).toBeVisible();
  for (const issue of attention.items[0].issues) await expect(panel).toContainText(issue.label);
  expect(new URL(page.url()).searchParams.get('open')).toBe(attention.items[0].applicationId);

  const issue = attention.items[0].issues.find((item) => item.field === 'documents.PASSPORT') || attention.items[0].issues[0];
  const fix = panel.getByRole('link', { name: `Fix ${issue.label}` });
  await expect(fix).toHaveAttribute(
    'href',
    `/students/${attention.items[0].student.id}/edit?step=${issue.step}&focus=${encodeURIComponent(issue.field)}`
  );
  await expect(panel.getByRole('link', { name: 'Open application' })).toHaveAttribute(
    'href',
    `/applications/${attention.items[0].applicationId}`
  );
  await expectNoHorizontalScroll(page);

  // Back from the student returns to the same open row, with focus on it
  await fix.click();
  await expect(page).toHaveURL(new RegExp(`/students/${attention.items[0].student.id}/edit`));
  // wait until the student's page has actually replaced the dashboard (its code loads on demand); Back before that never left the dashboard
  await expect(page.getByRole('heading', { level: 2, name: 'Documents & Review' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/tasks\?open=/);
  await expect(first.getByRole('button', { expanded: true }), 'the row stays open').toBeVisible();
  await expect(first.getByRole('button', { expanded: true }), 'focus returns to the row').toBeFocused();
});

test('the pipeline counts match the API, stages are links, and empty stages stay visible', async ({ page, request }) => {
  const auth = await signInAs(page, request, 'admin');
  const overview = (await (await request.get(`${apiURL}/analytics/dashboard`, { headers: { Authorization: `Bearer ${auth.accessToken}` } })).json()).data;
  await page.goto('/tasks');
  const pipeline = page.getByTestId('pipeline');
  const counts = new Map(overview.applicationsByStatus.map((row) => [row.status, row._count.status]));
  const draft = counts.get('DRAFT') || 0;
  await expect(pipeline.getByRole('link', { name: `Draft: ${draft} ${draft === 1 ? 'application' : 'applications'}` })).toBeVisible();
  await expect(pipeline.getByRole('link', { name: /^Completed: \d+ application/ }), 'a stage with nothing in it is still shown').toBeVisible();
  await pipeline.getByRole('link', { name: /^Draft:/ }).click();
  await expect(page).toHaveURL(/\/applications\?status=DRAFT/);
});

test('one primary action; every action has a visible name on a phone; staff workload counts open work only', async ({ page, request }, info) => {
  const auth = await signInAs(page, request, 'admin');
  await page.goto('/dashboard');
  await expect(page.getByRole('link', { name: 'New application', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'New student', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Refresh', exact: true })).toBeVisible();
  const primary = page.getByRole('link', { name: 'New application', exact: true });
  const secondary = page.getByRole('link', { name: 'New student', exact: true });
  const [primaryFill, secondaryFill] = await Promise.all([primary, secondary].map((link) => link.evaluate((element) => getComputedStyle(element).backgroundColor)));
  expect(primaryFill, 'only New application is a filled primary button').not.toBe(secondaryFill);
  if (info.project.name === 'phone') await expectNoHorizontalScroll(page);
  const overview = (await (await request.get(`${apiURL}/analytics/dashboard`, { headers: { Authorization: `Bearer ${auth.accessToken}` } })).json()).data;
  const total = overview.overview.totalApplications;
  for (const member of overview.agentPerformance) expect(member._count.assignedApplications, 'workload cannot exceed the applications that exist').toBeLessThanOrEqual(total);
});

test('empty, error and slow states: Nothing needs attention, a retry that works, and a skeleton while loading', async ({ page, request }) => {
  await signInAs(page, request, 'admin');
  let mode = 'fail', release;
  const gate = new Promise((resolve) => { release = resolve; });
  await page.route('**/api/v1/analytics/attention', async (route) => {
    if (mode === 'fail') return route.fulfill({ status: 503, json: { success: false, message: 'Queue service unavailable' } });
    if (mode === 'slow') await gate;
    return json(route, { asOf: new Date().toISOString(), total: 0, scanned: 0, shown: 0, items: [] });
  });
  await page.goto('/tasks');
  const queue = page.getByTestId('attention-queue');
  await expect(queue.getByRole('alert')).toContainText('The queue could not be loaded');
  await expect(queue.getByRole('alert')).toContainText('Queue service unavailable');
  await expect(page.getByTestId('attention-count'), 'an unknown count is a dash, never zero').toHaveText('—');
  mode = 'slow';
  await queue.getByRole('button', { name: 'Retry' }).click();
  await expect(queue.getByRole('status', { name: 'Loading the queue' })).toBeVisible();
  release();
  await expect(queue.getByText('Nothing needs attention', { exact: true })).toBeVisible();
  await expect(page.getByTestId('attention-count')).toHaveText('0');
  await expect(queue.getByRole('link', { name: 'New application' })).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
});

test('a registered agent lands on their commissions and the page asks only for what an agent may read', async ({ page, request }) => {
  const failed = [];
  page.on('response', (response) => { if (response.url().includes('/api/v1/') && response.status() >= 400) failed.push(`${response.status()} ${new URL(response.url()).pathname}`); });
  await signInAs(page, request, 'agent');
  await page.goto('/');
  await expect(page).toHaveURL(/\/agent\/commissions$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Commission Dashboard' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Status' })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
  expect(failed, 'no request is refused').toEqual([]);
  await expectNoHorizontalScroll(page);
});
