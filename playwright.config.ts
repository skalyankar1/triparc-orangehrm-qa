import { defineConfig, devices } from '@playwright/test';
import { env, ADMIN_STORAGE_STATE } from './src/config/env';

const isCI = !!process.env.CI;

// Headed runs open a maximized window. Headless/CI keep the fixed 1280x720 viewport so results
// don't depend on the machine's screen. Set in the env so worker processes see it too
// (the fixtures need it for the extra sessions loginAs opens).
if (process.argv.includes('--headed')) process.env.PW_MAXIMIZE = '1';
const maximize = process.env.PW_MAXIMIZE === '1';

// A null viewport means "use the window size"; Playwright rejects deviceScaleFactor with it.
const { deviceScaleFactor, ...desktopChrome } = devices['Desktop Chrome'];
const browserUse = maximize
  ? { ...desktopChrome, viewport: null, launchOptions: { args: ['--start-maximized'] } }
  : devices['Desktop Chrome'];

export default defineConfig({
  testDir: './tests',
  // The demo can be slow, so timeouts are generous, but still capped so a hang fails the run.
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  // Kept low on purpose, it's a public demo other people are using.
  workers: isCI ? 2 : 3,
  // No retries locally so flakiness is visible. One in CI; Playwright reports those as flaky.
  retries: isCI ? 1 : 0,
  forbidOnly: isCI,
  reporter: isCI
    ? [['list'], ['html', { open: 'never' }], ['github']]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: env.baseUrl,
    actionTimeout: 20_000,
    navigationTimeout: 45_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'setup',
      testMatch: /.*\.setup\.ts/,
      use: browserUse,
    },
    {
      name: 'chromium',
      use: { ...browserUse, storageState: ADMIN_STORAGE_STATE },
      dependencies: ['setup'],
    },
  ],
});
