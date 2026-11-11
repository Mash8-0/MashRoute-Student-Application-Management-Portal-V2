import { test, expect } from '@playwright/test';
import { authStoreUrl, setAuthInPage } from './auth-swap.js';

const user = (role = 'TENANT_ADMIN', tenantId = 'synthetic-tenant') => ({ id: `synthetic-${role}`, role, tenantId, firstName: 'Review', lastName: role, email: 'review@example.invalid', tenant: { id: tenantId, name: 'Synthetic review', status: 'ACTIVE' } });
const json = (route, data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(status < 400 ? { success: true, data } : { success: false, message: data }) });
const workspace = () => ({ asOf: '2026-11-11T00:00:00.000Z', accounts: [], contracts: [], components: [], claims: [], receipts: [], expenses: [], templates: [], exceptions: [], applications: [], universities: [], readyToClaim: [], needsAttention: { overdueClaims: [], pendingApprovals: [], unmatchedPayments: [] }, controls: { policy: { thresholds: { MYR: null, BDT: null }, version: 0 }, locks: [], approvals: [], permissions: ['READ', 'RECORD', 'APPROVE', 'PAY', 'REVERSE', 'CONFIGURE'], grants: [] } });
const report = (currency, amount = '1234.00') => ({ basis: 'Synthetic journal fixture', currencies: [{ currency, companyRevenue: amount, netOperatingProfit: amount, operatingExpenses: '0.00', directCosts: '0.00', totalRecognizedExpenses: '0.00', commissionReceivable: '0.00', overdueCommissionReceivable: '0.00' }], profitByApplication: [], aging: [], journals: [] });
async function signedIn(page, role = 'TENANT_ADMIN') {
  await page.addInitScript(value => {
    if (!sessionStorage.getItem('review-session-seeded')) {
      localStorage.setItem('mashroute-auth', JSON.stringify({ state: { user: value, accessToken: 'synthetic-old', isAuthenticated: true }, version: 0 }));
      sessionStorage.setItem('review-session-seeded', '1');
    }
  }, user(role));
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/ledger/workspace')) return json(route, workspace());
    if (path.endsWith('/ledger/permissions')) return json(route, []);
    if (path.endsWith('/ledger/report')) return json(route, report(new URL(route.request().url()).searchParams.get('currency')));
    if (path.endsWith('/finance/overview') || path.endsWith('/finance/mine')) return json(route, { currencies: [], rows: [], total: 0 });
    if (path.endsWith('/tenants/me')) return json(route, { settings: {} });
    return json(route, []);
  });
}

async function mountComponent(page, modulePath, props) {
  await page.route('**/review-fixture', route => route.fulfill({ contentType: 'text/html', body: `<div id="fixture"></div><script type="module">import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;const {default: React} = await import('/node_modules/.vite/deps/react.js');const {default: ReactDOM} = await import('/node_modules/.vite/deps/react-dom_client.js');const {default: Component} = await import('/src/components/${modulePath}.jsx');await import('/src/index.css');ReactDOM.createRoot(document.getElementById('fixture')).render(React.createElement(Component,${JSON.stringify(props)}));</script>` }));
  await page.goto('/review-fixture');
}

for (const role of ['SUPER_ADMIN', 'TENANT_ADMIN', 'STAFF', 'REGISTERED_AGENT']) {
  test(`${role}: shared settings URL works directly, after reload and via sidebar; restore respects role`, async ({ page }, info) => {
    await signedIn(page, role);
    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
    if (info.project.name === 'mobile') await page.getByRole('button', { name: 'Open navigation' }).click();
    await page.getByRole('link', { name: role === 'REGISTERED_AGENT' ? 'My Profile' : 'Settings', exact: true }).filter({ visible: true }).click();
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
    if (['SUPER_ADMIN', 'TENANT_ADMIN'].includes(role)) {
      if (info.project.name === 'mobile') await page.keyboard.press('Escape');
      if (info.project.name === 'mobile') await page.getByRole('button', { name: 'Open navigation' }).click();
      await page.getByRole('link', { name: 'Restore', exact: true }).filter({ visible: true }).click();
      await expect(page.getByRole('heading', { name: 'Restore', exact: true })).toBeVisible();
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Restore', exact: true })).toBeVisible();
    } else {
      await page.goto('/restore');
      await expect(page.getByRole('heading', { name: '403 — Unauthorized' })).toBeVisible();
    }
  });
}

