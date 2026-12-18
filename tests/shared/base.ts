// base.ts — the shared fixture every spec imports from.
//
// Import `test` and `expect` from here, never from '@playwright/test' directly:
// this file carries the pre-screenshot settle delay and the network watcher.
//
//   import { test, expect } from '../shared/base';

import { test as playwrightTest, expect } from '@playwright/test';

/** Statuses treated as a failed request by the network watcher. */
export const WATCHED_STATUSES = [400, 401, 403, 404, 408, 429, 500, 502, 503, 504];

const SETTLE_MS = Number(process.env.SCREENSHOT_SETTLE_MS ?? 500);

/**
 * Hosts excluded from the watcher, each with the reason it was approved.
 * Nothing goes in here without the user confirming the request is expected —
 * see CLAUDE.md, "Watch the network in every test".
 *
 * - events.backtrace.io: SauceDemo's own third-party telemetry. The demo ships
 *   placeholder credentials (universe=UNIVERSE&token=TOKEN), so every submit
 *   answers 401. Not a data API of the app under test.
 */
export const IGNORED_HOSTS = ['events.backtrace.io'];

function isIgnored(url: string): boolean {
  try {
    return IGNORED_HOSTS.includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

export type FailedRequest = {
  status: number;
  method: string;
  url: string;
};

type Fixtures = {
  /**
   * Every response whose status is in WATCHED_STATUSES, collected for the
   * whole test. Assert it is empty at the end of each test:
   *
   *   expect(failedRequests, 'no failed network requests').toHaveLength(0);
   *
   * A 404 on an optional static asset is still a finding — ask before
   * excluding it, don't filter it away silently.
   */
  failedRequests: FailedRequest[];
};

export const test = playwrightTest.extend<Fixtures>({
  // Settle delay: runs before the built-in page fixture tears down, which is
  // where Playwright captures the automatic screenshot. Without it, late
  // rendering content is missing from the evidence attached to the issue.
  page: async ({ page }, use) => {
    await use(page);
    if (!page.isClosed()) {
      await page.waitForTimeout(SETTLE_MS).catch(() => { /* page gone — nothing to settle */ });
    }
  },

  // Auto so the listener is always registered before the first navigation,
  // whether or not the test destructures it.
  failedRequests: [
    async ({ page }, use) => {
      const failed: FailedRequest[] = [];
      page.on('response', (response) => {
        const status = response.status();
        if (WATCHED_STATUSES.includes(status) && !isIgnored(response.url())) {
          failed.push({ status, method: response.request().method(), url: response.url() });
        }
      });
      await use(failed);
    },
    { auto: true },
  ],
});

/** Readable one-line-per-request form, for the assertion message. */
export function formatFailedRequests(failed: FailedRequest[]): string {
  return failed.map((r) => `${r.status} ${r.method} ${r.url}`).join('\n');
}

/**
 * A failed request the test provokes on purpose — a guarded route reached
 * while logged out, for instance. Declared per test, never per host: the
 * allowance is scoped to the one case that causes it.
 */
export type ExpectedFailure = {
  status: number;
  url: string | RegExp;
  /** Why this request is expected. Shows up in the failure message. */
  reason: string;
};

function matches(request: FailedRequest, expected: ExpectedFailure): boolean {
  if (request.status !== expected.status) return false;
  return typeof expected.url === 'string'
    ? request.url === expected.url
    : expected.url.test(request.url);
}

/**
 * Assert the network watcher came back clean.
 *
 * Any `expected` failure must actually have happened: an allowance that stops
 * matching means the app changed, and the test says so instead of passing
 * quietly on a stale exception.
 */
export function expectNoFailedRequests(
  failed: FailedRequest[],
  expected: ExpectedFailure[] = [],
): void {
  const remaining = [...failed];

  for (const allowance of expected) {
    const index = remaining.findIndex((request) => matches(request, allowance));
    expect(
      index,
      `expected request never happened — ${allowance.status} ${String(allowance.url)} (${allowance.reason}). ` +
        'The app changed: drop the allowance or fix the case.',
    ).toBeGreaterThan(-1);
    remaining.splice(index, 1);
  }

  expect(remaining, formatFailedRequests(remaining)).toHaveLength(0);
}

export { expect };
