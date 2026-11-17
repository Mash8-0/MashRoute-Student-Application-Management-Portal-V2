import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const outDir = '/Users/user/MashRoute-Student-Application-Management-Portal-V2-main/output/screenshots/redesign';
mkdirSync(outDir, { recursive: true });

const baseUrl = 'http://127.0.0.1:5173';

const authUser = {
  id: 'user-admin-1',
  role: 'TENANT_ADMIN',
  tenantId: 'tenant-preview-1',
  firstName: 'MashRoute',
  lastName: 'Administrator',
  email: 'admin@mashroute.example',
  tenant: {
    id: 'tenant-preview-1',
    name: 'MashRoute Demo Agency',
    status: 'ACTIVE',
    logo: null,
  },
};

const studentFixture = {
  id: 'synth-student-001',
  fullName: 'Aisha Rahman (Synthetic)',
  reference: 'SAMPLE-0001',
  dateOfBirth: '2004-05-12',
  nationality: 'Bangladeshi',
  passportNumber: 'SYNTH-BD-0001',
  status: 'ACTIVE',
  createdAt: '2026-05-12T00:00:00.000Z',
  applications: [
    {
      id: 'synth-app-001',
      referenceNo: 'APP-2026-0001',
      program: 'BSc (Hons) Computer Science',
      university: 'Sample University Malaysia',
      status: 'OFFER_LETTER_ISSUED',
      intake: 'September 2026',
    },
    {
      id: 'synth-app-002',
      referenceNo: 'APP-2026-0002',
      program: 'Master of Business Administration',
      university: 'Sample University Malaysia',
      status: 'SUBMITTED',
      intake: 'January 2027',
    },
  ],
};

const attentionFixture = {
  asOf: new Date().toISOString(),
  items: [
    {
      applicationId: 'synth-app-001',
      referenceNo: 'APP-2026-0001',
      program: 'BSc (Hons) Computer Science',
      university: 'Sample University Malaysia',
      status: 'OFFER_LETTER_ISSUED',
      student: { id: 'synth-student-001', fullName: 'Aisha Rahman' },
      issues: [
        { field: 'passport', label: 'Passport copy', step: 5 },
        { field: 'academic', label: 'High school transcripts', step: 3 },
      ],
      warnings: [],
    },
  ],
};

const pipelineFixture = [
  { status: 'DRAFT', _count: { status: 3 } },
  { status: 'SUBMITTED', _count: { status: 5 } },
  { status: 'ACCEPTED', _count: { status: 2 } },
  { status: 'AWAITING_VERIFICATION', _count: { status: 4 } },
  { status: 'SENT_TO_UNIVERSITY', _count: { status: 6 } },
  { status: 'AWAITING_OFFER_LETTER', _count: { status: 3 } },
  { status: 'OFFER_LETTER_ISSUED', _count: { status: 8 } },
  { status: 'EMGS_PROCESSING', _count: { status: 4 } },
  { status: 'COMPLETED', _count: { status: 12 } },
];

const financeSnapshotFixture = {
  companyRevenue: '5000.00',
  netOperatingProfit: '4000.00',
  commissionReceivable: '2000.00',
  currency: 'MYR',
  asOf: new Date().toISOString(),
};

const financeWorkspaceFixture = {
  expenses: [
    { id: 'exp-1', category: 'Air ticket subsidy', payee: 'Malaysia Airlines', amount: '500.00', currency: 'MYR', classification: 'DIRECT', status: 'APPROVED', applicationId: 'synth-app-001' },
    { id: 'exp-2', category: 'Accommodation deposit', payee: 'Campus Living', amount: '300.00', currency: 'MYR', classification: 'DIRECT', status: 'APPROVED', applicationId: 'synth-app-001' },
    { id: 'exp-3', category: 'EMGS / visa waiver fee', payee: 'EMGS Malaysia', amount: '200.00', currency: 'MYR', classification: 'DIRECT', status: 'APPROVED', applicationId: 'synth-app-001' },
    { id: 'exp-4', category: 'Facebook ad', payee: 'Meta Platforms', amount: '850.00', currency: 'MYR', classification: 'OPERATING', status: 'APPROVED' },
    { id: 'exp-5', category: 'Office rent', payee: 'KL Sentral Property', amount: '2500.00', currency: 'MYR', classification: 'OPERATING', status: 'APPROVED' },
  ],
  components: [
    {
      id: 'comp-1',
      applicationId: 'synth-app-001',
      studentId: 'synth-student-001',
      label: 'Tuition commission 15%',
      currency: 'MYR',
      expectedAmount: '5000.00',
      unbilledAmount: '2000.00',
      receivableAmount: '5000.00',
      claimEligible: true,
      advanceReceived: '2000.00',
      expenses: '1000.00',
      netClaimable: '2000.00',
      student: { fullName: 'Aisha Rahman' },
      application: { referenceNo: 'APP-2026-0001', program: 'BSc Computer Science', university: 'Sample University Malaysia' },
    },
  ],
  claims: [
    {
      id: 'claim-1',
      claimNo: 'CLM-2026-001',
      status: 'APPROVED',
      currency: 'MYR',
      totalAmount: '2000.00',
      lines: [{ id: 'line-1', amount: '2000.00', application: { referenceNo: 'APP-2026-0001' } }],
    },
  ],
};

