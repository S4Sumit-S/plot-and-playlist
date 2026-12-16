import { expect } from '@playwright/test';

/** Signs in with the development login and waits until the redirect has finished. */
export async function devLogin(page, email, returnTo = '/profile') {
  await page.goto(`/login?callbackUrl=${encodeURIComponent(returnTo)}`);
  await page.waitForLoadState('networkidle');
  await page.locator('.devbox summary').click();
  await page.locator('.devbox input[name=email]').fill(email);
  await page.locator('.devbox button').click();
  // "My Profile" (/profile) forwards to the public address /u/<username>
  const expected =
    returnTo === '/profile' ? /\/u\/[a-z0-9_]+$/ : new RegExp(`${returnTo.replace(/[/?]/g, '\\$&')}$`);
  await expect(page).toHaveURL(expected);
  await page.waitForLoadState('networkidle');
}

/** Opens a page and waits until it is fully interactive (dev mode compiles pages on first visit). */
export async function open(page, path) {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
}

/** Creates a real email + password account through the sign-up page. Returns its email and password. */
export async function signUp(
  page,
  { name = 'Test Reader', email, password = 'Correct horse battery 9', returnTo } = {},
) {
  email ??= `signup-${Date.now()}-${Math.floor(Math.random() * 1e4)}@example.com`;
  await open(page, returnTo ? `/signup?callbackUrl=${encodeURIComponent(returnTo)}` : '/signup');
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).not.toHaveURL(/\/signup/);
  await page.waitForLoadState('networkidle');
  return { email, password };
}

/** Signs out through the account menu. */
export async function signOut(page) {
  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Account' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect
    .poll(async () => (await page.context().cookies()).some((c) => c.name.includes('session-token')))
    .toBe(false);
}
