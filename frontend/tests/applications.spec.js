import { test, expect } from '@playwright/test';

const apiURL = process.env.PLAYWRIGHT_API_URL || 'http://127.0.0.1:3001/api/v1';
let token;
test.beforeEach(async ({ page, request }, testInfo) => {
  const account = testInfo.title.match(/^(staff|agent) can follow/)?.[1] || 'admin';
  const response = await request.post(`${apiURL}/auth/login`, { data: { email: `${account}@mashroute.example`, password: 'MashRoutePreview!2026' } });
  expect(response.ok()).toBeTruthy();
  const auth = (await response.json()).data;
  token = auth.accessToken;
  await page.addInitScript(value => localStorage.setItem('mashroute-auth', JSON.stringify({ state: { user: value.user, accessToken: value.accessToken, isAuthenticated: true }, version: 0 })), auth);
});
const headers = () => ({ Authorization: `Bearer ${token}` });

test('a linked student remains selected and an incomplete application saves and edits as a draft', async ({ page, request }) => {
  let createdId;
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    await page.goto('/applications/new?studentId=preview-student');
    await expect(page.getByRole('combobox', { name: 'Select Student', exact: true })).toHaveValue('preview-student');
    await expect(page.getByRole('complementary', { name: 'Application summary' })).toContainText('Alex Morgan');
    const created = page.waitForResponse(response => response.url().endsWith('/applications') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Save draft', exact: true }).click();
    const result = await created;
    expect(result.status()).toBe(201);
    const data = (await result.json()).data;
    createdId = data.id;
    expect(data.status).toBe('DRAFT');
    expect(data.admissionStage).toBe('DRAFT');
    expect(data.submittedAt).toBeFalsy();
    await expect(page).toHaveURL(new RegExp(`/applications/${createdId}$`));
    await page.getByRole('button', { name: 'Edit application', exact: true }).click();
    await expect(page.getByRole('combobox', { name: 'Select Student', exact: true })).toHaveValue('preview-student');
    await page.getByLabel('Program / Course', { exact: true }).fill('Application UX regression course');
    const updated = page.waitForResponse(response => response.url().endsWith(`/applications/${createdId}`) && response.request().method() === 'PATCH');
    await page.getByRole('button', { name: 'Save changes', exact: true }).first().click();
    expect((await updated).ok()).toBeTruthy();
    const saved = await request.get(`${apiURL}/applications/${createdId}`, { headers: headers() });
    const app = (await saved.json()).data;
    expect(app.program).toBe('Application UX regression course');
    expect(app.admissionStage).toBe('DRAFT');
    expect(errors).toEqual([]);
  } finally {
    if (createdId) expect((await request.delete(`${apiURL}/applications/${createdId}`, { headers: headers() })).ok()).toBeTruthy();
  }
});

test('empty drafts explain the required student and focus the field', async ({ page }) => {
  await page.goto('/applications/new');
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Student is required');
  await expect(page.getByRole('combobox', { name: 'Select Student', exact: true })).toBeFocused();
  await expect(page).toHaveURL(/applications\/new$/);
});

