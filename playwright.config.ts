import { defineConfig, devices } from '@playwright/test';
import 'dotenv/config';

// Reporters are configured HERE, never on the command line.
// Passing --reporter overrides this list and silently kills the issue
// comments and the webhook notification. See AGENTS.md.
export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,

  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['json', { outputFile: `results/${process.env.REPORTER_MODE ?? 'local'}-latest.json` }],
    ['./reporters/jira-reporter.ts'],             // posts [QA Validated] / [QA Passed] / [QA Failed] on Jira
    // ['./reporters/chat-webhook.ts'],            // notifies on failure
  ],

  use: {
    baseURL: process.env.BASE_URL ?? 'https://www.saucedemo.com',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 10_000,
    navigationTimeout: 30_000,
  },

  expect: { timeout: 7_000 },
  timeout: 60_000,

  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
});
