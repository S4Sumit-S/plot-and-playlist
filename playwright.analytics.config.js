import 'dotenv/config';
import { defineConfig, devices } from '@playwright/test';

// Google Analytics tests: a separate dev server on port 3100 with a test Measurement ID.
// Google is never contacted: the tests replace its script with an empty one and read what would be sent.
// Stop `npm run dev` first (Next.js allows one dev server per folder).
export default defineConfig({
  testDir: 'tests/e2e-analytics',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: { baseURL: 'http://localhost:3100', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npx next dev -p 3100',
    url: 'http://localhost:3100/api/health',
    reuseExistingServer: false,
    timeout: 120_000,
    env: { AUTH_DEV_LOGIN: 'true', NEXT_PUBLIC_GA_ID: 'G-TEST12345' },
  },
  workers: 1,
});
