// Student profile: a person's record. Uses the synthetic student with a long Bangla name and two applications
// (backend/scripts/seed-review-student.js) in the disposable local tenant.
import { test, expect } from '@playwright/test';
import { apiURL, expectNoHorizontalScroll, expectNothingClipped, signInAs } from './redesign-helpers.js';

async function fixture(request, auth) {
  const headers = { Authorization: `Bearer ${auth.accessToken}` };
  const students = (await (await request.get(`${apiURL}/students?limit=100`, { headers })).json()).data;
  const student = students.find((row) => row.fullName.includes('(Synthetic review)'));
  test.skip(!student, 'Run backend/scripts/seed-review-student.js to create the synthetic Bangla-name student');
  const applications = (await (await request.get(`${apiURL}/applications?studentId=${student.id}&limit=50`, { headers })).json()).data;
  return { student, applications, headers };
}

test('identity header: a long Bangla name wraps, nothing is clipped, every action is reachable', async ({ page, request }) => {
  const auth = await signInAs(page, request, 'admin');
  const { student } = await fixture(request, auth);
  await page.goto(`/students/${student.id}`);
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText(student.fullName);
  const viewport = page.viewportSize();
  const box = await heading.boundingBox();
  expect(box.x + box.width, 'the name stays inside the screen').toBeLessThanOrEqual(viewport.width);
  for (const name of ['New application', 'Edit profile', 'Delete']) {
    const control = page.getByRole(name === 'Delete' ? 'button' : 'link', { name, exact: true });
    await expect(control, name).toBeVisible();
    const controlBox = await control.boundingBox();
    expect(controlBox.x + controlBox.width, `${name} is on screen`).toBeLessThanOrEqual(viewport.width);
    expect(controlBox.height, `${name} is a comfortable touch target`).toBeGreaterThanOrEqual(31.5); // 32 px, allowing for sub-pixel rounding
  }
  await expect(page.getByText('Direct / walk-in')).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test('sections: tabs on wide screens, a labelled list on a phone, each one an address that survives reload', async ({ page, request }, info) => {
  const auth = await signInAs(page, request, 'admin');
  const { student } = await fixture(request, auth);
  await page.goto(`/students/${student.id}`);
  if (info.project.name === 'phone') {
    const select = page.getByRole('combobox', { name: 'Student sections' });
    await expect(select).toBeVisible();
    expect(await select.locator('option').count(), 'every section is listed').toBe(8);
    await select.selectOption('documents');
  } else {
    const nav = page.getByRole('navigation', { name: 'Student sections' });
    await expect(nav.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
    await nav.getByRole('link', { name: /^Documents/ }).click();
  }
  await expect(page).toHaveURL(/tab=documents/);
  await page.reload();
  await expect(page).toHaveURL(/tab=documents/);
  await expect(page.getByRole('heading', { name: 'Passport Information Page' })).toBeVisible();
  await page.goto(`/students/${student.id}?tab=not-a-section`);
  await expect(page.getByTestId('profile-completion')).toBeVisible();
});

test('overview: each missing item links to the exact field, the section opens and focus lands on it', async ({ page, request }) => {
  const auth = await signInAs(page, request, 'admin');
  const { student } = await fixture(request, auth);
  await page.goto(`/students/${student.id}`);
  const completion = page.getByTestId('profile-completion');
  await expect(completion.getByRole('progressbar', { name: 'Profile completion' })).toHaveAttribute('aria-valuenow', /\d+/);
  const passport = completion.getByRole('link', { name: /Upload Passport Information Page/ });
  await expect(passport).toHaveAttribute('href', `/students/${student.id}/edit?step=5&focus=documents.PASSPORT`);
  await passport.click();
  await expect(page).toHaveURL(new RegExp(`/students/${student.id}/edit`));
  await expect(page.getByRole('heading', { level: 2, name: 'Documents & Review' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Profile steps' }).getByRole('button', { name: /Step 6/ })).toHaveAttribute('aria-current', 'step');
  const section = page.locator('[id="documents.PASSPORT"]');
  await expect(section).toBeFocused();
  await expect(page.getByRole('region', { name: 'Passport Information Page' }), 'the focused section is announced by its heading').toBeFocused();
  await expect.poll(() => new URL(page.url()).searchParams.get('focus'), 'a used deep link is not left in the address').toBeNull();
  expect(new URL(page.url()).searchParams.get('step')).toBe('5');
  await page.reload();
  await expect(page.getByRole('heading', { level: 2, name: 'Documents & Review' })).toBeVisible();
});

test('two applications keep separate payments, and the page says which one is shown', async ({ page, request }) => {
  const auth = await signInAs(page, request, 'admin');
  const { student, applications } = await fixture(request, auth);
  test.skip(applications.length < 2, 'The student needs two applications');
  await page.goto(`/students/${student.id}?tab=payment`);
  const scope = page.getByTestId('payment-scope');
  await expect(scope).toContainText('Payments for');
  const first = await scope.textContent();
  const select = page.getByLabel('Application', { exact: true });
  const other = applications.find((row) => !first.includes(row.referenceNo));
  await select.selectOption(other.id);
  await expect(scope).toContainText(other.referenceNo);
  expect(new URL(page.url()).searchParams.get('tuitionApp')).toBe(other.id);
  await expect(page.getByText('Other applications for this student have their own payments.')).toBeVisible();
});

test('deleting a student asks first, names them, returns focus on Escape, and works', async ({ page, request }) => {
  const auth = await signInAs(page, request, 'admin');
  const headers = { Authorization: `Bearer ${auth.accessToken}` };
  const created = (await (await request.post(`${apiURL}/students`, { headers, data: { fullName: `Delete check ${Date.now()} (Synthetic)`, sourceType: 'DIRECT_STUDENT', creationKey: `delete-check-${Date.now()}` } })).json()).data;
  await page.goto(`/students/${created.id}`);
  const trigger = page.getByRole('button', { name: 'Delete', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: new RegExp(`Delete ${created.fullName.replace(/[()]/g, '\\$&')}\\?`) });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('An administrator can restore them later');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger, 'focus returns to the control that opened the dialog').toBeFocused();
  await trigger.click();
  await page.getByRole('button', { name: 'Delete student', exact: true }).click();
  await expect(page).toHaveURL(/\/students$/);
  const deleted = (await (await request.get(`${apiURL}/students/deleted?limit=100`, { headers })).json()).data;
  expect(deleted.some((row) => row.id === created.id), 'a deleted student appears under Restore, as the dialog promised').toBe(true);
  // A student with retained history cannot be purged (the API says so), so the throwaway stays archived in the disposable database.
  const purge = await request.delete(`${apiURL}/students/${created.id}/permanent`, { headers });
  expect(purge.status(), 'retained history keeps a deleted student archived').toBe(409);
});

test('an unknown or forbidden student explains itself instead of bouncing the person away', async ({ page, request }) => {
  await signInAs(page, request, 'admin');
  await page.goto('/students/does-not-exist');
  await expect(page.getByRole('alert')).toContainText('could not be found');
  await expect(page.getByRole('link', { name: 'Back to all students' })).toBeVisible();
  await expect(page).toHaveURL(/\/students\/does-not-exist/);
});

// Regression: the Profile and Documents tabs reuse the profile form's components, whose stylesheet used to be imported only by the edit form and
// the application workspace. Opening a student's record directly therefore showed them unstyled (upload cards as bare text with native file inputs).
test('Profile and Documents tabs are styled when the record is opened directly, with no other route visited first', async ({ page, request }) => {
  await signInAs(page, request, 'admin');
  await page.goto('/students/preview-student?tab=documents');
  const card = page.locator('.profile-upload-card').first();
  await expect(card).toBeVisible();
  await expect(card, 'the profile stylesheet is loaded for this route').toHaveCSS('border-top-width', '1px');
  await expect(page.getByText('Your document checklist')).toBeVisible();
  await expectNothingClipped(page, 'documents');
  await page.goto('/students/preview-student?tab=profile');
  const review = page.locator('.profile-review-section').first();
  await expect(review).toBeVisible();
  await expect(review).toHaveCSS('border-top-width', '1px');
  await expectNothingClipped(page, 'profile');
});
