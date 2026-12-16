import { test, expect } from '@playwright/test';
import { devLogin, open } from './helpers';

test('health check reports a connected database', async ({ request }) => {
  const res = await request.get('/api/health');
  expect(res.ok()).toBeTruthy();
  expect(await res.json()).toMatchObject({ ok: true, database: 'connected' });
});

test('home page shows the hero and the main sections', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Discover Your Next Story/ })).toBeVisible();
  for (const name of ['Trending Now', 'Browse by Genre', 'Top 10 This Week', 'Featured Playlists']) {
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
});

test('header search finds a title (even with a typo) and opens it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'header search is tested on desktop');
  await open(page, '/');
  await page.getByRole('searchbox', { name: 'Search' }).fill('silent patint');
  await page.locator('.sr').first().click();
  await expect(page).toHaveURL(/\/title\/the-silent-patient$/);
  await expect(page.getByRole('heading', { name: 'The Silent Patient', level: 1 })).toBeVisible();
});

test('profile requires sign-in, then works after dev login', async ({ page }) => {
  await page.goto('/profile');
  await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fprofile/);
  const email = `e2e-${Date.now()}@example.com`;
  await devLogin(page, email, '/profile');
  // New accounts get a username made from the email address
  await expect(page.locator('.pcard h2')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Settings' })).toBeVisible();
});

test('admin pages are hidden from regular users', async ({ page }) => {
  await devLogin(page, `user-${Date.now()}@example.com`, '/profile');
  for (const path of ['/admin', '/admin/titles', '/admin/import']) {
    expect((await page.goto(path)).status()).toBe(404);
  }
});
