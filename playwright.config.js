import { defineConfig } from '@playwright/test';

const PORT = 4175;
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'line',
  timeout: 30_000,
  expect: { timeout: 4000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 375, height: 800 },
    isMobile: true,
    hasTouch: true,
    timezoneId: 'Asia/Bangkok',
    locale: 'th-TH',
    serviceWorkers: 'block',
    actionTimeout: 5000,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'phone', use: { browserName: 'chromium' } }],
  webServer: {
    command: 'node scripts/serve.js',
    env: { PORT: String(PORT) },
    port: PORT,
    reuseExistingServer: false,
  },
});
