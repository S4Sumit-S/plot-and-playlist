import { test, expect } from '@playwright/test';
import { devLogin, open } from './helpers';

const stamp = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;

test('shelve, rate and review a title, then see it on the profile', async ({ page }) => {
  await devLogin(page, `shelf-${stamp()}@example.com`, '/profile');
  const profileUrl = page.url();

  await open(page, '/title/the-silent-patient');
  await page.locator('.shelf-menu-wrap > button').click();
  await page.getByRole('menuitemradio', { name: 'Reading' }).click();
  await expect(page.locator('.shelf-menu-wrap > button')).toContainText('Reading');
  await page.locator('.heartbtn').click();
  await expect(page.locator('.heartbtn')).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('radio', { name: '4 stars' }).click();
  await expect(page.locator('.myreview')).toContainText('Great');

  await open(page, profileUrl);
  await expect(page.locator('.cur')).toContainText('The Silent Patient');
  await expect(page.locator('.minirow').first()).toContainText('The Silent Patient');
  await expect(page.locator('.act').first()).toContainText('The Silent Patient');

  await open(page, `${profileUrl}?tab=reviews`);
  await expect(page.locator('.hrow')).toContainText('The Silent Patient');

  await open(page, `${profileUrl}?tab=lists&shelf=IN_PROGRESS`);
  await expect(page.locator('.cards .tc')).toHaveCount(1);
});

test('edit profile, set a goal, go private, then delete the account', async ({ page, browser }) => {
  const id = stamp();
  await devLogin(page, `edit-${id}@example.com`, '/profile');
  const username = `tester_${id}`.slice(0, 24);

  await open(page, `${page.url()}?tab=settings`);
  await page.getByLabel('Name', { exact: true }).fill('Test Reader');
  await page.getByRole('textbox', { name: /^Username/ }).fill(username);
  await page.getByLabel('Bio').fill('Loves thrillers.');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page).toHaveURL(new RegExp(`/u/${username}\\?tab=settings&saved=profile$`));
  await expect(page.locator('.pcard h2')).toHaveText('Test Reader');
  await expect(page.locator('.pcard .bio')).toHaveText('Loves thrillers.');

  // A bad username shows an error and keeps what was typed
  await page.getByRole('textbox', { name: /^Username/ }).fill('No Spaces!');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.locator('.ferr')).toBeVisible();
  await expect(page.getByRole('textbox', { name: /^Username/ })).toHaveValue('No Spaces!');

  await page.getByLabel('Books to read this year').fill('24');
  await page.getByRole('button', { name: 'Save goal' }).click();
  await expect(page.locator('.goal')).toContainText('of 24 books');

  // Profile photo: upload, shown in the header, then removed
  await open(page, `/u/${username}?tab=settings`);
  await page.locator('input[name=photo]').setInputFiles('public/img/profile.jpg');
  await page.getByRole('button', { name: 'Upload photo' }).click();
  await expect(page).toHaveURL(/saved=photo/);
  await expect(page.locator('.pcard .ph img')).toHaveAttribute('src', /\/api\/avatar\//);
  const src = await page.locator('.pcard .ph img').getAttribute('src');
  expect((await page.request.get(src)).headers()['content-type']).toBe('image/webp');
  await expect(page.locator('header .avatar img')).toBeVisible();
  await page.getByRole('button', { name: 'Remove photo' }).click();
  await expect(page.locator('.pcard .ph img')).toHaveCount(0);

  // Others can see the public profile…
  const other = await browser.newPage();
  await open(other, `/u/${username}`);
  await expect(other.locator('.pcard h2')).toHaveText('Test Reader');
  await expect(other.getByRole('link', { name: 'Settings' })).toHaveCount(0);

  // …until it is made private
  await open(page, `/u/${username}?tab=settings`);
  await page.getByText('Private profile', { exact: true }).click();
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page).toHaveURL(/saved=profile/);
  await open(other, `/u/${username}?tab=lists`);
  await expect(other.getByRole('heading', { name: 'This profile is private' })).toBeVisible();
  await other.close();

  // Delete the account
  await open(page, `/u/${username}?tab=settings`);
  const del = page.getByRole('button', { name: 'Delete my account' });
  await expect(del).toBeDisabled();
  await page.getByLabel(/to confirm/).fill(username);
  await del.click();
  await expect(page).toHaveURL(/\/\?deleted=1$/);
  expect((await page.goto(`/u/${username}`)).status()).toBe(404);
});

test('admin can find, suspend and restore a user', async ({ page, browser }) => {
  const id = stamp();
  const reader = await browser.newPage();
  await devLogin(reader, `suspend-${id}@example.com`, '/profile');
  const username = reader.url().split('/u/')[1];
  await reader.close();

  await devLogin(page, process.env.ADMIN_EMAIL || 'admin@example.com', '/admin');
  await open(page, `/admin/users?q=suspend-${id}`);
  const row = page.locator('tr', { hasText: `@${username}` });
  await expect(row).toHaveCount(1);

  await row.getByRole('button', { name: 'Suspend' }).click();
  await expect(page.locator('.ok')).toContainText('suspended');
  await expect(row.getByRole('button', { name: 'Restore' })).toBeVisible();

  const anon = await browser.newPage();
  expect((await anon.goto(`/u/${username}`)).status()).toBe(404);
  await anon.close();

  await row.getByRole('button', { name: 'Restore' }).click();
  await expect(page.locator('.ok')).toContainText('restored');

  // The only admin can't demote themselves
  await open(page, `/admin/users?q=${encodeURIComponent(process.env.ADMIN_EMAIL || 'admin@example.com')}`);
  const me = page.locator('tr', { hasText: '· you' });
  await me.getByRole('combobox').selectOption('USER');
  await me.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.err')).toBeVisible();
});