test('invalid sign-in preserves the original error without requesting refresh', async ({ page }) => {
  let refreshes = 0;
  await page.route('**/api/v1/auth/login', route => json(route, 'Incorrect email or password — synthetic check', 401));
  await page.route('**/api/v1/auth/refresh', route => { refreshes++; return json(route, 'No session', 401); });
  await page.goto('/login');
  await page.getByPlaceholder('you@company.com').fill('review@example.invalid');
  await page.locator('input[name="password"]').fill('incorrect');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('Incorrect email or password — synthetic check', { exact: true })).toBeVisible();
  expect(refreshes).toBe(0);
  await expect(page).toHaveURL(/\/login$/);
});

test('expired authenticated requests share one refresh and queued retries stop after one attempt', async ({ page }) => {
  await signedIn(page);
  let refreshes = 0;
  await page.route('**/api/v1/auth/refresh', async route => {
    refreshes++;
    await new Promise(resolve => setTimeout(resolve, 100));
    await json(route, { accessToken: 'synthetic-new' });
  });
  await page.route('**/api/v1/review-session-*', route => json(route, route.request().headers().authorization === 'Bearer synthetic-new' ? 'retried only once' : 'expired', 401));
  await page.goto('/settings');
  const statuses = await page.evaluate(async () => {
    const { default: api } = await import('/src/api/axios.js');
    return Promise.all([1, 2, 3].map(n => api.get(`/review-session-${n}`).catch(error => error.response.status)));
  });
  expect(statuses).toEqual([401, 401, 401]);
  expect(refreshes).toBe(1);
});

test('failed refresh clears the session and returns to sign-in', async ({ page }) => {
  await signedIn(page);
  await page.route('**/api/v1/auth/refresh', route => json(route, 'Expired refresh', 401));
  await page.route('**/api/v1/review-expired', route => json(route, 'Expired token', 401));
  await page.goto('/settings');
  await page.evaluate(async () => {
    const { default: api } = await import('/src/api/axios.js');
    api.get('/review-expired').catch(() => {});
  });
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('mashroute-auth')).state.isAuthenticated)).toBe(false);
});

test('initial diagnostics failure shows an error and a working retry', async ({ page }) => {
  await signedIn(page);
  let attempts = 0;
  const provider = { configured: {}, connectivity: { status: 'NOT_CHECKED', message: 'Synthetic fixture', lastSuccessfulAt: null } };
  await page.route('**/api/v1/integrations', route => ++attempts === 1 ? json(route, 'Synthetic diagnostics outage', 503) : json(route, { platformOperator: false, resend: { ...provider, outboundEnabled: false, workerEnabled: false, channelMode: 'PORTAL', replyToPolicy: 'TENANT_ADMIN' }, drive: { ...provider, storage: [] } }));
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Email & storage', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Synthetic diagnostics outage');
  await expect(page.getByText('Checking integration settings…')).not.toBeVisible();
  await page.getByRole('button', { name: 'Retry diagnostics' }).click();
  await expect(page.getByRole('heading', { name: 'Email & private storage' })).toBeVisible();
  expect(attempts).toBe(2);
});

test('finance hides other-filter figures, rejects slow responses, preserves same-filter refresh, and isolates tenants', async ({ page }) => {
  await signedIn(page);
  await page.goto('/finance');
  const revenue = page.getByTestId('finance-summary-companyRevenue');
  await expect(revenue.getByTestId('summary-amount')).toHaveText('1,234.00');
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/api/v1/finance/ledger/report?**', async route => {
    const currency = new URL(route.request().url()).searchParams.get('currency');
    if (currency === 'BDT') await gate;
    await json(route, report(currency, currency === 'BDT' ? '9999.00' : '4321.00')).catch(() => {});
  });
  await page.getByLabel('Currency', { exact: true }).selectOption('BDT');
  await expect(revenue.getByTestId('summary-amount'), 'no figure is shown while another selection loads').toHaveCount(0);
  await expect(revenue).not.toContainText('1,234');
  await page.getByLabel('Currency', { exact: true }).selectOption('MYR');
  await expect(revenue.getByTestId('summary-amount')).toHaveText('4,321.00');
  release();
  await expect(revenue).not.toContainText('9,999');
  let refreshRelease;
  const refreshGate = new Promise(resolve => { refreshRelease = resolve; });
  await page.route('**/api/v1/finance/ledger/report?**', async route => { await refreshGate; await json(route, report('MYR', '5678.00')).catch(() => {}); });
  await page.getByRole('button', { name: 'Refresh balances' }).click();
  await expect(revenue.getByTestId('summary-amount')).toHaveText('4,321.00');
  refreshRelease();
  await expect(revenue.getByTestId('summary-amount')).toHaveText('5,678.00');
  let tenantRelease;
  const tenantGate = new Promise(resolve => { tenantRelease = resolve; });
  await page.route('**/api/v1/finance/ledger/workspace', async route => { await tenantGate; await json(route, workspace()).catch(() => {}); });
  await setAuthInPage(page, user('TENANT_ADMIN', 'other-synthetic-tenant'), 'other-token');
  await expect(page.getByText('5,678.00', { exact: true })).not.toBeVisible();
  tenantRelease();
});

