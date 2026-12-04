import { defineConfig, devices } from '@playwright/test';

const PORT = 4329;

// Browser tests against the built site (`npm run build` + `astro preview`).
// WebKit here is Linux WebKit: close to Safari for layout and JS, but not iOS's GPU or focus rules,
// so tests that need iOS behaviour simulate it (see tests/e2e/lang-menu.spec.ts).
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'] } },
    { name: 'desktop-safari', use: { ...devices['Desktop Safari'] } },
    { name: 'desktop-firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'iphone', use: { ...devices['iPhone 17 Pro'] } },
    { name: 'android', use: { ...devices['Pixel 9'] } },
  ],
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --ignore-lock`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
