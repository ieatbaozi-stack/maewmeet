// Playwright สำหรับวัดเวลาสลับหน้า (Perf/UX P0) — ไม่ได้อยู่ใน CI ปกติ (testDir ของ playwright.config.ts คือ tests/e2e)
// รัน: npm run build && PERF_NAV=1 npx playwright test -c tests/perf/playwright.perf.config.ts --reporter=line
// เซิร์ฟเวอร์/DB/globalSetup เหมือน playwright.config.ts (next start จาก production build · DB ไฟล์ชั่วคราว) · project เดียว = มือถือ 390
import { defineConfig } from '@playwright/test';
import { e2eServerEnv, E2E_BASE_URL, E2E_PORT } from '../e2e/support/env';

const executablePath = process.env.PW_CHROMIUM_PATH || undefined;

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  outputDir: '../../test-results/perf',
  fullyParallel: false,
  workers: 1, // วัดเวลา — ห้ามแย่ง CPU กับเทสต์อื่น
  retries: 0,
  timeout: 300_000,
  reporter: [['line']],
  globalSetup: '../e2e/support/global-setup.ts',
  use: { baseURL: E2E_BASE_URL, locale: 'th-TH', timezoneId: 'Asia/Bangkok', launchOptions: executablePath ? { executablePath } : {} },
  projects: [{ name: 'mobile-390', use: { isMobile: true, hasTouch: true, browserName: 'chromium', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 } }],
  webServer: {
    command: `npm run start -- -p ${E2E_PORT}`,
    url: `${E2E_BASE_URL}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    stdout: 'ignore',
    stderr: 'pipe',
    env: e2eServerEnv(),
  },
});
