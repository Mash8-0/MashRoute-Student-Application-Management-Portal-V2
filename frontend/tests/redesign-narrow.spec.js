// Narrow and mid-size screens: every page fits and nothing needs sideways scrolling. The phone project checks 320 px, the smallest screen the portal
// supports; the desktop project checks tablet (768 px) and a small laptop window (1024 px), where a table that needs ~900 px beside the sidebar used to
// be clipped. The page shell hides a few pixels of overflow from the document, so each page is also checked for sideways scrolling inside the shell
// and for controls past the right edge (fit-check.js). Every page also has a main landmark and a level-one heading.
import { test, expect } from '@playwright/test';
import { expectNothingClipped, signInAs } from './redesign-helpers.js';

const STUDENT = 'preview-student', APPLICATION = 'preview-application-1';
const pages = {
  guest: ['/', '/login', '/signup', '/forgot-password'],
  admin: [
    '/dashboard', '/finance', '/finance?tab=claims', '/finance?tab=student-payments', '/finance?tab=invoices', '/finance?tab=expenses', '/finance?tab=earnings', '/finance?tab=accounts', '/finance?tab=reports',
    '/students', `/students/${STUDENT}`, `/students/${STUDENT}?tab=profile`, `/students/${STUDENT}?tab=education%20and%20english`, `/students/${STUDENT}?tab=applications`, `/students/${STUDENT}?tab=documents`,
    `/students/${STUDENT}?tab=payment`, `/students/${STUDENT}?tab=communication`, `/students/${STUDENT}/edit?step=0`, `/students/${STUDENT}/edit?step=5`,
    '/applications', '/applications/new', `/applications/${APPLICATION}`,
    '/tasks', '/communications', '/agents', '/users', '/universities', '/intakes', '/analytics', '/settings', '/restore',
  ],
  super: ['/super-admin', '/super-admin/tenants', '/super-admin/approvals', '/super-admin/analytics', '/super-admin/activity', '/super-admin/tenants/new'],
  agent: ['/agent/commissions'],
};

for (const [role, paths] of Object.entries(pages)) {
  test(`every ${role} page fits the screen, with a main landmark and a heading`, async ({ page, request }, info) => {
    test.setTimeout(300000);
    const widths = info.project.name === 'phone' ? [320] : [768, 1024];
    if (role !== 'guest') await signInAs(page, request, role);
    for (const width of widths) {
      await page.setViewportSize({ width, height: width < 700 ? 640 : 900 });
      for (const path of paths) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 }).first(), `${path} at ${width}px has a level-one heading`).toBeVisible();
        expect(await page.getByRole('main').count(), `${path} has a main landmark`).toBeGreaterThan(0);
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(300); // entrance animations and web fonts settle before the page is measured
        await expectNothingClipped(page, `${path} at ${width}px`);
      }
    }
  });
}
