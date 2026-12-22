import { defineConfig, devices } from '@playwright/test';

/**
 * One project per role, per the testing blueprint. Smoke on every PR,
 * full suite nightly.
 */
export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: process.env.STAFF_URL ?? 'http://localhost:5173',
    channel: process.env.CI ? undefined : 'chrome',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'administrator', use: { ...devices['Desktop Chrome'] } },
    { name: 'teacher', use: { ...devices['Desktop Chrome'] } },
    { name: 'headteacher', use: { ...devices['Desktop Chrome'] } },
    { name: 'accountant', use: { ...devices['Desktop Chrome'] } },
    { name: 'parent-mobile', use: { ...devices['Pixel 5'] } },
  ],
});
