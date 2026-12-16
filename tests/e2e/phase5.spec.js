// Phase 5: challenges, events, Book vs Screen, badges and "where to watch", in a real browser.
import 'dotenv/config';
import { test, expect } from '@playwright/test';
import pg from 'pg';
import { devLogin, open } from './helpers';

const stamp = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const saved = (page) => page.waitForResponse((r) => r.request().method() === 'POST' && r.status() < 400);

async function sql(text, params = []) {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  try {
    return (await pool.query(text, params)).rows;
  } finally {
    await pool.end();
  }
}

test('signed-out visitors see the prompt on challenge and event pages', async ({ page }) => {
  await open(page, '/community/challenges');
  await expect(page.getByRole('heading', { name: 'Log in to join challenges' })).toBeVisible();
  await open(page, '/community/events');
  await expect(page.getByRole('heading', { name: 'Log in to see events' })).toBeVisible();
});

test('join a challenge, finish a book, see progress, a badge and a notification', async ({ page }) => {
  const s = stamp();
  await devLogin(page, `chal-${s}@example.com`, '/community/challenges');
  await page.locator('a.chal', { hasText: '30-Day Reading Sprint' }).click();
  await expect(page.getByRole('heading', { name: '30-Day Reading Sprint' })).toBeVisible();
  const joined = saved(page);
  await page.getByRole('button', { name: 'Join challenge' }).click();
  await joined;
  await expect(page.getByRole('heading', { name: 'Your progress' })).toBeVisible();
  await expect(page.locator('.bigprog b')).toHaveText('0');

  await open(page, '/title/project-hail-mary');
  await expect(page.getByRole('heading', { name: 'Where to read' })).toBeVisible();
  await expect(page.locator('.whereto a').first()).toHaveAttribute('href', /openlibrary\.org/);
  await page.getByRole('button', { name: /Want to Read/ }).click();
  const shelf = saved(page);
  await page.getByRole('menuitemradio', { name: 'Read', exact: true }).click();
  await shelf;

  await open(page, '/community/challenges/30-day-reading');
  await expect(page.locator('.bigprog b')).toHaveText('1');
  await expect(page.locator('.chtitles a[href="/title/project-hail-mary"]')).toBeVisible();

  await page.goto('/profile?tab=badges');
  await expect(page.locator('.ach .earned', { hasText: 'First Chapter' })).toBeVisible();
  await expect(page.locator('.pchals', { hasText: '30-Day Reading Sprint' })).toBeVisible();

  await page.getByRole('button', { name: /Notifications/ }).click();
  await expect(page.locator('.note', { hasText: 'earned a badge' }).first()).toBeVisible();
});

test('RSVP to an event, chat before it starts, and stages stay locked until their date', async ({ page }) => {
  const s = stamp();
  await devLogin(page, `ev-${s}@example.com`, '/community/events');
  const row = page.locator('.ev', { hasText: 'Book Club: Project Hail Mary' });
  await row.getByRole('link', { name: 'Book Club: Project Hail Mary' }).click();
  await expect(page.getByRole('heading', { name: 'Book Club: Project Hail Mary', level: 1 })).toBeVisible();
  const going = saved(page);
  await page.getByRole('button', { name: /I’m going/ }).click();
  await going;
  await expect(page.getByRole('button', { name: /Going/ })).toHaveAttribute('aria-pressed', 'true');

  const msg = `Starting this weekend! ${s}`;
  await page.getByLabel('Your comment').first().fill(msg);
  const posted = saved(page);
  await page.getByRole('button', { name: 'Comment' }).first().click();
  await posted;
  await expect(page.locator('#thread')).toContainText(msg);

  // Part 2 opens a week later: folded and locked
  const part2 = page.locator('details.stage').nth(1);
  await expect(part2.locator('summary')).toContainText('Not open yet');
  await part2.locator('summary').click();
  await expect(part2).toContainText('opens on its date');

  // The feed never shows event threads
  await open(page, '/community?tab=latest');
  await expect(page.locator('.post', { hasText: msg })).toHaveCount(0);
  await expect(page.locator('.rcol', { hasText: 'Upcoming Events' })).toBeVisible();
});

test('vote Book vs Screen on the home page; the vote is saved', async ({ page }) => {
  const s = stamp();
  await devLogin(page, `bvs-${s}@example.com`, '/');
  await open(page, '/'); // wait until the page is ready before voting
  const card = page.locator('.pair').first();
  const voted = saved(page);
  await card.getByRole('button', { name: /Book/ }).click();
  await voted;
  await expect(card.getByRole('button', { name: /Book/ })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.locator('.pair').first().getByRole('button', { name: /Book/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await open(page, '/book-vs-screen');
  await expect(page.getByRole('heading', { name: 'Book vs Screen' })).toBeVisible();
  await expect(page.locator('.pair button[aria-pressed="true"]')).toHaveCount(1);
});

test('a moderator creates a book club with a schedule from Admin → Events', async ({ page }) => {
  const s = stamp();
  const email = `mod5-${s}@example.com`;
  await devLogin(page, email, '/');
  await sql(`update users set role = 'MODERATOR' where email = $1`, [email]);
  await page.context().clearCookies();
  await devLogin(page, email, '/admin/events?new=1'); // signing in again picks up the new role
  const form = page.locator('form.evform');
  await form.getByLabel('Name').fill(`Club ${s}`);
  await form.getByLabel('Type').selectOption('book-club');
  const start = new Date(Date.now() + 2 * 86_400_000);
  const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  await form.getByLabel('Starts').fill(local(start));
  await form.getByLabel(/^Ends/).fill(local(new Date(start.getTime() + 14 * 86_400_000)));
  await form.getByRole('button', { name: 'Add a part' }).click();
  await form.getByLabel('Part 1', { exact: true }).fill('Chapters 1–10');
  await form.getByRole('button', { name: 'Create event' }).click();
  await expect(page).toHaveURL(/\/community\/events\/[\w-]+$/);
  await expect(page.getByRole('heading', { name: `Club ${s}`, level: 1 })).toBeVisible();
  await expect(page.locator('details.stage')).toHaveCount(1);
  await sql(`delete from events where name = $1`, [`Club ${s}`]);
});
