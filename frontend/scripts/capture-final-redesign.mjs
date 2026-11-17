import { chromium } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const outDir = path.resolve('../output/screenshots/redesign');
fs.mkdirSync(outDir, { recursive: true });

async function seed(page, user = 'admin') {
  const loginRes = await fetch('http://localhost:3001/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${user}@mashroute.example`, password: 'MashRoutePreview!2026' }),
  });
  const data = (await loginRes.json()).data;
  await page.addInitScript(({ auth }) => {
    localStorage.setItem('mashroute-auth', JSON.stringify({ state: { user: auth.user, accessToken: auth.accessToken, isAuthenticated: true }, version: 0 }));
    localStorage.setItem('mashroute-theme', 'dark');
  }, { auth: data });
}

async function capture() {
  const browser = await chromium.launch();

  // Desktop (1440x900)
  const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const desktop = await desktopContext.newPage();

  // 1. Home
  await desktop.goto('http://localhost:5173/');
  await desktop.waitForLoadState('networkidle');
  await desktop.waitForTimeout(500);
  await desktop.screenshot({ path: path.join(outDir, '01-home-desktop-final.png') });

  // 2. Login
  await desktop.goto('http://localhost:5173/login');
  await desktop.waitForLoadState('networkidle');
  await desktop.waitForTimeout(500);
  await desktop.screenshot({ path: path.join(outDir, '02-login-desktop-final.png') });

  // Authenticate
  await seed(desktop);

  // 3. Dashboard
  await desktop.goto('http://localhost:5173/dashboard');
  await desktop.waitForLoadState('networkidle');
  await desktop.waitForTimeout(1000);
  await desktop.screenshot({ path: path.join(outDir, '03-dashboard-desktop-final.png') });

  // 4. Finance (Overview)
  await desktop.goto('http://localhost:5173/finance');
  await desktop.waitForLoadState('networkidle');
  await desktop.waitForTimeout(1000);
  await desktop.screenshot({ path: path.join(outDir, '04-finance-desktop-final.png') });

  // 5. Finance Invoices (with 4 glowing KPI cards)
  await desktop.goto('http://localhost:5173/finance?tab=invoices');
  await desktop.waitForLoadState('networkidle');
  await desktop.waitForTimeout(1000);
  await desktop.screenshot({ path: path.join(outDir, '04-finance-invoices-final.png') });

  // 6. Student Profile
  await desktop.goto('http://localhost:5173/students/preview-student');
  await desktop.waitForLoadState('networkidle');
  await desktop.waitForTimeout(1000);
  await desktop.screenshot({ path: path.join(outDir, '05-student-profile-desktop-final.png') });

  // 7. Applications List
  await desktop.goto('http://localhost:5173/applications');
  await desktop.waitForLoadState('networkidle');
  await desktop.waitForTimeout(1000);
  await desktop.screenshot({ path: path.join(outDir, '06-applications-list-desktop-final.png') });

  // 8. Application Detail
  await desktop.goto('http://localhost:5173/applications/preview-application-1');
  await desktop.waitForLoadState('networkidle');
  await desktop.waitForTimeout(1000);
  await desktop.screenshot({ path: path.join(outDir, '07-application-detail-desktop-final.png') });

  await desktopContext.close();

  // Mobile (390x844)
  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const mobile = await mobileContext.newPage();

  // 1. Home Mobile
  await mobile.goto('http://localhost:5173/');
  await mobile.waitForLoadState('networkidle');
  await mobile.waitForTimeout(500);
  await mobile.screenshot({ path: path.join(outDir, '01-home-mobile-final.png') });

  // 2. Login Mobile
  await mobile.goto('http://localhost:5173/login');
  await mobile.waitForLoadState('networkidle');
  await mobile.waitForTimeout(500);
  await mobile.screenshot({ path: path.join(outDir, '02-login-mobile-final.png') });

  // Authenticate
  await seed(mobile);

  // 3. Dashboard Mobile
  await mobile.goto('http://localhost:5173/dashboard');
  await mobile.waitForLoadState('networkidle');
  await mobile.waitForTimeout(1000);
  await mobile.screenshot({ path: path.join(outDir, '03-dashboard-mobile-final.png') });

  // 4. Finance Mobile
  await mobile.goto('http://localhost:5173/finance');
  await mobile.waitForLoadState('networkidle');
  await mobile.waitForTimeout(1000);
  await mobile.screenshot({ path: path.join(outDir, '04-finance-mobile-final.png') });

  // 5. Invoices Mobile
  await mobile.goto('http://localhost:5173/finance?tab=invoices');
  await mobile.waitForLoadState('networkidle');
  await mobile.waitForTimeout(1000);
  await mobile.screenshot({ path: path.join(outDir, '04-finance-invoices-mobile-final.png') });

  await mobileContext.close();
  await browser.close();
  console.log('Final screenshots captured successfully!');
}

capture().catch((e) => {
  console.error(e);
  process.exit(1);
});
