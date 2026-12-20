import { defineConfig } from '@playwright/test';

// The tests use the browser already on the machine: Edge on Windows, Chrome elsewhere (GitHub runners have Chrome).
// PW_CHANNEL overrides it. Run `npm run build` first: the tests serve the built pages (dist, or WEB_DIST).
const channel = process.env.PW_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chrome');

export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  outputDir: process.env.PW_OUTPUT || 'test-results',
  // Tests inside a file run in order. Every test has its own servers and data (tests/support/fixtures.ts).
  fullyParallel: false,
  workers: process.env.CI ? 2 : 3,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  use: {
    channel,
    viewport: { width: 1280, height: 800 },
    locale: 'ms-MY',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
