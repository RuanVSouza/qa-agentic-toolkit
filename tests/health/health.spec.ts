import { test, expect, expectNoFailedRequests } from '../shared/base';
import {
  SESSION_COOKIE,
  attemptLogin,
  cookieNames,
  login,
  loginError,
} from '../shared/auth';

// health.spec.ts — the gate in front of the @smoke suite.
//
// Not tied to a ticket: it answers "is the app up, and is the session
// working?" before any ticket evidence is worth reading. That is why these
// cases carry no @QA tag — they are the only ones in the suite without one.

test.describe('Health check', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/');
  });

  test('CT01 — the login page loads', { tag: '@health' }, async ({ page, failedRequests }) => {
    await expect(page.getByRole('textbox', { name: 'Username' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Password' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Login' })).toBeVisible();

    expectNoFailedRequests(failedRequests);
  });

  test('CT02 — standard_user logs in successfully', { tag: '@health' }, async ({ page, failedRequests }) => {
    await attemptLogin(page, 'standard_user');

    await expect(page, 'login lands on the catalog').toHaveURL(/inventory\.html$/);
    await expect(page.getByText('Products', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open Menu' })).toBeVisible();
    expect(await cookieNames(page), 'the session was created').toContain(SESSION_COOKIE);

    expectNoFailedRequests(failedRequests);
  });

  test('CT03 — logout ends the session', { tag: '@health' }, async ({ page, failedRequests }) => {
    await login(page, 'standard_user');

    await page.getByRole('button', { name: 'Open Menu' }).click();
    await page.getByRole('button', { name: 'Logout' }).click();

    await expect(page).toHaveURL(/saucedemo\.com\/$/);
    await expect(page.getByRole('button', { name: 'Login' })).toBeVisible();
    expect(await cookieNames(page), 'the session was destroyed').not.toContain(SESSION_COOKIE);

    // The login form coming back is not proof the session died — reaching for
    // a guarded page is.
    await page.goto('/inventory.html');
    await expect(loginError(page), 'the catalog is guarded once logged out').toContainText(
      "You can only access '/inventory.html' when you are logged in.",
    );

    expectNoFailedRequests(failedRequests, [
      {
        status: 404,
        url: /\/inventory\.html$/,
        // Approved: this case reaches the guarded catalog on purpose. SauceDemo
        // guards it server-side with a real 404 — not a redirect — so provoking
        // it is the point of the assertion above.
        reason: 'CT03 requests the guarded catalog while logged out',
      },
    ]);
  });

  test('CT04 — locked_out_user is rejected at login', { tag: '@health' }, async ({ page, failedRequests }) => {
    await attemptLogin(page, 'locked_out_user');

    await expect(loginError(page), 'locked_out_user is locked out by design').toContainText(
      'Sorry, this user has been locked out.',
    );
    await expect(page).not.toHaveURL(/inventory\.html$/);
    // The app under test creates the session cookie anyway — a rejected login
    // still leaves session-username=locked_out_user behind, while a wrong
    // password leaves no cookie at all. Asserted, not worked around: the day
    // this changes, the case says so.
    expect(
      await cookieNames(page),
      'known behavior: the session cookie is created even though the login is rejected',
    ).toContain(SESSION_COOKIE);

    expectNoFailedRequests(failedRequests);
  });
});
