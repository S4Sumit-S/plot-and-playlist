import 'dotenv/config';
import { defineConfig, devices } from '@playwright/test';

// End-to-end tests run against the dev server (with AUTH_DEV_LOGIN=true) and a real database.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 }, // dev mode compiles pages on first visit
  use: { baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000/api/health',
    reuseExistingServer: true,
    timeout: 120_000,
    env: { AUTH_DEV_LOGIN: 'true' },
  },
  workers: 1, // tests share one database
});
