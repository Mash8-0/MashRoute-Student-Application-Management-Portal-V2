import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const password = 'Synthetic!2026';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a9sAAAAASUVORK5CYII=', 'base64');
const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n');

async function reachPasswordStep(page, tag) {
  await page.goto('/signup');
  await page.locator('input[name="companyName"]').fill(`Synthetic signup ${tag}`);
  await page.locator('input[name="companyEmail"]').fill(`company-${tag}@signup.example.invalid`);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('input[name="contactPersonName"]')).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByLabel('Upload verification document').setInputFiles({ name: 'synthetic-verification.pdf', mimeType: 'application/pdf', buffer: pdf });
  await expect(page.getByLabel('Upload logo')).toHaveAttribute('accept', 'image/png,image/jpeg,image/webp');
  await page.getByLabel('Upload logo').setInputFiles({ name: 'synthetic-logo.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByAltText('Logo preview')).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.locator('input[name="ownerFullName"]').fill('Synthetic Signup Owner');
  await page.locator('input[name="ownerEmail"]').fill(`owner-${tag}@signup.example.invalid`);
}

test('signup validates the server password policy before the review step', async ({ page }) => {
  let submissions = 0;
  page.on('request', request => { if (request.url().endsWith('/register-company') && request.method() === 'POST') submissions++; });
  await reachPasswordStep(page, randomUUID());
  for (const weak of ['longenough', 'lowercase1!', 'UPPERCASE1!', 'MixedCase!', 'MixedCase1#']) {
    await page.locator('input[name="ownerPassword"]').fill(weak);
    await page.locator('input[name="confirmPassword"]').fill(weak);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByText('Use at least 8 characters with uppercase, lowercase, a number, and one of @$!%*?&.', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Review & submit' })).toHaveCount(0);
  }
  expect(submissions).toBe(0);
  await page.locator('input[name="ownerPassword"]').fill(password);
  await page.locator('input[name="confirmPassword"]').fill(password);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Review & submit' })).toBeVisible();
  expect(submissions).toBe(0);
});

test('public signup sends both files to the real API and finishes pending approval', async ({ page }, testInfo) => {
  const tag = randomUUID();
  // Chromium omits file-backed multipart bodies from postDataBuffer. Observe
  // only file metadata at send time while allowing the real request unchanged.
  await page.addInitScript(() => {
    const send = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function (body) {
      if (body instanceof FormData) window.signupUploadedFiles = [...body.entries()]
        .filter(([, value]) => value instanceof File)
        .map(([field, file]) => ({ field, name: file.name, size: file.size, type: file.type }));
      return send.call(this, body);
    };
  });
  await reachPasswordStep(page, tag);
  await page.locator('input[name="ownerPassword"]').fill(password);
  await page.locator('input[name="confirmPassword"]').fill(password);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Review & submit' })).toBeVisible();
  await expect(page.getByText('synthetic-verification.pdf', { exact: true })).toBeVisible();
  await expect(page.getByText('synthetic-logo.png', { exact: true })).toBeVisible();
  const responsePromise = page.waitForResponse(response => response.url().endsWith('/register-company') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Submit for approval', exact: true }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(201);
  expect(response.request().headers()['content-type']).toContain('multipart/form-data; boundary=');
  expect(await page.evaluate(() => window.signupUploadedFiles)).toEqual([
    { field: 'verificationDoc', name: 'synthetic-verification.pdf', size: pdf.length, type: 'application/pdf' },
    { field: 'logo', name: 'synthetic-logo.png', size: png.length, type: 'image/png' },
  ]);
  const result = await response.json();
  expect(result.data.tenant.status).toBe('PENDING');
  expect(result.data.tenant.name).toBe(`Synthetic signup ${tag}`);
  await expect(page.getByRole('heading', { name: 'Request submitted successfully' })).toBeVisible();
  await expect(page.getByText(/Please wait for Super Admin approval/)).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('signup-pending-approval.png'), animations: 'disabled' });
});
