// Dark mode: light by default, and the visitor's choice is remembered.
import { test, expect } from '@playwright/test';
import { open } from './helpers';

test('the site opens in light mode by default, even on a device set to dark', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await open(page, '/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('choosing Dark is remembered, and so is switching back to Light', async ({ page }) => {
  await open(page, '/');
  const html = page.locator('html');
  await page.getByRole('radio', { name: 'Dark mode' }).click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark'); // chosen before the page paints
  await open(page, '/books/romance');
  const bg = await page
    .locator('section.genre')
    .evaluate((el) => getComputedStyle(el).getPropertyValue('--b').trim());
  expect(bg).toBe('#1c0a10'); // Romance's night colours

  // The navbar switch has just a sun and a moon
  await expect(page.getByRole('radiogroup', { name: 'Light or dark mode' }).getByRole('radio')).toHaveCount(
    2,
  );
  await expect(page.getByRole('radio', { name: 'Dark mode' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('radio', { name: 'Light mode' }).click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'light');
});

test('a tampered saved value is ignored', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('theme', '"><script>alert(1)</script>'));
  await open(page, '/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});