for (const component of ['FinanceMovements', 'EntitlementsPanel', 'StudentCommunication']) {
  test(`${component}: evidence uses student route with loading, retry, empty and success states`, async ({ page }) => {
    await signedIn(page);
    await page.route('**/api/v1/applications?**', route => json(route, [{ id: 'app-1', studentId: 'student-1', referenceNo: 'REVIEW-1', student: { fullName: 'Synthetic Student' } }]));
    await page.route('**/api/v1/communications/students/student-1', route => json(route, { consents: [], history: [] }));
    let attempts = 0, release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route('**/api/v1/documents/student/student-1', async route => { attempts++; if (attempts === 1) { await gate; return json(route, 'Synthetic evidence outage', 503); } return json(route, attempts === 2 ? [] : [{ id: 'doc-1', originalName: 'Private consent.pdf', isActive: true }]); });
    await mountComponent(page, `workspace/${component}`, { studentId: 'student-1' });
    if (component !== 'StudentCommunication') {
      await page.locator('summary').first().click();
      await page.getByRole('combobox').filter({ has: page.getByRole('option', { name: 'Synthetic Student · REVIEW-1' }) }).selectOption('app-1');
    }
    await expect(page.getByText('Loading evidence…')).toBeVisible();
    release();
    await expect(page.getByRole('alert')).toContainText('Synthetic evidence outage');
    await page.getByRole('button', { name: 'Retry evidence' }).click();
    await expect(page.getByText('No student evidence is available yet.')).toBeVisible();
    await page.reload();
    if (component !== 'StudentCommunication') {
      await page.locator('summary').first().click();
      await page.getByRole('combobox').filter({ has: page.getByRole('option', { name: 'Synthetic Student · REVIEW-1' }) }).selectOption('app-1');
    }
    await expect(page.getByRole('option', { name: 'Private consent.pdf' })).toHaveCount(1);
    expect(attempts).toBe(3);
  });
}

test('claim queue permits later installments and cancelled replacements and clears selections when currency changes', async ({ page }) => {
  await signedIn(page);
  const data = workspace();
  data.applications = [{ id: 'application-1', referenceNo: 'CLAIM-REVIEW' }];
  data.universities = [{ id: 'university-1', name: 'Synthetic Claim University' }];
  data.components = [{ id: 'component-1', universityId: 'university-1', applicationId: 'application-1', currency: 'MYR', label: 'Registration commission', claimEligible: true, unbilledAmount: '2000.00', snapshot: { version: 1, term: { settlementMethod: 'CLAIM' } }, recognitionState: 'EARNED' }];
  data.claims = [{ id: 'prior-claim', status: 'APPROVED', lines: [{ componentId: 'component-1' }] }, { id: 'cancelled-claim', status: 'CANCELLED', lines: [{ componentId: 'component-1' }] }];
  data.readyToClaim = [{ componentId: 'component-1', applicationId: 'application-1', applicationReference: 'CLAIM-REVIEW', universityId: 'university-1', universityName: 'Synthetic Claim University', componentLabel: 'Registration commission', currency: 'MYR', amount: '2000.00', reason: 'Registration verified', nextAction: 'CREATE_CLAIM', timeline: [] }];
  await page.route('**/api/v1/finance/ledger/workspace', route => json(route, data));
  await page.goto('/finance');
  const queue = page.getByRole('region', { name: 'Commissions ready to claim' });
  await expect(queue).toContainText('MYR 2,000.00');
  await queue.getByRole('button', { name: /^Show history for/ }).click();
  await expect(queue).toContainText('Registration verified');
  await expect(queue.getByRole('link', { name: 'CLAIM-REVIEW' })).toHaveAttribute('href', '/applications/application-1');
  await queue.getByRole('button', { name: 'Create university claim' }).click();
  await expect(page.getByRole('dialog').getByRole('checkbox')).toBeChecked();
  const currency = page.getByRole('dialog').getByRole('combobox').filter({ has: page.getByRole('option', { name: 'BDT', exact: true }) });
  await currency.selectOption('BDT');
  await expect(page.getByRole('dialog').getByRole('checkbox')).toHaveCount(0);
  await currency.selectOption('MYR');
  await expect(page.getByRole('dialog').getByRole('checkbox')).not.toBeChecked();
  await page.keyboard.press('Escape');
});

