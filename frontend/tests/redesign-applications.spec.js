// Applications: the list (search first), the create form, and the case workspace with its route.
// Real-API checks use the disposable local tenant (including the synthetic Bangla-name student's two applications).
import { test, expect } from '@playwright/test';
import { apiURL, expectNoHorizontalScroll, signInAs } from './redesign-helpers.js';
import { json } from './finance-fixtures.js';

const phone = (info) => info.project.name === 'phone';
const visibleLinks = (page) => page.locator('[data-focus-key^="app:"]').locator('visible=true');
const listBody = (rows, total = rows.length, page = 1, limit = 15) => ({ success: true, data: rows, pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)), hasNextPage: page * limit < total, hasPrevPage: page > 1 } });
const application = (index) => ({ id: `synthetic-${index}`, referenceNo: `SYN-${String(index).padStart(3, '0')}`, status: 'DRAFT', priority: index % 7 === 0 ? 'URGENT' : 'MEDIUM', program: 'Diploma in Business', intake: 'May 2027', student: { fullName: `Synthetic student ${index}`, nationality: 'Bangladeshi' }, university: { name: 'Synthetic University', country: 'Malaysia' }, createdAt: '2026-11-01T04:00:00.000Z' });

test('search first: results by passport, the address keeps the search, Back returns to the same row', async ({ page, request }, info) => {
  await signInAs(page, request, 'admin');
  await page.goto('/applications');
  const count = page.getByTestId('application-count');
  await expect(count).toContainText('of');
  await page.getByLabel('Search applications').fill('SYNTH-BN-0001');
  await expect(page).toHaveURL(/[?&]q=SYNTH-BN-0001/);
  await expect(count).toHaveText(/^1–2 of 2$/);
  await expect(page.getByText('Matching applications')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Search applications')).toHaveValue('SYNTH-BN-0001');
  await expect(count).toHaveText(/^1–2 of 2$/);

  const second = visibleLinks(page).nth(1);
  const key = await second.getAttribute('data-focus-key');
  await second.click();
  await expect(page).toHaveURL(/\/applications\/[^/?]+$/);
  await page.goBack();
  await expect(page).toHaveURL(/q=SYNTH-BN-0001/);
  await expect(page.locator(`[data-focus-key="${key}"]`).locator('visible=true'), 'focus returns to the row that was opened').toBeFocused();
  // each layout is shown on its own screen size
  await expect(page.getByTestId(phone(info) ? 'applications-cards' : 'applications-table')).toBeVisible();
  await expect(page.getByTestId(phone(info) ? 'applications-table' : 'applications-cards')).toBeHidden();
  await expectNoHorizontalScroll(page);
});

test('stage filter lives in the address, and "No applications yet" differs from "No matches"', async ({ page, request }) => {
  await signInAs(page, request, 'admin');
  await page.route((url) => url.pathname === '/api/v1/applications', (route) => route.fulfill({ json: listBody([]) }));
  await page.goto('/applications');
  await expect(page.getByText('No applications yet', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'New Application' }).last()).toBeVisible();
  await page.getByRole('combobox', { name: 'Application status' }).click();
  await page.getByRole('option', { name: 'Draft', exact: true }).click();
  await expect(page).toHaveURL(/status=DRAFT/);
  await expect(page.getByText('No matches', { exact: true })).toBeVisible();
  await expect(page.getByText('No applications yet', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear filters' }).last().click();
  await expect(page).not.toHaveURL(/status=/);
  await expect(page.getByText('No applications yet', { exact: true })).toBeVisible();
});

test('pagination: the page is in the address, survives reload, and a priority only shows when it matters', async ({ page, request }, info) => {
  await signInAs(page, request, 'admin');
  const all = Array.from({ length: 40 }, (_, index) => application(index + 1));
  await page.route((url) => url.pathname === '/api/v1/applications', (route) => {
    const requested = Number(new URL(route.request().url()).searchParams.get('page') || 1);
    return route.fulfill({ json: listBody(all.slice((requested - 1) * 15, requested * 15), all.length, requested) });
  });
  await page.goto('/applications');
  await expect(page.getByTestId('application-count')).toHaveText('1–15 of 40');
  await expect(visibleLinks(page)).toHaveCount(15);
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByTestId('application-count')).toHaveText('16–30 of 40');
  await page.reload();
  await expect(page.getByTestId('application-count')).toHaveText('16–30 of 40');
  await page.getByRole('button', { name: 'Previous page' }).click();
  await expect(page).not.toHaveURL(/page=/);
  const layout = page.getByTestId(phone(info) ? 'applications-cards' : 'applications-table');
  await expect(layout.getByText('Urgent'), 'only urgent work is flagged').toHaveCount(2);
  await expect(layout.getByText('MEDIUM')).toHaveCount(0);
});

test('form: dependent fields wait for their parent, the first invalid field takes focus, a double click saves once', async ({ page, request }) => {
  const auth = await signInAs(page, request, 'admin');
  const headers = { Authorization: `Bearer ${auth.accessToken}` };
  const students = (await (await request.get(`${apiURL}/students?limit=100`, { headers })).json()).data;
  const student = students.find((row) => row.fullName.includes('(Synthetic review)'));
  test.skip(!student, 'Run backend/scripts/seed-review-student.js to create the synthetic student');
  let posts = 0;
  page.on('request', (item) => { if (item.method() === 'POST' && new URL(item.url()).pathname === '/api/v1/applications') posts += 1; });
  const createdResponse = page.waitForResponse((item) => item.request().method() === 'POST' && new URL(item.url()).pathname === '/api/v1/applications');

  await page.goto('/applications/new');
  await expect(page.getByLabel('Search student by name or passport…').or(page.getByPlaceholder('Search student by name or passport…'))).toBeVisible();
  const course = page.getByLabel('Program / Course');
  await expect(course, 'the course says it needs a university').toHaveAttribute('placeholder', /Choose a university first/);
  await expect(page.getByLabel('Intake', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Submit application' }).first().click();
  const studentSelect = page.getByLabel('Select Student');
  await expect(studentSelect, 'focus goes to the first thing that needs fixing').toBeFocused();
  await expect(studentSelect).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('alert').filter({ hasText: 'Student is required' })).toBeVisible();

  await studentSelect.selectOption(student.id);
  await page.getByLabel('University', { exact: true }).selectOption('preview-university');
  await expect(course, 'with a university chosen the placeholder changes').toHaveAttribute('placeholder', /No programmes are set/);
  await course.fill('Doctor of Synthetic Testing');
  const submit = page.getByRole('button', { name: 'Submit application' }).last();
  await submit.dblclick();
  const created = (await (await createdResponse).json()).data;
  await expect(page).toHaveURL(/\/applications\/[^/]+$/);
  expect(posts, 'a double click creates one application').toBe(1);
  expect((await request.delete(`${apiURL}/applications/${created.id}`, { headers })).ok(), 'the throwaway application is removed').toBeTruthy();
});

async function openApplication(page, request, auth, patch) {
  const id = 'preview-application-1';
  const headers = { Authorization: `Bearer ${auth.accessToken}` };
  const original = (await (await request.get(`${apiURL}/applications/${id}`, { headers })).json()).data;
  const workspace = (await (await request.get(`${apiURL}/workspace/applications/${id}`, { headers })).json()).data;
  const changed = { ...original, ...patch };
  await page.route((url) => url.pathname === `/api/v1/applications/${id}`, (route) => route.fulfill({ json: { data: changed } }));
  await page.route((url) => url.pathname === `/api/v1/workspace/applications/${id}`, (route) => route.fulfill({ json: { data: { ...workspace, application: changed, documents: [], versions: [], readiness: { state: 'READY', missing: [], review: [] } } } }));
  await page.goto(`/applications/${id}`);
  return page.getByRole('list', { name: 'Application process' });
}

test('case workspace: the route marks the current stage and dates the stages already reached', async ({ page, request }) => {
  const auth = await signInAs(page, request, 'admin');
  const steps = await openApplication(page, request, auth, {
    admissionStage: 'FULL_OFFER_ISSUED', workflowStage: 'FULL_OFFER_ISSUED', status: 'OFFER_LETTER_ISSUED',
    submittedAt: '2026-10-02T04:00:00.000Z', acceptedAt: '2026-10-05T04:00:00.000Z', offerLetterUrl: 'https://example.invalid/offer.pdf',
    offerLetterUploadedAt: '2026-10-20T04:00:00.000Z', paymentProofUploadedAt: '2026-10-22T04:00:00.000Z', paymentVerifiedAt: '2026-10-23T04:00:00.000Z', emgsPaymentStatus: 'FULLY_PAID',
  });
  await expect(steps.locator('[aria-current=step]')).toContainText('Offer letter issued');
  await expect(steps.locator('li').filter({ hasText: 'Application submitted' }).locator('time')).toHaveText('2 Oct 2026');
  await expect(steps.locator('li').filter({ hasText: 'Application accepted' }).locator('time')).toHaveText('5 Oct 2026');
  const offer = steps.locator('li').filter({ hasText: 'Offer letter issued' });
  await expect(offer).toContainText('20 Oct 2026');
  await expect(offer.getByRole('list', { name: 'Offer and payment records' })).toContainText('Offer letter uploaded · 20 Oct 2026');
  await expect(offer.getByRole('list', { name: 'Offer and payment records' })).toContainText('Payment verified · 23 Oct 2026');
  await expect(steps.locator('li').filter({ has: page.getByText('Completed', { exact: true }) }), 'a stage not reached has no date').not.toContainText(/\d{4}/);
  // the brand gradient marks the current stage and nothing else
  const gradient = await steps.locator('.is-current > .timeline-dot').evaluate((element) => getComputedStyle(element).backgroundImage);
  expect(gradient).toContain('linear-gradient');
  await expectNoHorizontalScroll(page);
});

test('case workspace: a withdrawn application says so and has no current step', async ({ page, request }) => {
  const auth = await signInAs(page, request, 'admin');
  const steps = await openApplication(page, request, auth, { admissionStage: 'WITHDRAWN', workflowStage: 'WITHDRAWN', status: 'REJECTED' });
  await expect(page.getByRole('status').filter({ hasText: 'Application withdrawn' })).toBeVisible();
  await expect(steps.locator('[aria-current=step]')).toHaveCount(0);
});

test('administrators can delete a workflow file after a confirmation; the request names the file kind', async ({ page, request }) => {
  const auth = await signInAs(page, request, 'admin');
  let deleted = null;
  await page.route((url) => url.pathname.startsWith('/api/v1/applications/preview-application-1/workflow-document/'), (route) => { deleted = new URL(route.request().url()).pathname.split('/').pop(); return route.fulfill({ json: { success: true, data: {} } }); });
  await openApplication(page, request, auth, { offerLetterUrl: 'https://example.invalid/offer.pdf', offerLetterUploadedAt: '2026-10-20T04:00:00.000Z', evisaUrl: 'https://example.invalid/evisa.pdf', evisaUploadedAt: '2026-10-25T04:00:00.000Z' });
  await page.goto('/applications/preview-application-1?tab=documents');
  const trigger = page.getByRole('button', { name: 'Delete eVisa' });
  await expect(trigger).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete Offer Letter' })).toBeVisible();
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Delete eVisa?' });
  await expect(dialog).toContainText('the step that depended on it waits for a new one');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger, 'focus returns to the delete button').toBeFocused();
  expect(deleted, 'nothing is sent until the person confirms').toBeNull();
  await trigger.click();
  await page.getByRole('button', { name: 'Delete file', exact: true }).click();
  await expect.poll(() => deleted).toBe('evisa');
});

test('staff cannot delete workflow files', async ({ page, request }) => {
  const auth = await signInAs(page, request, 'staff');
  const headers = { Authorization: `Bearer ${auth.accessToken}` };
  const response = await request.delete(`${apiURL}/applications/preview-application-1/workflow-document/evisa`, { headers });
  expect([403, 404], 'the server refuses anyone but an administrator').toContain(response.status());
});
