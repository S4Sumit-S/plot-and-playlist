import { test, expect } from '@playwright/test';
import { devLogin, open, signOut } from './helpers';

const stamp = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;

test('create a playlist, add titles from title pages, reorder, note, rename, delete', async ({ page }) => {
  await devLogin(page, `pl-${stamp()}@example.com`, '/playlists');
  await expect(page.getByText('You haven’t made a playlist yet')).toBeVisible();

  await page.locator('.phero').getByRole('button', { name: 'Create New Playlist' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill('Rainy Sunday Stories');
  await dialog.getByLabel(/Description/).fill('Blanket, tea, rain.');
  await dialog.getByRole('button', { name: 'Create playlist' }).click();
  await expect(page).toHaveURL(/\/playlists\/[^?]+\?created=1$/);
  const url = page.url().split('?')[0];
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rainy Sunday Stories');

  for (const slug of ['the-silent-patient', 'the-shining-book', 'normal-people-series']) {
    await open(page, `/title/${slug}`);
    await page.locator('.addpl > button').click();
    await page.locator('.addpl-menu label', { hasText: 'Rainy Sunday Stories' }).click();
    await expect(page.locator('.toast')).toContainText('Added to “Rainy Sunday Stories”');
  }
  await expect(page.locator('.addpl > button')).toContainText('In 1 playlist');

  await open(page, url);
  await expect(page.locator('.plitem b')).toHaveText(['The Silent Patient', 'The Shining', 'Normal People']);
  await page.getByRole('button', { name: 'Move Normal People up' }).click();
  await expect(page.locator('.plitem b')).toHaveText(['The Silent Patient', 'Normal People', 'The Shining']);
  await page.getByRole('button', { name: 'Add a note for The Shining' }).click();
  await page.getByLabel('Note for The Shining').fill('Lights on.');
  // Wait for this note's own save (an earlier reorder may still be finishing).
  const noteSaved = page.waitForResponse(
    (r) => r.request().method() === 'POST' && (r.request().postData() || '').includes('Lights on.'),
  );
  await page.getByRole('button', { name: 'Save' }).click();
  await noteSaved;
  await page.reload();
  await expect(page.locator('.plitem b')).toHaveText(['The Silent Patient', 'Normal People', 'The Shining']);
  await expect(page.locator('.plnote')).toHaveText('“Lights on.”');

  await page.getByRole('button', { name: 'Remove The Silent Patient' }).click();
  await expect(page.locator('.plitem')).toHaveCount(2);

  await page.getByRole('link', { name: 'Edit details' }).click();
  await page.getByLabel('Name').fill('Rainy Day Stories');
  await page.getByText('Public', { exact: true }).click(); // untick: make it private
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rainy Day Stories');
  await expect(page.locator('.plchip')).toContainText('Private');

  // Private playlists are hidden from everyone else
  const other = await page.context().browser().newPage();
  expect((await other.goto(url)).status()).toBe(404);
  await other.close();

  await page.getByRole('link', { name: 'Edit details' }).click();
  const del = page.getByRole('button', { name: 'Delete playlist' });
  await expect(del).toBeDisabled();
  await page.getByText('Yes, delete it').click();
  await del.click();
  await expect(page).toHaveURL(/\/playlists\?deleted=1$/);
  expect((await page.goto(url)).status()).toBe(404);
});

test('visitors are asked to log in; members see featured playlists and can like them', async ({ page }) => {
  await open(page, '/playlists');
  await expect(page.getByRole('heading', { name: 'Log in to explore playlists' })).toBeVisible();
  await expect(page.locator('.plc')).toHaveCount(0);
  await page.locator('.authgate').getByRole('link', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fplaylists$/);

  await devLogin(page, `fan-${stamp()}@example.com`, '/playlists?tab=featured');
  await expect(page.locator('.plc')).toHaveCount(21);
  await page.locator('.plc', { hasText: 'Feel-Good Rom-Coms' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Feel-Good Rom-Coms');
  await expect(page.locator('.plitem').first()).toBeVisible();
  const like = page.locator('.plbtns button', { hasText: 'Like' });
  // The button changes straight away; wait for the save itself to finish before moving on.
  const saved = page.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().includes('/playlists/'),
  );
  await like.click();
  await saved;
  await expect(page.locator('.plbtns button[aria-pressed="true"]')).toContainText('Liked');
  await open(page, '/playlists?tab=liked');
  await expect(page.locator('.plc')).toContainText('Feel-Good Rom-Coms');
  await signOut(page);
});

test('community asks visitors to log in', async ({ page }) => {
  await open(page, '/community');
  await expect(page.getByRole('heading', { name: 'Log in to join the conversation' })).toBeVisible();
  await devLogin(page, `cm-${stamp()}@example.com`, '/community');
  await expect(page.getByRole('navigation', { name: 'Feed' })).toBeVisible();
  await expect(page.locator('.compose')).toBeVisible();
});
