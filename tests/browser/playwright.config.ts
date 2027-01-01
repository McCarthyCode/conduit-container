import { defineConfig, devices } from '@playwright/test';

/**
 * Runs the RealWorld browser suite, unmodified, from ./e2e.
 *
 * The suite has the address of the public demo API in its files and mocks the
 * app's requests to it. Our app asks for /api on its own address, so it has to
 * be opened at the address of the demo API for those mocks to work. In the
 * network the tests run in, that name belongs to our gateway. global-setup.ts
 * checks this before any test starts.
 */
export default defineConfig({
  testDir: './e2e',
  outputDir: '/results/artifacts',
  globalSetup: './global-setup.ts',
  reporter: [['list'], ['./known-failures-reporter.ts']],

  // These follow the suite's own playwright.base.ts, except that nothing is
  // retried: a test that passes only at the second try has to be seen.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 15_000,
  expect: { timeout: 5_000 },
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'https://api.realworld.show',
    ignoreHTTPSErrors: true, // the gateway signs its own certificate
    actionTimeout: 5_000,
    navigationTimeout: 10_000,
    screenshot: 'only-on-failure',
  },
});
