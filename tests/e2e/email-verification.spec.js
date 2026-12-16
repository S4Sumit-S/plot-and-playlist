import { test, expect } from '@playwright/test';
import { open, signUp } from './helpers';

// No email service in tests: the "Resend email" button shows the link on the page (development only).
test('new accounts confirm their email before posting', async ({ page }) => {
  await signUp(page, { name: 'Verify Me' });

  // The banner explains what's waiting
  const bar = page.getByRole('region', { name: 'Confirm your email' });
  await expect(bar).toBeVisible();

  // Posting is blocked until the email is confirmed
  await open(page, '/community');
  await page.locator('.compose .fakein').click();
  const form = page.getByRole('form', { name: 'New post' });
  await form.getByLabel('Title', { exact: true }).fill('My first post here');
  await form.getByLabel(/Your post/).fill('Hello everyone, nice to meet you all.');
  await form.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page.getByText(/confirm your email address first/i).first()).toBeVisible();

  // Ask for a new link and open it
  await bar.getByRole('button', { name: 'Resend email' }).click();
  await expect(bar.getByText(/Sent! Check your inbox/)).toBeVisible();
  const href = await bar.getByRole('link', { name: 'Open confirmation link' }).getAttribute('href');
  const url = new URL(href);
  await open(page, `${url.pathname}${url.search}`);
  await expect(page.getByRole('heading', { name: 'Confirm your email' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm my email' }).click();
  await expect(page.getByText('Your email is confirmed')).toBeVisible();

  // The link can't be used again, the banner is gone, and posting works
  await open(page, `${url.pathname}${url.search}`);
  await expect(page.getByRole('heading', { name: 'You’re all set' })).toBeVisible();
  await open(page, '/community');
  await expect(page.getByRole('region', { name: 'Confirm your email' })).toHaveCount(0);
  await page.locator('.compose .fakein').click();
  const form2 = page.getByRole('form', { name: 'New post' });
  await form2.getByLabel('Title', { exact: true }).fill('My first post here');
  await form2.getByLabel(/Your post/).fill('Hello everyone, nice to meet you all.');
  await form2.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page).toHaveURL(/\/community\/p\//);
});

test('a made-up confirmation link is rejected', async ({ page }) => {
  await open(page, '/verify-email?token=not-a-real-link');
  await expect(page.getByRole('heading', { name: 'This link has expired' })).toBeVisible();
});