test('threshold rejection submits the exact expense action for second approval without posting twice', async ({ page }) => {
  await signedIn(page);
  const data = workspace();
  data.expenses = [{ id: 'expense-1', category: 'Administration', payee: 'Synthetic supplier', currency: 'MYR', amount: '500.00', status: 'DRAFT', classification: 'OPERATING' }];
  await page.route('**/api/v1/finance/ledger/workspace', route => json(route, data));
  let attempts = 0, submitted;
  await page.route('**/api/v1/finance/ledger/actions/APPROVE_EXPENSE', route => { attempts++; return json(route, 'Second approval required; submit this action for review', 409); });
  await page.route('**/api/v1/finance/ledger/actions/REQUEST_APPROVAL', route => { submitted = route.request().postDataJSON(); return json(route, { id: 'approval-1', revision: 1 }); });
  await page.goto('/finance');
  await page.getByRole('navigation', { name: 'Finance sections' }).getByRole('link', { name: 'Expenses', exact: true }).click();
  await page.getByRole('button', { name: 'Approve expense', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Reference', { exact: true }).fill('SYNTHETIC-REVIEW');
  await dialog.getByLabel('Reason', { exact: true }).fill('Supplier invoice verified');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Second approval required');
  await dialog.getByRole('button', { name: 'Submit for second approval' }).click();
  await expect(dialog).not.toBeVisible();
  expect(attempts).toBe(1);
  expect(submitted.kind).toBe('APPROVE_EXPENSE');
  expect(submitted.payload.expenseId).toBe('expense-1');
  expect(submitted.payload.reason).toBe('Supplier invoice verified');
  await expect(page.getByRole('status')).toContainText('No financial posting has been made.');
});

test('finance approvals preserve revision and configuration posts currency thresholds with explicit nulls', async ({ page }) => {
  await signedIn(page);
  const data = workspace();
  data.controls.approvals = [{ id: 'approval-1', kind: 'PAY_EXPENSE', revision: 3, status: 'PENDING', createdAt: '2026-11-01T00:00:00Z', requestedById: 'different-authorized-user', payload: { amount: '200.00', currency: 'MYR', reason: 'Approved supplier invoice', dueDate: '2020-01-01' } }];
  data.needsAttention.pendingApprovals = data.controls.approvals;
  await page.route('**/api/v1/finance/ledger/workspace', route => json(route, data));
  let approval, policy;
  await page.route('**/api/v1/finance/ledger/actions/APPROVE_REQUEST', route => { approval = route.request().postDataJSON(); return json(route, { status: 'EXECUTED' }); });
  await page.route('**/api/v1/finance/ledger/actions/CONFIGURE_POLICY', route => { policy = route.request().postDataJSON(); return json(route, { version: 1 }); });
  await page.goto('/finance');
  await page.getByRole('region', { name: 'Needs attention', exact: true }).getByRole('button', { name: 'Pending approvals', exact: true }).click();
  await expect(page.getByText('Overdue obligation — approval is still pending')).toBeVisible();
  await page.getByRole('button', { name: 'Review and approve' }).click();
  await expect(page.getByRole('dialog')).toContainText('Revision 3');
  await page.getByRole('button', { name: 'Approve and post', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  expect(approval.approvalId).toBe('approval-1');
  expect(approval.revision).toBe(3);
  await page.getByRole('navigation', { name: 'Finance sections' }).getByRole('link', { name: 'Accounts/reconciliation', exact: true }).click();
  await page.getByRole('button', { name: 'Configure second approval', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/MYR threshold/).fill('1000.00');
  await dialog.getByLabel('Reason', { exact: true }).fill('Synthetic control policy');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  expect(policy).toEqual({ expectedVersion: 0, reason: 'Synthetic control policy', thresholds: { MYR: '1000.00', BDT: null } });
});

test('explicitly delegated staff see permitted company work and retain personal earnings', async ({ page }) => {
  await signedIn(page, 'STAFF');
  await page.route('**/api/v1/finance/ledger/permissions', route => json(route, ['READ']));
  const data = workspace();
  data.controls.permissions = ['READ'];
  await page.route('**/api/v1/finance/ledger/workspace', route => json(route, data));
  await page.goto('/finance');
  await page.getByRole('navigation', { name: 'Finance sections' }).getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(page.getByText('Earned revenue', { exact: true })).toBeVisible();
  await page.getByRole('navigation', { name: 'Finance sections' }).getByRole('link', { name: 'University commissions/claims', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Add contract version', exact: true })).not.toBeVisible();
  await page.getByRole('navigation', { name: 'Finance sections' }).getByRole('link', { name: 'My earnings', exact: true }).click();
  await expect(page.getByText('No earnings recorded yet', { exact: true })).toBeVisible();
});

test('source entitlement review submission reconciles a lost response and leaves the earning unapproved', async ({ page }) => {
  await signedIn(page);
  await page.route('**/api/v1/finance/entitlements', route => json(route, [{ id: 'earning-1', recipientType: 'AGENT', amount: '1500.00', currency: 'MYR', status: 'ELIGIBLE', eligibilityMilestone: 'OFFER_ACCEPTED' }]));
  await page.route('**/api/v1/finance/entitlements/earning-1', route => json(route, 'Second approval required; submit this action for review', 409));
  let submitted, posts = 0;
  await page.route('**/api/v1/finance/ledger/actions/REQUEST_APPROVAL', route => { posts++; submitted = route.request().postDataJSON(); return route.abort('timedout'); });
  await page.route('**/api/v1/finance/ledger/operations/**', route => json(route, { status: 'COMMITTED', kind: 'REQUEST_APPROVAL', result: { id: 'pending-earning-review' } }));
  await page.goto('/finance');
  await page.getByRole('navigation', { name: 'Finance sections' }).getByRole('link', { name: 'Agent/staff earnings', exact: true }).click();
  await page.getByRole('button', { name: 'APPROVED', exact: true }).click();
  const reasonDialog = page.getByRole('dialog', { name: 'Record this change' });
  await reasonDialog.getByLabel('Reason or evidence').fill('Verified commission calculation');
  await reasonDialog.getByRole('button', { name: 'Record', exact: true }).click();
  const review = page.getByRole('region', { name: 'Second approval required' });
  await review.getByRole('button', { name: 'Submit for second approval' }).click();
  await expect(review.getByRole('alert')).toContainText('Submission is unconfirmed');
  await review.getByRole('button', { name: 'Check approval submission' }).click();
  await expect(review.getByRole('heading', { name: 'Approval request submitted' })).toBeVisible();
  await expect(review).toContainText('has not changed');
  expect(posts).toBe(1);
  expect(submitted).toEqual({ kind: 'CHANGE_ENTITLEMENT', payload: { entitlementId: 'earning-1', recipientType: 'AGENT', status: 'APPROVED', reason: 'Verified commission calculation' } });
  await expect(page.getByText('ELIGIBLE · OFFER_ACCEPTED')).toBeVisible();
});

for (const paymentType of ['EMGS_TRANSACTION', 'SECTION_TRANSACTION']) {
  test(`${paymentType}: a blocked reversal offers a pending source review without changing the payment`, async ({ page }) => {
    await signedIn(page);
    const transaction = { id: 'payment-1', amount: '1000.00', currency: 'MYR', status: 'VERIFIED', paymentDate: '2026-11-01T00:00:00Z' };
    const application = { id: 'app-1', referenceNo: 'SOURCE-REVIEW', university: { name: 'Synthetic University' } };
    const section = { id: 'section-1', sectionType: 'INITIAL_UNIVERSITY', currency: 'MYR', status: 'FULLY_PAID', lines: [], totals: { totalPayable: '1000.00', verifiedPaid: '1000.00', outstanding: '0.00' }, dueDate: '2026-12-01', transactions: [transaction] };
    const prefix = paymentType === 'EMGS_TRANSACTION' ? 'emgs-payments' : 'student-payments';
    await page.route(`**/api/v1/${prefix}/applications/app-1`, route => json(route, paymentType === 'EMGS_TRANSACTION' ? { application, fees: [], totals: [], transactions: [transaction], receipts: [], invoices: [] } : [section]));
    await page.route(`**/api/v1/${prefix}/transactions/payment-1/reverse`, route => json(route, 'Second approval required; submit this action for review', 409));
    let submitted;
    await page.route('**/api/v1/finance/ledger/actions/REQUEST_APPROVAL', route => { submitted = route.request().postDataJSON(); return json(route, { id: 'source-review' }); });
    await mountComponent(page, paymentType === 'EMGS_TRANSACTION' ? 'payments/EmgsPaymentCard' : 'payments/ApplicationPaymentSections', { application, canVerify: true, canManage: true });
    page.once('dialog', dialog => dialog.accept('Duplicate bank proof correction'));
    await page.getByRole('button', { name: 'Reverse', exact: true }).click();
    const review = page.getByRole('region', { name: 'Second approval required' });
    await review.getByRole('button', { name: 'Submit for second approval' }).click();
    await expect(review.getByRole('heading', { name: 'Approval request submitted' })).toBeVisible();
    expect(submitted).toEqual({ kind: 'REVERSE_STUDENT_PAYMENT', payload: { transactionId: 'payment-1', paymentType, reason: 'Duplicate bank proof correction' } });
    await expect(page.getByText(/1000\.00.*VERIFIED|1,000\.00.*VERIFIED/)).toBeVisible();
  });
  test(`${paymentType}: verification requiring another person submits reviewed amounts without marking paid`, async ({ page }) => {
    await signedIn(page);
    const transaction = { id: 'payment-1', amount: '1000.00', currency: 'MYR', status: paymentType === 'EMGS_TRANSACTION' ? 'UNDER_VERIFICATION' : 'UNDER_REVIEW', paymentDate: '2026-11-01T00:00:00Z' };
    const application = { id: 'app-1', referenceNo: 'SOURCE-REVIEW', university: { name: 'Synthetic University' } };
    const section = { id: 'section-1', sectionType: 'INITIAL_UNIVERSITY', currency: 'MYR', status: 'UNDER_VERIFICATION', lines: [{ id: 'fee-1', description: 'Tuition' }], totals: { totalPayable: '1000.00', verifiedPaid: '0.00', outstanding: '1000.00' }, dueDate: '2026-12-01', transactions: [transaction] };
    const prefix = paymentType === 'EMGS_TRANSACTION' ? 'emgs-payments' : 'student-payments';
    await page.route(`**/api/v1/${prefix}/applications/app-1`, route => json(route, paymentType === 'EMGS_TRANSACTION' ? { application, fees: [], totals: [], transactions: [transaction], receipts: [], invoices: [] } : [section]));
    await page.route(`**/api/v1/${prefix}/transactions/payment-1/verify`, route => json(route, 'Second approval required; submit this action for review', 409));
    let submitted;
    await page.route('**/api/v1/finance/ledger/actions/REQUEST_APPROVAL', route => { submitted = route.request().postDataJSON(); return json(route, { id: 'source-review' }); });
    await mountComponent(page, paymentType === 'EMGS_TRANSACTION' ? 'payments/EmgsPaymentCard' : 'payments/ApplicationPaymentSections', { application, canVerify: true, canManage: true });
    if (paymentType === 'SECTION_TRANSACTION') {
      await page.getByRole('button', { name: 'Verify / Allocate', exact: true }).click();
      await page.getByRole('dialog').getByLabel('Tuition', { exact: true }).fill('800.00');
      await page.getByRole('button', { name: 'Verify Allocations', exact: true }).click();
    } else await page.getByRole('button', { name: 'Verify', exact: true }).click();
    const review = page.getByRole('region', { name: 'Second approval required' });
    await review.getByRole('button', { name: 'Submit for second approval' }).click();
    await expect(review.getByRole('heading', { name: 'Approval request submitted' })).toBeVisible();
    expect(submitted.kind).toBe('VERIFY_STUDENT_PAYMENT');
    expect(submitted.payload.transactionId).toBe('payment-1');
    expect(submitted.payload.paymentType).toBe(paymentType);
    expect(submitted.payload.input).toEqual(paymentType === 'SECTION_TRANSACTION' ? { allocations: [{ feeLineId: 'fee-1', amount: '800.00' }] } : {});
    await expect(review).toContainText('has not changed');
  });
}

test('legacy revenue recording and adjustment both offer explicit second-review submission', async ({ page }) => {
  await signedIn(page);
  let submitted;
  await page.route('**/api/v1/finance/ledger/actions/REQUEST_APPROVAL', route => { submitted = route.request().postDataJSON(); return json(route, { id: 'source-review' }); });
  await page.route('**/api/v1/revenue/preview/SECTION_TRANSACTION/payment-1?**', route => json(route, { grossRevenue: '1000.00', netRevenue: '1000.00', isLoss: false }));
  await page.route('**/api/v1/revenue/entries/SECTION_TRANSACTION/payment-1', route => json(route, 'Second approval required; submit this action for review', 409));
  await mountComponent(page, 'revenue/PaymentRevenueBreakdownModal', { sourceType: 'SECTION_TRANSACTION', sourceId: 'payment-1', defaultAmount: '1000.00', currency: 'MYR' });
  await page.getByRole('button', { name: 'Save Revenue Breakdown' }).click();
  await page.getByRole('button', { name: 'Submit for second approval' }).click();
  await expect(page.getByRole('heading', { name: 'Approval request submitted' })).toBeVisible();
  expect(submitted.kind).toBe('RECORD_LEGACY_REVENUE');
  expect(submitted.payload.sourceType).toBe('SECTION_TRANSACTION');
  expect(submitted.payload.input.amountReceived).toBe('1000.00');
  await page.unroute('**/review-fixture');
  await page.route('**/api/v1/revenue/entries/revenue-1', route => json(route, { id: 'revenue-1', currency: 'MYR', paymentDate: '2026-11-01', amountReceived: '1000.00', status: 'CONFIRMED' }));
  await page.route('**/api/v1/revenue/entries/revenue-1/adjust', route => json(route, 'Second approval required; submit this action for review', 409));
  await mountComponent(page, 'revenue/RevenueTransactionDrawer', { id: 'revenue-1', isAdmin: true });
  await page.getByPlaceholder('Refund amount').fill('250.00');
  await page.getByRole('button', { name: 'Record', exact: true }).click();
  await page.getByRole('button', { name: 'Submit for second approval' }).click();
  await expect(page.getByRole('heading', { name: 'Approval request submitted' })).toBeVisible();
  expect(submitted).toEqual({ kind: 'ADJUST_LEGACY_REVENUE', payload: { revenueEntryId: 'revenue-1', input: { refundAmount: '250.00', reason: 'Refund recorded from transaction detail' } } });
});

test('legacy movement includes its selected cash account when submitted for second approval', async ({ page }) => {
  await signedIn(page);
  const data = workspace(); data.accounts = [{ id: 'cash-1', name: 'Synthetic MYR bank', currency: 'MYR', active: true }];
  await page.route('**/api/v1/finance/ledger/workspace', route => json(route, data));
  await page.route('**/api/v1/finance/evidence', route => json(route, { id: 'proof-1', originalName: 'synthetic.txt' }));
  await page.route('**/api/v1/finance/movements', route => route.request().method() === 'POST' ? json(route, 'Second approval required; submit this action for review', 409) : json(route, []));
  let submitted;
  await page.route('**/api/v1/finance/ledger/actions/REQUEST_APPROVAL', route => { submitted = route.request().postDataJSON(); return json(route, { id: 'movement-review' }); });
  await mountComponent(page, 'workspace/FinanceMovements', {});
  await page.locator('summary').first().click();
  await page.getByLabel('amount', { exact: true }).fill('250.00');
  await page.getByLabel('reference', { exact: true }).fill('MOVEMENT-REVIEW');
  await page.getByLabel('reason', { exact: true }).fill('Verified supplier expense');
  await page.getByRole('combobox').filter({ has: page.getByRole('option', { name: 'Synthetic MYR bank · MYR' }) }).selectOption('cash-1');
  await page.locator('input[type="file"]').setInputFiles({ name: 'synthetic.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 synthetic fixture') });
  await page.getByRole('button', { name: 'Record verified transaction' }).click();
  await page.getByRole('button', { name: 'Submit for second approval' }).click();
  await expect(page.getByRole('heading', { name: 'Approval request submitted' })).toBeVisible();
  expect(submitted.kind).toBe('POST_LEGACY_MOVEMENT');
  expect(submitted.payload.accountId).toBe('cash-1');
  expect(submitted.payload.amount).toBe('250.00');
  expect(submitted.payload.evidenceDocumentId).toBe('proof-1');
});

test('company logos use authenticated private bytes, isolate tenants, and preserve public previews', async ({ page }) => {
  await signedIn(page);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a9sAAAAASUVORK5CYII=', 'base64');
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const downloads = [];
  await page.route('**/api/v1/files?**', async route => {
    const source = new URL(route.request().url()).searchParams.get('url');
    downloads.push({ source, authorization: route.request().headers().authorization });
    if (source.includes('tenant-b')) await gate;
    await route.fulfill({ contentType: 'image/png', body: png }).catch(() => {});
  });
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Company', exact: true }).click();
  const setTenant = async (tenantId, logo, token) => setAuthInPage(page, { ...user('TENANT_ADMIN', tenantId), tenant: { ...user('TENANT_ADMIN', tenantId).tenant, logo } }, token);
  await setTenant('synthetic-tenant', '/uploads/private/tenant-a.png', 'synthetic-old');
  const image = page.getByRole('img', { name: 'Synthetic review', exact: true }).filter({ visible: true }).first();
  await expect(image).toHaveAttribute('src', /^blob:/);
  await expect.poll(() => image.evaluate(element => element.naturalWidth)).toBe(1);
  const priorBlob = await image.getAttribute('src');
  expect(downloads.filter(item => item.source.includes('tenant-a')).every(item => item.authorization === 'Bearer synthetic-old')).toBe(true);
  await setTenant('tenant-b', '/uploads/private/tenant-b.png', 'synthetic-new-tenant');
  await page.getByRole('button', { name: 'Company', exact: true }).click();
  await expect(page.locator(`img[src="${priorBlob}"]`)).toHaveCount(0);
  await expect.poll(() => downloads.some(item => item.source.includes('tenant-b') && item.authorization === 'Bearer synthetic-new-tenant')).toBe(true);
  release();
  await expect(image).toHaveAttribute('src', /^blob:/);
  await expect.poll(() => image.evaluate(element => element.naturalWidth)).toBe(1);
  expect(await image.getAttribute('src')).not.toBe(priorBlob);
  await expect(page.locator('input[type="file"]')).toHaveAttribute('accept', 'image/png,image/jpeg,image/webp');
  await expect(page.getByText('PNG, JPG or WEBP up to 10 MB.', { exact: true })).toBeVisible();
  const beforePublic = downloads.length;
  const dataUrl = `data:image/png;base64,${png.toString('base64')}`;
  for (const source of ['/logo-icon.png', dataUrl]) {
    await setTenant('tenant-b', source, 'synthetic-new-tenant');
    await expect(image).toHaveAttribute('src', source);
    await expect.poll(() => image.evaluate(element => element.naturalWidth > 0)).toBe(true);
  }
  const storeUrl = await authStoreUrl(page);
  const previewUrl = await page.evaluate(async ({ data, storeUrl }) => {
    const { useAuthStore } = await import(storeUrl);
    const blob = await (await fetch(data)).blob();
    const url = URL.createObjectURL(blob), state = useAuthStore.getState();
    state.updateUser({ tenant: { ...state.user.tenant, logo: url } });
    return url;
  }, { data: dataUrl, storeUrl });
  await expect(image).toHaveAttribute('src', previewUrl);
  await expect.poll(() => image.evaluate(element => element.naturalWidth)).toBe(1);
  expect(downloads.length).toBe(beforePublic);
  await page.evaluate(url => URL.revokeObjectURL(url), previewUrl);
});

test('create-company form requires the existing twelve-character admin password and supported logo formats', async ({ page }) => {
  await signedIn(page, 'SUPER_ADMIN');
  let submissions = 0;
  await page.route('**/api/v1/tenants', route => {
    if (route.request().method() === 'POST') submissions++;
    return json(route, { id: 'created-synthetic-tenant' }, 201);
  });
  await page.goto('/super-admin/tenants/new');
  await page.locator('input[name="name"]').fill('Synthetic password review');
  await page.locator('input[name="email"]').fill('review@example.invalid');
  await expect(page.getByLabel('Upload company logo')).toHaveAttribute('accept', 'image/png,image/jpeg,image/webp');
  for (const shortPassword of ['', '12345678901']) {
    await page.locator('input[name="adminPassword"]').fill(shortPassword);
    await page.getByRole('button', { name: 'Create Company', exact: true }).first().click();
    await expect(page.getByText('Initial admin password must contain at least 12 characters', { exact: true })).toBeVisible();
    expect(submissions).toBe(0);
  }
  await page.locator('input[name="adminPassword"]').fill('Synthetic!2026');
  await page.getByRole('button', { name: 'Create Company', exact: true }).first().click();
  await expect(page).toHaveURL(/\/super-admin\/tenants\/created-synthetic-tenant$/);
  expect(submissions).toBe(1);
});
