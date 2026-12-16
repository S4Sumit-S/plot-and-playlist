import { test, expect } from '@playwright/test';
import { devLogin, open } from './helpers';

test('Books opens on Romance and every genre tab loads', async ({ page }) => {
  await page.goto('/books');
  await expect(page).toHaveURL(/\/books\/romance$/);
  await expect(page.getByRole('heading', { name: /Romance/, level: 1 })).toBeVisible();
  for (const [slug, name] of [
    ['horror', 'Horror'],
    ['scifi', 'Sci-Fi'],
    ['nonfiction', 'Non-Fiction'],
  ]) {
    await page.goto(`/books/${slug}`);
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
    await expect(page.locator('.cards .tc')).toHaveCount(6);
  }
});

test('View All shows the genre 48 at a time, with Show more', async ({ page }) => {
  await open(page, '/books/horror');
  const link = page.getByRole('link', { name: /View All \(\d+\)/ });
  const total = Number((await link.textContent()).match(/\d+/)[0]);
  await link.click();
  const cards = page.locator('.cards .tc');
  await expect(cards).toHaveCount(Math.min(total, 48));
  let shown = Math.min(total, 48);
  while (shown < total) {
    await page.getByRole('link', { name: /Show \d+ more/ }).click();
    shown = Math.min(total, shown + 48);
    await expect(cards).toHaveCount(shown);
  }
  await expect(page.getByRole('link', { name: /Show \d+ more/ })).toHaveCount(0);
});

test('Movies & Series genre tabs and unknown genres', async ({ page }) => {
  await page.goto('/movies/documentary');
  await expect(page.getByRole('heading', { name: 'Documentary', level: 1 })).toBeVisible();
  expect((await page.goto('/books/not-a-genre')).status()).toBe(404);
});

test('title page links a book to its adaptation and back', async ({ page }) => {
  await open(page, '/title/gone-girl-book');
  await expect(page.getByRole('heading', { name: 'Gone Girl', level: 1 })).toBeVisible();
  await page.getByRole('link', { name: /Adapted as a movie/ }).click();
  await expect(page).toHaveURL(/\/title\/gone-girl-movie$/);
  await expect(page.getByRole('link', { name: /Based on the book/ })).toBeVisible();
  expect((await page.goto('/title/does-not-exist')).status()).toBe(404);
});

test('search page filters by type', async ({ page }) => {
  // Works with the starter catalog and with a grown one (which may hold more matches).
  await open(page, '/search?q=dune');
  const cards = page.locator('.cards .tc');
  await expect(cards.first()).toBeVisible();
  const all = await cards.count();
  expect(all).toBeGreaterThanOrEqual(2);
  await page.getByRole('link', { name: 'Movies', exact: true }).click();
  await expect(page).toHaveURL(/type=MOVIE/);
  await expect(cards.filter({ hasText: 'Dune' }).first()).toBeVisible();
  expect(await cards.count()).toBeLessThan(all);
});

test('admin can add, edit and delete a title', async ({ page, isMobile }) => {
  test.skip(isMobile, 'admin tools are tested on desktop');
  await devLogin(page, process.env.ADMIN_EMAIL || 'admin@example.com', '/admin');

  const name = `E2E Title ${Date.now()}`;
  await open(page, '/admin/titles/new');
  await page.locator('input[name=title]').fill(name);
  await page.locator('input[name=creator]').fill('Test Author');
  await page.locator('.gcheck', { hasText: 'Comedy' }).locator('input').check();
  await page.locator('select[name=primaryGenre]').selectOption('comedy');
  await page.getByRole('button', { name: 'Save title' }).click();
  await expect(page).toHaveURL(/saved=1/);
  const editUrl = page.url().replace(/\?.*$/, '');
  await page.waitForLoadState('networkidle');

  await page.locator('textarea[name=synopsis]').fill('Written by an end-to-end test.');
  await page.getByRole('button', { name: 'Save title' }).click();
  await expect(page.locator('.ok')).toContainText('Saved');

  await page.getByRole('link', { name: /View on site/ }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  await expect(page.getByText('Written by an end-to-end test.')).toBeVisible();

  await open(page, editUrl);
  await page.locator('.danger input[name=confirm]').check();
  await page.getByRole('button', { name: 'Delete title' }).click();
  await expect(page).toHaveURL(/deleted=1/);
});
