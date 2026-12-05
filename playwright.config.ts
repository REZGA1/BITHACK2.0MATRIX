import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  globalSetup: './tests/global-setup.ts',
  // The suites run against a remote Neon branch: a test that performs several
  // sequential round-trips can exceed 30 s when the network is slow.
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  // The suites share the seeded database and mutate attendance/justifications;
  // one worker keeps the demo state deterministic.
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  webServer: process.env.E2E_NO_WEBSERVER
    ? undefined
    : {
        command: 'npm run dev',
        url: 'http://localhost:5173',
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
