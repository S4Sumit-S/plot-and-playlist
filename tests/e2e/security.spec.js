import { test, expect } from '@playwright/test';
import { devLogin, open, signUp } from './helpers';

test('pages send a nonce-based script policy, and nothing on them is blocked', async ({ page }) => {
  const blocked = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to (execute|load)/i.test(m.text())) blocked.push(m.text());
  });
  const res = await page.goto('/');
  const csp = res.headers()['content-security-policy'];
  const scriptSrc = csp.split(';').find((d) => d.trim().startsWith('script-src'));
  expect(scriptSrc).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
  expect(scriptSrc).toContain("'strict-dynamic'");
  expect(scriptSrc).not.toContain("'unsafe-inline'");
  // A fresh nonce on every request
  const again = (await page.request.get('/')).headers()['content-security-policy'];
  expect(again).not.toBe(csp);

  // Pages work normally (scripts run): the theme switch and the search box respond
  await page.waitForLoadState('networkidle');
  await page.getByRole('radio', { name: 'Dark mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await open(page, '/books/fantasy');
  await open(page, '/title/dune');
  await page.getByRole('radio', { name: 'Light mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(blocked).toEqual([]);
});

test('API answers get a policy that allows no scripts at all', async ({ request }) => {
  const res = await request.get('/api/search?q=dune');
  expect(res.headers()['content-security-policy']).toContain("default-src 'none'");
});

test('links can’t put their own words on a profile page', async ({ page }) => {
  await devLogin(page, `spoof-${Date.now()}@example.com`);
  const path = new URL(page.url()).pathname;
  await open(page, `${path}?tab=settings&error=${encodeURIComponent('Your account is locked, call 555')}`);
  await expect(page.getByText('Your account is locked')).toHaveCount(0);
  await open(page, `${path}?tab=settings&error=goal`);
  await expect(page.getByText('Choose a goal between 1 and 1000 books.')).toBeVisible();
});

test('deleting an account with a password needs that password', async ({ page }) => {
  const { password } = await signUp(page, { name: 'Delete Tester' });
  await open(page, '/profile?tab=settings');
  const path = new URL(page.url()).pathname;
  const username = path.split('/u/')[1];
  const del = page.getByRole('button', { name: 'Delete my account' });
  await page.getByLabel(/to confirm/).fill(username);
  await expect(del).toBeDisabled();
  await page.getByLabel('Your password').fill('not my password at all');
  await del.click();
  await expect(page.getByText('That password isn’t right. Your account was not deleted.')).toBeVisible();

  await page.getByLabel(/to confirm/).fill(username);
  await page.getByLabel('Your password').fill(password);
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page).toHaveURL(/\/\?deleted=1$/);
  expect((await page.goto(path)).status()).toBe(404);
});
