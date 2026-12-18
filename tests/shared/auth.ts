// auth.ts — session helpers shared by every module spec.
//
// Session state leaks between personas: SauceDemo keeps the session in a
// cookie that survives navigation. Always start from a clean session.

import { expect, type Page } from '@playwright/test';
import { password, type Persona } from './personas';

/**
 * Log in as `persona` and land on the inventory page.
 * `locked_out_user` never reaches the inventory — use `attemptLogin` for it.
 */
export async function login(page: Page, persona: Persona): Promise<void> {
  await attemptLogin(page, persona);
  await expect(
    page.getByText('Products'),
    `login as ${persona} should land on the catalog`,
  ).toBeVisible();
}

/** Fill the login form and submit, without asserting where it lands. */
export async function attemptLogin(page: Page, persona: Persona): Promise<void> {
  const loginButton = page.getByRole('button', { name: 'Login' });
  if (!(await loginButton.isVisible().catch(() => false))) {
    await page.goto('/');
  }
  await page.getByRole('textbox', { name: 'Username' }).fill(persona);
  await page.getByRole('textbox', { name: 'Password' }).fill(password());
  await loginButton.click();
}

/**
 * Log out through the burger menu. No-op when nobody is logged in.
 * Call this before logging in as a different persona.
 */
export async function logout(page: Page): Promise<void> {
  const menu = page.getByRole('button', { name: 'Open Menu' });
  if (!(await menu.isVisible().catch(() => false))) {
    await clearSession(page);
    return;
  }
  await menu.click();
  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page.getByRole('button', { name: 'Login' })).toBeVisible();
}

/** Drop the session cookie and storage without touching the UI. */
export async function clearSession(page: Page): Promise<void> {
  await page.context().clearCookies();
}

/**
 * The cookie SauceDemo keeps the session in. Present once logged in,
 * gone after logout — the assertion that does not depend on rendering.
 */
export const SESSION_COOKIE = 'session-username';

/** Names of the cookies currently held by the context. */
export async function cookieNames(page: Page): Promise<string[]> {
  return (await page.context().cookies()).map((c) => c.name);
}

/** The login error banner, for negative cases. */
export function loginError(page: Page) {
  return page.getByText(/^Epic sadface:/);
}
