import { defineConfig, devices } from '@playwright/test'

// Browser tests against the built site, served by the real vercel.json rules
// (scripts/serve-dist.mjs). The main config runs against the Vite dev server,
// which answers every address with the app and never starts the service worker,
// so it cannot see a broken language address or a broken offline download.
//
// Run `npm run build` first. Chromium only: it is the engine whose offline
// emulation covers service workers.
export default defineConfig({
  testDir: './e2e/prod',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/prod' }]] : 'list',
  use: {
    ...devices['Pixel 7'],
    baseURL: 'http://localhost:4173',
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'node scripts/serve-dist.mjs',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
  },
})
