import { test, expect } from '@playwright/test';
import { open, signUp, signOut } from './helpers';

test('sign up, sign out, log in with the right and wrong password', async ({ page }) => {
  // New members land on the Story Vibe quiz
  const { email, password } = await signUp(page, { name: 'Ada Reader' });
  await expect(page).toHaveURL(/\/quiz\?welcome=1$/);
  await expect(page.getByText(/Welcome, Ada!/)).toBeVisible();

  await signOut(page);
  await open(page, '/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill('not my password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.locator('.err')).toContainText('don’t match');
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue(email);

  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole('button', { name: 'Account' }).click();
  await expect(page.getByText('Ada Reader')).toBeVisible();
});

test('sign-up checks passwords, emails and usernames', async ({ page }) => {
  const { email } = await signUp(page);
  await signOut(page);

  await open(page, '/signup');
  await page.getByLabel('Name', { exact: true }).fill('Someone');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill('password1');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.locator('.ferr')).toContainText('too common');

  await page.getByLabel('Password', { exact: true }).fill('A perfectly fine one 7');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.locator('.ferr').first()).toContainText('already exists');

  await page.getByLabel('Email', { exact: true }).fill(`other-${Date.now()}@example.com`);
  await page.getByLabel(/Username/).fill('admin');
  await page.getByLabel('Password', { exact: true }).fill('A perfectly fine one 7');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.locator('.ferr')).toContainText('reserved');
});

test('forgot password: reset link works once, then log in with the new password', async ({ page }) => {
  const { email } = await signUp(page);
  await signOut(page);

  await open(page, '/forgot-password');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Send me a reset link' }).click();
  await expect(page.locator('.ok')).toContainText(email);
  // With no email service set up (development), the link is shown on the page
  const link = await page.locator('.devnote a').getAttribute('href');

  await open(page, link);
  await page.getByLabel('New password').fill('Brand new secret 42');
  await page.getByRole('button', { name: /Save new password/ }).click();
  await expect(page).toHaveURL(/\/\?reset=1$/);

  await open(page, link);
  await expect(page.getByRole('heading', { name: 'This link has expired' })).toBeVisible();

  await signOut(page);
  await open(page, '/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill('Brand new secret 42');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('change password in Settings', async ({ page }) => {
  const { email, password } = await signUp(page);
  await open(page, '/profile');
  await open(page, `${page.url()}?tab=settings`);
  await page.getByLabel('Current password').fill('wrong one entirely');
  await page.getByLabel('New password').fill('Another strong one 5');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.locator('#password .ferr')).toContainText('isn’t your current password');

  await page.getByLabel('Current password').fill(password);
  await page.getByLabel('New password').fill('Another strong one 5');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.locator('#password .ok')).toContainText('Password saved');
  // Still signed in on this device
  await open(page, '/profile');
  await expect(page).toHaveURL(/\/u\//);

  await signOut(page);
  await open(page, '/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill('Another strong one 5');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/$/);
});