const financeReportFixture = {
  currencies: [
    {
      currency: 'MYR',
      companyRevenue: '5000.00',
      netOperatingProfit: '4000.00',
      totalRecognizedExpenses: '1000.00',
      operatingExpenses: '3350.00',
      directCosts: '1000.00',
      commissionReceivable: '2000.00',
      cashBalance: '4000.00',
      cashMovement: '2000.00',
      earnedUnbilled: '2000.00',
    },
  ],
  cashFlow: [
    { date: '2026-11-01', currency: 'MYR', cashIn: '2000.00', cashOut: '500.00' },
    { date: '2026-11-10', currency: 'MYR', cashIn: '2000.00', cashOut: '500.00' },
  ],
  journals: [],
};

async function setupPageRoutes(page) {
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;

    if (path.includes('/auth/me')) {
      return route.fulfill({ json: { success: true, data: authUser } });
    }
    if (path.includes('/auth/status')) {
      return route.fulfill({ json: { success: true, data: { status: 'ACTIVE' } } });
    }
    if (path.includes('/analytics/finance-snapshot')) {
      return route.fulfill({ json: { success: true, data: financeSnapshotFixture } });
    }
    if (path.includes('/analytics/pipeline')) {
      return route.fulfill({ json: { success: true, data: pipelineFixture } });
    }
    if (path.includes('/analytics/attention')) {
      return route.fulfill({ json: { success: true, data: attentionFixture } });
    }
    if (path.includes('/analytics/deadlines')) {
      return route.fulfill({ json: { success: true, data: { deadlines: [] } } });
    }
    if (path.includes('/finance/ledger/workspace')) {
      return route.fulfill({ json: { success: true, data: financeWorkspaceFixture } });
    }
    if (path.includes('/finance/ledger/report')) {
      return route.fulfill({ json: { success: true, data: financeReportFixture } });
    }
    if (path.includes('/finance/ledger/permissions')) {
      return route.fulfill({ json: { success: true, data: ['READ', 'RECORD', 'APPROVE', 'PAY', 'REVERSE'] } });
    }
    if (path.includes('/students/synth-student-001')) {
      return route.fulfill({ json: { success: true, data: studentFixture } });
    }
    if (path.includes('/students')) {
      return route.fulfill({ json: { success: true, data: [studentFixture], pagination: { total: 1 } } });
    }
    if (path.includes('/applications/synth-app-001')) {
      return route.fulfill({ json: { success: true, data: { ...studentFixture.applications[0], student: studentFixture } } });
    }
    if (path.includes('/applications')) {
      return route.fulfill({ json: { success: true, data: studentFixture.applications.map(a => ({ ...a, student: studentFixture })), pagination: { total: 2 } } });
    }
    if (path.includes('/tenants/me')) {
      return route.fulfill({ json: { success: true, data: authUser.tenant } });
    }
    if (path.includes('/universities')) {
      return route.fulfill({ json: { success: true, data: [{ id: 'uni-1', name: 'Sample University Malaysia', country: 'Malaysia' }] } });
    }
    return route.fulfill({ json: { success: true, data: [] } });
  });
}

const targets = [
  { name: '01-home', url: '/' },
  { name: '02-login', url: '/login' },
  { name: '03-dashboard', url: '/dashboard', auth: true },
  { name: '04-finance', url: '/finance', auth: true },
  { name: '05-student-profile', url: '/students/synth-student-001', auth: true },
  { name: '06-applications-list', url: '/applications', auth: true },
  { name: '07-application-detail', url: '/applications/synth-app-001', auth: true },
];

const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 360, height: 740, isMobile: true },
];

const themes = ['light', 'dark'];

async function capture() {
  const browser = await chromium.launch();
  console.log('Capturing screenshots for MashRoute redesign...');

  for (const theme of themes) {
    for (const vp of viewports) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile || false,
        hasTouch: vp.isMobile || false,
      });

      for (const target of targets) {
        const page = await context.newPage();
        await setupPageRoutes(page);

        await page.addInitScript(({ auth, user, themeName }) => {
          localStorage.setItem('mashroute-theme', themeName);
          if (auth) {
            localStorage.setItem(
              'mashroute-auth',
              JSON.stringify({
                state: { user, accessToken: 'preview-token', isAuthenticated: true },
                version: 0,
              })
            );
          } else {
            localStorage.removeItem('mashroute-auth');
          }
        }, { auth: target.auth, user: authUser, themeName: theme });

        try {
          await page.goto(`${baseUrl}${target.url}`, { waitUntil: 'networkidle' });
          await page.waitForTimeout(600); // allow transitions to stabilize

          const filename = `${target.name}-${vp.name}-${theme}.png`;
          const filePath = path.join(outDir, filename);
          await page.screenshot({ path: filePath, fullPage: false });
          console.log(`✓ Captured: ${filename}`);
        } catch (e) {
          console.error(`✗ Error on ${target.name}-${vp.name}-${theme}: ${e.message}`);
        } finally {
          await page.close();
        }
      }
      await context.close();
    }
  }

  await browser.close();
  console.log('All screenshots captured successfully in:', outDir);
}

capture().catch((e) => {
  console.error(e);
  process.exit(1);
});