test('application sections preserve their URL and expose the connected payment and document workflows', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/applications/preview-application-1');
  const nav = page.getByRole('navigation', { name: 'Application sections' });
  await expect(page.getByRole('list', { name: 'Application process' }).locator(':scope > li')).toHaveCount(13);
  for (const [label, tab, text] of [['Process', 'admissions', 'Application details'], ['Payments', 'payments', 'Initial / University Fees'], ['Documents & travel', 'documents', 'Application files'], ['Activity', 'activity', 'Status History'], ['Student details', 'overview', 'Student Information']]) {
    await nav.getByRole('button', { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`tab=${tab}`));
    await expect(nav.getByRole('button', { name: label, exact: true })).toHaveAttribute('aria-pressed', 'true');
    const panel = page.locator(`#application-${tab}-panel`);
    await expect(panel.getByText(text, { exact: false }).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await panel.screenshot({ path: testInfo.outputPath(`${tab}.png`), animations: 'disabled' });
  }
  await nav.getByRole('button', { name: 'Process', exact: true }).click();
  await page.reload();
  await expect(nav.getByRole('button', { name: 'Process', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#application-admissions-panel').getByRole('heading', { name: 'Application details', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a failed list request offers a retry and draft status filters are supported', async ({ page }) => {
  let fail = true;
  await page.route(url => url.pathname === '/api/v1/applications', route => fail ? route.fulfill({ status: 500, json: { message: 'Test failure' } }) : route.continue());
  await page.goto('/applications');
  await expect(page.getByRole('alert')).toContainText('Applications could not be loaded');
  fail = false;
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Application status' }).click();
  await page.getByRole('option', { name: 'Draft', exact: true }).click();
  await expect(page).toHaveURL(/status=DRAFT/);
  await expect(page.getByRole('status').filter({ hasText: 'Loading records' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page).not.toHaveURL(/status=/);
});

test('an older search response cannot replace newer results', async ({ page }) => {
  let release;
  let slowStarted;
  const started = new Promise(resolve => { slowStarted = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  await page.route(url => url.pathname === '/api/v1/applications', async route => {
    const search = new URL(route.request().url()).searchParams.get('search');
    if (!search) return route.continue();
    if (search === 'slow') { slowStarted(); await gate; }
    await route.fulfill({ json: { success: true, data: [{ id: search, referenceNo: `${search}-reference`, student: { fullName: `${search} student` }, status: 'DRAFT', createdAt: new Date().toISOString() }], pagination: { total: 1, page: 1, totalPages: 1 } } });
  });
  await page.goto('/applications');
  await page.getByLabel('Search applications').fill('slow');
  await started;
  try {
    await page.getByLabel('Search applications').fill('latest');
    await expect(page.getByText('latest-reference').first()).toBeAttached();
  } finally { release(); }
  await page.waitForTimeout(300);
  await expect(page.getByText('slow-reference')).toHaveCount(0);
  await expect(page.getByText('latest-reference').first()).toBeAttached();
});

test('dark and reduced-motion layouts remain readable across the application workspace', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/applications/preview-application-1?tab=admissions');
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  const panel = page.locator('#application-admissions-panel');
  await expect(panel.getByRole('heading', { name: 'Application details', exact: true })).toBeVisible();
  expect(await panel.evaluate(el => getComputedStyle(el).animationName)).toBe('none');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await panel.screenshot({ path: testInfo.outputPath('admissions-dark.png'), animations: 'disabled' });
});


test('saved study selections remain visible while filtering configured courses', async ({ page, request }) => {
  const response = await request.get(`${apiURL}/applications/preview-application-1`, { headers: headers() });
  const application = { ...(await response.json()).data, campusId: 'qa-campus', programmeId: 'qa-programme', intakeId: 'qa-intake' };
  await page.route(url => url.pathname === '/api/v1/applications/preview-application-1', route => route.fulfill({ json: { data: application } }));
  await page.route(url => url.pathname === '/api/v1/intakes/available', async route => {
    await new Promise(resolve => setTimeout(resolve, 250));
    await route.fulfill({ json: { data: [{ id: 'qa-intake', campusId: 'qa-campus', campusName: 'Main campus', campusCode: 'MAIN', programmeId: 'qa-programme', programmeName: application.program, studyLevel: 'BACHELOR', intakeMonth: 1, intakeYear: 2027, intakeType: 'STANDARD' }] } });
  });
  await page.goto('/applications/preview-application-1/edit');
  await expect(page.getByRole('combobox', { name: 'University', exact: true })).toHaveValue(application.universityId);
  await expect(page.getByRole('combobox', { name: 'Campus', exact: true })).toHaveValue(application.campusId);
  await expect(page.getByRole('combobox', { name: 'Course', exact: true })).toHaveValue(application.program);
  await expect(page.getByRole('combobox', { name: 'Intake', exact: true })).toHaveValue(application.intakeId);
  await page.getByPlaceholder('Filter the available courses').fill('no matching course');
  await expect(page.getByRole('combobox', { name: 'Course', exact: true })).toHaveValue(application.program);
  await expect(page.getByRole('combobox', { name: 'Intake', exact: true })).toHaveValue(application.intakeId);
});

async function mockApplicationProcess(page, request, missing = []) {
  const id = 'preview-application-1';
  const [applicationResponse, workspaceResponse] = await Promise.all([
    request.get(`${apiURL}/applications/${id}`, { headers: headers() }),
    request.get(`${apiURL}/workspace/applications/${id}`, { headers: headers() }),
  ]);
  const original = (await applicationResponse.json()).data;
  const workspace = (await workspaceResponse.json()).data;
  let application = { ...original, admissionStage: 'DRAFT', status: 'DRAFT', admissionVersion: 1, isAccepted: false, acceptedAt: null, submittedAt: null };
  const acceptedStages = [];
  let failAcceptance = true;
  const documents = [
    { id: 'submission-evidence', applicationId: id, studentId: application.studentId, isActive: true, type: 'ADDITIONAL', originalName: 'submission-confirmation.pdf' },
    { id: 'offer-evidence', applicationId: id, studentId: application.studentId, isActive: true, type: 'OFFER_LETTER', originalName: 'university-offer.pdf' },
  ];
  await page.route(url => url.pathname === `/api/v1/applications/${id}`, route => route.fulfill({ json: { data: application } }));
  await page.route(url => url.pathname === `/api/v1/workspace/applications/${id}`, route => route.fulfill({ json: { data: {
    ...workspace, application, documents, versions: [], readiness: { state: missing.length ? 'ACTION_REQUIRED' : 'READY', missing, review: [] },
  } } }));
  await page.route(url => url.pathname === `/api/v1/workspace/applications/${id}/stage`, async route => {
    const payload = route.request().postDataJSON();
    const sequence = { DRAFT: 'INTERNAL_REVIEW', INTERNAL_REVIEW: 'READY_TO_SUBMIT', READY_TO_SUBMIT: 'SUBMITTED_TO_UNIVERSITY', SUBMITTED_TO_UNIVERSITY: 'FULL_OFFER_ISSUED' };
    expect(payload.stage).toBe(sequence[application.admissionStage]);
    expect(payload.version).toBe(application.admissionVersion);
    if (payload.stage === 'READY_TO_SUBMIT' && failAcceptance) {
      failAcceptance = false;
      return route.fulfill({ status: 409, json: { message: 'The review changed. Please check and try again.' } });
    }
    if (payload.stage === 'READY_TO_SUBMIT') expect(payload.reviewConfirmed).toBe(true);
    if (payload.stage === 'SUBMITTED_TO_UNIVERSITY') {
      expect(payload.evidenceDocumentId).toBeUndefined();
      expect(payload.reference).toBeUndefined();
    }
    acceptedStages.push(payload.stage);
    application = { ...application, admissionStage: payload.stage, admissionVersion: application.admissionVersion + 1,
      status: { INTERNAL_REVIEW: 'SUBMITTED', READY_TO_SUBMIT: 'ACCEPTED', SUBMITTED_TO_UNIVERSITY: 'AWAITING_OFFER_LETTER', FULL_OFFER_ISSUED: 'OFFER_LETTER_ISSUED' }[payload.stage],
      isAccepted: payload.stage !== 'INTERNAL_REVIEW',
    };
    return route.fulfill({ json: { data: application } });
  });
  return { acceptedStages };
}

test('submit, admin acceptance and university submission lead directly to the offer step', async ({ page, request }, testInfo) => {
  const { acceptedStages } = await mockApplicationProcess(page, request);
  await page.goto('/applications/preview-application-1');
  const steps = page.getByRole('list', { name: 'Application process' });
  await expect(steps).toBeVisible();
  expect(await steps.locator('strong').allTextContents()).toEqual(['Draft', 'Application submitted', 'Application accepted', 'Awaiting verification', 'Sent to university', 'Awaiting offer letter', 'Offer letter issued', 'EMGS payment', 'EMGS processing', 'Visa & arrival', 'Arrival completed', 'EMGS after arrival', 'Completed']);
  await expect(steps.locator('[aria-current=step]')).toContainText('Draft');
  await expect(page.getByRole('button', { name: 'Record action', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Submit application', exact: true }).click();
  await expect(steps.locator('[aria-current=step]')).toContainText('Application submitted');
  await page.getByRole('button', { name: 'Accept application', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('The review changed');
  await expect(steps.locator('[aria-current=step]')).toContainText('Application submitted');
  await page.getByRole('button', { name: 'Accept application', exact: true }).click();
  await expect(steps.locator('[aria-current=step]')).toContainText('Application accepted');
  await page.getByRole('button', { name: 'Mark as sent to university', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Current action' }).getByRole('heading', { name: 'Awaiting offer letter', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Record offer letter', exact: true })).toBeVisible();
  expect(acceptedStages).toEqual(['INTERNAL_REVIEW', 'READY_TO_SUBMIT', 'SUBMITTED_TO_UNIVERSITY']);
  await page.reload();
  await expect(steps.locator('[aria-current=step]')).toContainText('Sent to university');
  await expect(page.getByRole('button', { name: 'Submit application', exact: true })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('awaiting-offer-letter.png'), animations: 'disabled' });
});

test('missing review items explain why the next step is unavailable', async ({ page, request }) => {
  const { acceptedStages } = await mockApplicationProcess(page, request, ['Upload PASSPORT.', 'Select an academic qualification.']);
  await page.goto('/applications/preview-application-1');
  await page.getByRole('button', { name: 'Submit application', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Accept application', exact: true })).toBeDisabled();
  await expect(page.getByRole('region', { name: 'Current action' })).toContainText('Upload PASSPORT.');
  await expect(page.getByText('Upload PASSPORT.', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open student documents' })).toHaveAttribute('href', /students\/preview-student\?tab=documents/);
  expect(acceptedStages).toEqual(['INTERNAL_REVIEW']);
});

test('direct admin review needs no checklist setup and optional rules remain available', async ({ page, request }) => {
  const id = 'preview-application-1';
  const response = await request.get(`${apiURL}/workspace/applications/${id}`, { headers: headers() });
  const original = (await response.json()).data;
  const application = { ...original.application, admissionStage: 'INTERNAL_REVIEW', status: 'SUBMITTED', requirementVersionId: null, qualificationIds: [], englishAttemptIds: [] };
  await page.route(url => url.pathname === `/api/v1/workspace/applications/${id}`, route => route.fulfill({ json: { data: {
    ...original, application, requirements: null, readiness: { state: 'READY_FOR_INTERNAL_REVIEW', missing: [], review: [] },
  } } }));
  await page.route(url => url.pathname === `/api/v1/applications/${id}`, route => route.fulfill({ json: { data: application } }));
  await page.goto(`/applications/${id}`);
  await expect(page.getByRole('button', { name: 'Accept application', exact: true })).toBeEnabled();
  await expect(page.getByLabel('University checklist', { exact: true })).not.toBeVisible();
  await expect(page.getByText('The required checklist items are complete.', { exact: true })).toHaveCount(0);
  await page.getByText('Optional university checklist & record selection', { exact: true }).click();
  await expect(page.getByLabel('University checklist', { exact: true })).toBeVisible();
  await expect(page.getByLabel('University checklist', { exact: true })).toHaveValue('');
  await expect(page.getByRole('region', { name: 'Action details' })).toHaveCount(0);

});

for (const scenario of [
  { name: 'EMGS payment', stage: 'FULL_OFFER_ISSUED', props: { emgsPaymentStatus: 'PAYMENT_PENDING' }, action: 'Open EMGS payment', step: 'Offer letter issued' },
  { name: 'Start EMGS processing', stage: 'FULL_OFFER_ISSUED', props: { emgsPaymentStatus: 'FULLY_PAID' }, action: 'Start EMGS processing', step: 'EMGS payment' },
  { name: 'Confirm EMGS progress', props: { emgsPercentage: 75, emgsSubmission: { reference: 'EMGS-LEGACY' } }, action: 'Update EMGS progress', step: 'EMGS processing' },
  { name: 'EMGS processing', props: { emgsPercentage: 35, emgsSubmission: { reference: 'EMGS-TEST' } }, action: 'Update EMGS progress', step: 'EMGS processing' },
  { name: 'Visa & arrival', props: { emgsPercentage: 70, emgsSubmission: { reference: 'EMGS-TEST' }, postEvalStatus: 'AWAITING_EVISA' }, action: 'Open arrival checklist', step: 'Visa & arrival' },
  { name: 'Continue EMGS after arrival', props: { emgsPercentage: 80, emgsSubmission: { reference: 'EMGS-TEST' }, postEvalStatus: 'ARRIVAL_COMPLETED' }, action: 'Update EMGS progress', step: 'EMGS after arrival' },
  { name: 'Application completed', props: { status: 'COMPLETED', emgsPercentage: 100, emgsSubmission: { reference: 'EMGS-TEST' }, postEvalStatus: 'ARRIVAL_COMPLETED' }, step: null },
]) {
  test(`the process shows the correct next task for ${scenario.name}`, async ({ page, request }, testInfo) => {
    const id = 'preview-application-1';
    const original = (await (await request.get(`${apiURL}/applications/${id}`, { headers: headers() })).json()).data;
    const workspace = (await (await request.get(`${apiURL}/workspace/applications/${id}`, { headers: headers() })).json()).data;
    const application = { ...original, admissionStage: scenario.stage || 'FULL_OFFER_ISSUED', status: 'OFFER_LETTER_ISSUED', isAccepted: true, offerLetterUrl: '/uploads/test-offer.pdf', emgsSubmission: null, postEvalStatus: null, emgsPaymentStatus: 'FULLY_PAID', ...scenario.props };
    await page.route(url => url.pathname === `/api/v1/applications/${id}`, route => route.fulfill({ json: { data: application } }));
    await page.route(url => url.pathname === `/api/v1/workspace/applications/${id}`, route => route.fulfill({ json: { data: { ...workspace, application } } }));
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto(`/applications/${id}`);
    const current = page.getByRole('region', { name: 'Current action' });
    await expect(current.getByRole('heading', { name: scenario.name, exact: true })).toBeVisible();
    const steps = page.getByRole('list', { name: 'Application process' });
    if (scenario.step) await expect(steps.locator('[aria-current=step]')).toContainText(scenario.step);
    else await expect(steps.locator('[aria-current=step]')).toContainText('Completed');
    if (scenario.action) await expect(current.getByRole('button', { name: scenario.action, exact: true })).toBeVisible();
    if (scenario.action === 'Update EMGS progress') {
      await current.getByRole('button', { name: scenario.action, exact: true }).click();
      const choices = await page.locator('select').filter({ has: page.locator('option', { hasText: 'Medical Passed' }) }).count();
      expect(choices > 0).toBe(true);
      await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    }
    if (scenario.name === 'Visa & arrival') await expect(page.getByText('Visa & arrival steps', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    expect(errors).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath('lifecycle.png'), fullPage: true, animations: 'disabled' });
  });
}

test('arrival confirmation returns to EMGS and completion finishes the same process', async ({ page, request }, testInfo) => {
  const id = 'preview-application-1';
  const original = (await (await request.get(`${apiURL}/applications/${id}`, { headers: headers() })).json()).data;
  const workspace = (await (await request.get(`${apiURL}/workspace/applications/${id}`, { headers: headers() })).json()).data;
  let application = { ...original, admissionStage: 'FULL_OFFER_ISSUED', status: 'EMGS_PROCESSING', isAccepted: true, emgsSubmission: { reference: 'EMGS-TEST' }, emgsPercentage: 70, postEvalStatus: 'AWAITING_EVISA', emgsPaymentStatus: 'FULLY_PAID', emgsApprovalUrl: '/approval.pdf', evalApprovalUrl: '/eval.pdf', evisaUrl: '/visa.pdf', flightTicketUrl: '/ticket.pdf', arrivalDate: new Date().toISOString(), operationsPolicy: { tuitionBeforeArrival: false } };
  const evidence = { id: 'test-update', applicationId: id, originalName: 'EMGS-update.pdf', isActive: true, type: 'ADDITIONAL' };
  await page.route(url => url.pathname === `/api/v1/applications/${id}`, route => route.fulfill({ json: { data: { ...application, documents: [evidence] } } }));
  await page.route(url => url.pathname === `/api/v1/documents/student/${application.studentId}`, route => route.fulfill({ json: { data: [evidence] } }));
  await page.route(url => url.pathname === `/api/v1/workspace/applications/${id}`, route => route.fulfill({ json: { data: { ...workspace, application, documents: [evidence] } } }));
  const transitions = [];
  await page.route(url => url.pathname === `/api/v1/applications/${id}/post-eval`, route => {
    const { status } = route.request().postDataJSON();
    expect(status).toBe({ AWAITING_EVISA: 'EVISA_APPROVED', EVISA_APPROVED: 'UNDER_ARRIVAL', UNDER_ARRIVAL: 'ARRIVAL_COMPLETED' }[application.postEvalStatus]);
    transitions.push(status); application = { ...application, postEvalStatus: status };
    return route.fulfill({ json: { data: application } });
  });
  await page.route(url => url.pathname === `/api/v1/applications/${id}/emgs`, route => {
    const body = route.request().postDataJSON();
    expect(application.postEvalStatus).toBe('ARRIVAL_COMPLETED');
    expect(body.percentage).toBe(100); expect(body.evidenceDocumentId).toBeUndefined(); expect(body.source).toBeUndefined();
    application = { ...application, emgsPercentage: 100, status: 'COMPLETED' };
    return route.fulfill({ json: { data: application } });
  });
  await page.goto(`/applications/${id}`);
  await page.getByRole('button', { name: 'Open arrival checklist', exact: true }).click();
  await page.locator('#arrival-workspace').screenshot({ path: testInfo.outputPath('arrival-checklist.png'), animations: 'disabled' });
  await page.getByRole('button', { name: 'Confirm: eVisa Approved', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm: Preparing arrival', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm arrival & continue EMGS', exact: true }).click();
  const current = page.getByRole('region', { name: 'Current action' });
  await expect(current).toContainText('Continue EMGS after arrival');
  await expect(page.getByRole('list', { name: 'Application process' }).locator('[aria-current=step]')).toContainText('EMGS after arrival');
  await current.getByRole('button', { name: 'Update EMGS progress', exact: true }).click();
  await page.locator('select').filter({ has: page.locator('option', { hasText: 'Medical Passed' }) }).selectOption('100');
  await expect(page.getByRole('combobox', { name: 'Application evidence', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Update Progress', exact: true }).click();
  await expect(current).toContainText('Application completed');
  expect(transitions).toEqual(['EVISA_APPROVED', 'UNDER_ARRIVAL', 'ARRIVAL_COMPLETED']);
});

test('offer letters upload and save together, and retrying a failed save does not upload twice', async ({ page, request }, testInfo) => {
  const id = 'preview-application-1';
  const original = (await (await request.get(`${apiURL}/applications/${id}`, { headers: headers() })).json()).data;
  const workspace = (await (await request.get(`${apiURL}/workspace/applications/${id}`, { headers: headers() })).json()).data;
  let application = { ...original, admissionStage: 'SUBMITTED_TO_UNIVERSITY', status: 'AWAITING_OFFER_LETTER', emgsSubmission: null, emgsPaymentStatus: 'NOT_CONFIGURED' };
  const documents = [];
  let uploads = 0;
  let failSave = true;
  await page.route(url => url.pathname === `/api/v1/applications/${id}`, route => route.fulfill({ json: { data: application } }));
  await page.route(url => url.pathname === `/api/v1/workspace/applications/${id}`, route => route.fulfill({ json: { data: { ...workspace, application, documents } } }));
  await page.route(url => url.pathname === '/api/v1/documents/upload', route => {
    uploads += 1;
    expect(route.request().headers()['content-type']).toContain('multipart/form-data');
    expect(route.request().postDataBuffer().toString()).toContain('OFFER_LETTER');
    const doc = { id: 'new-offer', applicationId: id, studentId: application.studentId, type: 'OFFER_LETTER', isActive: true, originalName: 'university-letter.pdf', fileUrl: '/offer.pdf' };
    documents.push(doc);
    return route.fulfill({ status: 201, json: { data: doc } });
  });
  await page.route(url => url.pathname === `/api/v1/workspace/applications/${id}/stage`, route => {
    const payload = route.request().postDataJSON();
    expect(payload.stage).toBe('FULL_OFFER_ISSUED');
    expect(payload.evidenceDocumentId).toBe('new-offer');
    expect(payload.reference).toBeUndefined();
    if (failSave) { failSave = false; return route.fulfill({ status: 503, json: { message: 'Please retry saving the offer letter.' } }); }
    application = { ...application, admissionStage: payload.stage, admissionVersion: application.admissionVersion + 1, status: 'OFFER_LETTER_ISSUED', offerLetterUrl: '/offer.pdf' };
    return route.fulfill({ json: { data: application } });
  });
  await page.goto(`/applications/${id}`);
  await page.getByRole('button', { name: 'Record offer letter', exact: true }).click();
  const form = page.getByRole('region', { name: 'Action details' });
  await expect(form.getByLabel('University reference', { exact: true })).toHaveCount(0);
  await form.getByLabel('Offer letter file', { exact: true }).setInputFiles({ name: 'university-letter.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% Offer letter') });
  await form.getByRole('button', { name: 'Record offer letter', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Please retry saving');
  await expect(form.getByRole('combobox', { name: 'Uploaded offer letter', exact: true })).toHaveValue('new-offer');
  await form.getByRole('button', { name: 'Record offer letter', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Current action' })).toContainText('EMGS payment');
  expect(uploads).toBe(1);
  await page.getByRole('region', { name: 'Current action' }).screenshot({ path: testInfo.outputPath('offer-saved.png'), animations: 'disabled' });
});

test('starting EMGS needs one admin action and no attachment or reference', async ({ page, request }, testInfo) => {
  const id = 'preview-application-1';
  const original = (await (await request.get(`${apiURL}/applications/${id}`, { headers: headers() })).json()).data;
  const workspace = (await (await request.get(`${apiURL}/workspace/applications/${id}`, { headers: headers() })).json()).data;
  let application = { ...original, admissionStage: 'FULL_OFFER_ISSUED', status: 'OFFER_LETTER_ISSUED', emgsSubmission: null, emgsPercentage: 0, emgsPaymentStatus: 'FULLY_PAID' };
  await page.route(url => url.pathname === `/api/v1/applications/${id}`, route => route.fulfill({ json: { data: application } }));
  await page.route(url => url.pathname === `/api/v1/workspace/applications/${id}`, route => route.fulfill({ json: { data: { ...workspace, application } } }));
  let starts = 0;
  await page.route(url => url.pathname === `/api/v1/workspace/applications/${id}/emgs-submission`, route => {
    starts += 1;
    expect(route.request().postDataJSON()).toEqual({});
    application = { ...application, status: 'EMGS_PROCESSING', emgsSubmission: { reference: null, recordedAt: new Date().toISOString() } };
    return route.fulfill({ json: { data: application } });
  });
  await page.goto(`/applications/${id}`);
  const current = page.getByRole('region', { name: 'Current action' });
  await current.getByRole('button', { name: 'Start EMGS processing', exact: true }).click();
  await expect(current.getByRole('button', { name: 'Update EMGS progress', exact: true })).toBeVisible();
  expect(starts).toBe(1);
  await current.getByRole('button', { name: 'Update EMGS progress', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Current EMGS progress', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Notes (optional)', exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Application evidence', exact: true })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Official source', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Update Progress', exact: true })).toBeEnabled();
  await page.screenshot({ path: testInfo.outputPath('simple-emgs-update.png'), animations: 'disabled' });
});


test('admin changes can return to review, jump ahead and correct EMGS without losing saved records', async ({ page, request }, testInfo) => {
  const id = 'preview-application-1';
  const original = (await (await request.get(`${apiURL}/applications/${id}`, { headers: headers() })).json()).data;
  const workspace = (await (await request.get(`${apiURL}/workspace/applications/${id}`, { headers: headers() })).json()).data;
  let application = { ...original, workflowStage: 'COMPLETED', admissionStage: 'FULL_OFFER_ISSUED', status: 'COMPLETED', isAccepted: true, emgsSubmission: { reference: 'EMGS-KEEP' }, emgsPercentage: 100, postEvalStatus: 'ARRIVAL_COMPLETED', emgsPaymentStatus: 'FULLY_PAID', offerLetterUrl: '/offer-keep.pdf', paymentProofUrl: '/payment-keep.pdf', invoiceIssuedAt: new Date().toISOString() };
  await page.route(url => url.pathname === `/api/v1/applications/${id}`, route => route.fulfill({ json: { data: application } }));
  await page.route(url => url.pathname === `/api/v1/workspace/applications/${id}`, route => route.fulfill({ json: { data: { ...workspace, application, readiness: { missing: [], review: [] } } } }));
  let fail = true;
  const changes = [];
  await page.route(url => url.pathname === `/api/v1/workspace/applications/${id}/workflow-stage`, async route => {
    const body = route.request().postDataJSON();
    expect(body.version).toBe(application.admissionVersion);
    if (fail) { fail = false; return route.fulfill({ status: 503, json: { message: 'Please retry the status update.' } }); }
    changes.push(body.stage);
    application = { ...application, workflowStage: body.stage, admissionStage: body.stage === 'INTERNAL_REVIEW' ? 'INTERNAL_REVIEW' : 'FULL_OFFER_ISSUED', admissionVersion: application.admissionVersion + 1, status: body.stage === 'INTERNAL_REVIEW' ? 'SUBMITTED' : 'EMGS_PROCESSING' };
    return route.fulfill({ json: { data: application } });
  });
  await page.route(url => url.pathname === `/api/v1/applications/${id}/emgs`, route => {
    const body = route.request().postDataJSON();
    expect(body.percentage).toBe(5);
    application = { ...application, workflowStage: 'EMGS_PROCESSING', status: 'EMGS_PROCESSING', emgsPercentage: 5, admissionVersion: application.admissionVersion + 1 };
    return route.fulfill({ json: { data: application } });
  });
  await page.addInitScript(() => localStorage.setItem('mashroute-theme', 'dark'));
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto(`/applications/${id}`);
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  const openStatus = async () => { await page.getByRole('button', { name: 'I Want To', exact: true }).click(); await page.getByRole('menuitem', { name: 'Update status', exact: true }).click(); };
  await expect(page.getByRole('region', { name: 'Admin status control' })).toHaveCount(0);
  await openStatus();
  const control = page.getByRole('region', { name: 'Admin status control' });
  const select = control.getByRole('combobox', { name: 'Update status', exact: true });
  const update = control.getByRole('button', { name: 'Update status', exact: true });
  await expect(select).toHaveValue('COMPLETED');
  await select.selectOption('INTERNAL_REVIEW');
  await update.click();
  await expect(control.getByRole('alert')).toContainText('Please retry');
  await expect(select).toHaveValue('INTERNAL_REVIEW');
  await update.click();
  await expect(page.getByRole('region', { name: 'Current action' })).toContainText('Review & accept application');
  await page.reload();
  await openStatus();
  await expect(select).toHaveValue('INTERNAL_REVIEW');
  const saved = page.getByRole('list', { name: 'Offer and payment records' });
  await expect(saved.locator('.is-saved')).toHaveCount(4);
  await select.selectOption('EMGS_PROCESSING');
  await update.click();
  await page.getByRole('button', { name: 'I Want To', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Update EMGS progress', exact: true }).click();
  await page.getByLabel('Current EMGS progress', { exact: true }).selectOption('5');
  await page.getByRole('button', { name: 'Update Progress', exact: true }).click();
  const progress = page.getByRole('progressbar', { name: 'EMGS progress', exact: true });
  await expect(progress).toHaveAttribute('aria-valuenow', '5');
  await expect(saved.locator('.is-saved')).toHaveCount(4);
  await page.getByRole('region', { name: 'EMGS progress overview' }).screenshot({ path: testInfo.outputPath('emgs-progress.png'), animations: 'disabled' });
  await page.getByRole('region', { name: 'Application workflow', exact: true }).screenshot({ path: testInfo.outputPath('application-workflow.png'), animations: 'disabled' });
  await openStatus();
  await control.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('admin-status-control.png'), animations: 'disabled' });
  await select.selectOption('AWAITING_EVISA');
  await update.click();
  await expect(page.getByRole('region', { name: 'Current action' })).toContainText('Visa & arrival');
  await expect(page.getByText('Visa & arrival steps', { exact: true })).toBeVisible();
  expect(changes).toEqual(['INTERNAL_REVIEW', 'EMGS_PROCESSING', 'AWAITING_EVISA']);
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const role of ['staff', 'agent']) test(`${role} can follow the timeline but cannot access admin status changes`, async ({ page }) => {
  await page.goto('/applications/preview-application-1');
  await expect(page.getByRole('region', { name: 'Application workflow', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Admin status control' })).toHaveCount(0);
  await page.getByRole('button', { name: 'I Want To', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Update status', exact: true })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Update EMGS progress', exact: true })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'View payments', exact: true })).toBeVisible();
});


test('I Want To keeps actions in a keyboard accessible menu and status controls close without saving', async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('mashroute-theme', 'dark'));
  await page.goto('/applications/preview-application-1');
  const trigger = page.getByRole('button', { name: 'I Want To', exact: true });
  const controls = page.getByRole('region', { name: 'Admin status control' });
  await expect(trigger).toBeVisible();
  await expect(controls).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit application', exact: true })).toBeVisible();
  await trigger.focus();
  await page.keyboard.press('ArrowDown');
  const menu = page.getByRole('menu', { name: 'Application actions' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Update status', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.click();
  await menu.getByRole('menuitem', { name: 'Update status', exact: true }).click();
  await expect(controls.getByRole('combobox', { name: 'Update status', exact: true })).toBeFocused();
  await controls.getByRole('combobox').selectOption('EMGS_PROCESSING');
  await controls.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(controls).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.click();
  await menu.getByRole('menuitem', { name: 'Update status', exact: true }).click();
  await expect(controls.getByRole('combobox')).toHaveValue('DRAFT');
  await controls.getByRole('button', { name: 'Cancel', exact: true }).click();
  await trigger.click();
  await menu.getByRole('menuitem', { name: 'View payments', exact: true }).click();
  await expect(page).toHaveURL(/tab=payments/);
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Application sections' }).getByRole('button', { name: 'Payments', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await trigger.click();
  const bounds = await menu.boundingBox();
  const viewport = page.viewportSize();
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
  await page.screenshot({ path: testInfo.outputPath('i-want-to-menu.png'), animations: 'disabled' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
