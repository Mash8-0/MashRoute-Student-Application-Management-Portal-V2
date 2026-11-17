import { chromium } from '@playwright/test';
import { mkdirSync, renameSync, readdirSync } from 'node:fs';
import path from 'node:path';

const outDir = '/Users/user/MashRoute-Student-Application-Management-Portal-V2-main/output/recordings';
mkdirSync(outDir, { recursive: true });

async function record() {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: {
      dir: outDir,
      size: { width: 1440, height: 900 },
    },
  });

  const page = await context.newPage();
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  // Scroll through each of the 4 journey chapters
  for (let i = 0; i <= 3; i++) {
    const chapter = page.locator(`[data-journey-step="${i}"]`);
    if (await chapter.count()) {
      await chapter.scrollIntoViewIfNeeded({ behavior: 'smooth' });
      await page.waitForTimeout(1000);
    }
  }

  // Scroll down to features and contact
  await page.locator('#features-title').scrollIntoViewIfNeeded({ behavior: 'smooth' }).catch(() => {});
  await page.waitForTimeout(800);

  await page.close();
  await context.close();
  await browser.close();

  // Rename recorded video file to home-scroll.webm
  const files = readdirSync(outDir).filter((f) => f.endsWith('.webm'));
  if (files.length > 0) {
    const latest = files[files.length - 1];
    renameSync(path.join(outDir, latest), path.join(outDir, 'home-scroll.webm'));
    console.log('✓ Home scroll recording saved to: output/recordings/home-scroll.webm');
  }
}

record().catch((e) => {
  console.error(e);
  process.exit(1);
});
