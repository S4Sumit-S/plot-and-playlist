// Phase 4: the community, end to end in a real browser.
import { test, expect } from '@playwright/test';
import { devLogin, open } from './helpers';

const stamp = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

/** Waits for the save that a click starts (server actions are POST requests). */
const saved = (page) => page.waitForResponse((r) => r.request().method() === 'POST' && r.status() < 400);

test('signed-out visitors see the members-only prompt', async ({ page }) => {
  await open(page, '/community');
  await expect(page.getByRole('heading', { name: 'Log in to join the conversation' })).toBeVisible();
  await open(page, '/community/clubs');
  await expect(page.getByRole('heading', { name: 'Log in to join the conversation' })).toBeVisible();
  await open(page, '/community/p/anything');
  await expect(page.getByRole('heading', { name: 'Log in to read this discussion' })).toBeVisible();
});

test('post with a poll, a club, a title and a spoiler; others vote, like, comment; author is notified', async ({
  browser,
}) => {
  const s = stamp();
  const heading = `Which ending hit harder? ${s}`;
  const author = await browser.newPage();
  await devLogin(author, `author-${s}@example.com`, '/community');

  await author.getByRole('button', { name: 'Add Poll' }).click();
  const form = author.getByRole('form', { name: 'New post' });
  await form.getByLabel('Title', { exact: true }).fill(heading);
  await form.getByLabel(/Your post/).fill('The book ending stayed with me for days.');
  await form.locator('select').nth(0).selectOption('Book vs Screen');
  await form.locator('select').nth(1).selectOption({ label: 'Thriller & Mystery' });
  await form.getByLabel('Link a title').fill('gone girl');
  await form.locator('.tpick-list button').first().click();
  await expect(form.locator('.tpick-chosen')).toContainText('Gone Girl');
  await form.getByLabel('Link more titles').fill('shining');
  await form.locator('.tpick-list button').first().click();
  await expect(form.locator('.tpick-chosen')).toHaveCount(2);
  await form.getByLabel('Poll option 1').fill('The book');
  await form.getByLabel('Poll option 2').fill('The film');
  await form.getByLabel(/Contains spoilers/).check();
  await form.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(author).toHaveURL(/\/community\/p\/[^?]+\?posted=1$/);
  const url = author.url().split('?')[0];
  await expect(author.getByRole('heading', { level: 1 })).toHaveText(heading);
  await expect(author.locator('.titlechip')).toHaveCount(2);
  await expect(author.locator('.titlechip').first()).toContainText('Gone Girl');
  await expect(author.locator('.titlechip').nth(1)).toContainText('Shining');
  await expect(author.locator('.clublink')).toHaveText('Thriller & Mystery');

  // Another member
  const reader = await browser.newPage();
  await devLogin(reader, `reader-${s}@example.com`, '/community');
  await open(reader, url);
  await expect(reader.locator('.spoilerbox')).toBeVisible();
  await reader.locator('.spoilerbox').click();
  await expect(reader.locator('.post .pbody')).toHaveText('The book ending stayed with me for days.');

  let save = saved(reader);
  await reader.locator('.popt', { hasText: 'The book' }).click();
  await save;
  await expect(reader.locator('.popt.mine')).toContainText('100%');

  save = saved(reader);
  await reader.locator('.post .ac button[aria-pressed]').first().click();
  await save;
  await expect(reader.locator('.post .ac .liked')).toContainText('1');

  await reader.getByLabel('Your comment').fill('The book, no contest.');
  await reader.getByRole('button', { name: 'Comment', exact: true }).click();
  await expect(reader.locator('.cmt')).toContainText('The book, no contest.');
  await expect(reader.getByRole('heading', { name: '1 Comment' })).toBeVisible();

  // The author gets two notifications (like + comment)
  await open(author, '/community');
  const bell = author.getByRole('button', { name: /Notifications/ });
  await expect(bell).toHaveAccessibleName('Notifications (2 new)');
  await bell.click();
  await expect(author.locator('.drop.notes .note')).toHaveCount(2);
  await expect(author.locator('.drop.notes')).toContainText('commented on your post');
  await expect(author.locator('.drop.notes')).toContainText('liked your post');
  await expect(bell).toHaveAccessibleName('Notifications');

  // Replying notifies the commenter; clicking the notification lands on the comment
  await open(author, url);
  await author.getByRole('button', { name: 'Reply' }).first().click();
  await author.getByLabel('Your reply').fill('Fair, but Rosamund Pike though.');
  await author.getByRole('button', { name: 'Reply', exact: true }).last().click();
  await expect(author.locator('.replies .cmt')).toContainText('Rosamund Pike');
  await open(reader, '/notifications');
  await expect(reader.locator('.notelist li').first()).toContainText('replied to your comment');
  await reader.locator('.notelist li a').first().click();
  await expect(reader).toHaveURL(/#c-/);

  // Edit: only the author
  await open(author, `${url}/edit`);
  await author.getByLabel('Title', { exact: true }).fill(`${heading} (edited)`);
  await author.getByRole('button', { name: 'Save changes' }).click();
  await expect(author.getByRole('heading', { level: 1 })).toHaveText(`${heading} (edited)`);
  const r = await reader.goto(`${url}/edit`);
  expect(r.status()).toBe(404);

  // It shows up on the title page's Discussions
  await open(reader, '/title/gone-girl-book');
  await expect(reader.locator('section[aria-labelledby=talk-h]')).toContainText(`${heading} (edited)`);
  await open(reader, '/title/the-shining-book');
  await expect(reader.locator('section[aria-labelledby=talk-h]')).toContainText(`${heading} (edited)`);
  await author.close();
  await reader.close();
});

test('follow someone, see their posts in Following, save a post, join a club', async ({ browser }) => {
  const s = stamp();
  const writer = await browser.newPage();
  await devLogin(writer, `writer-${s}@example.com`, '/community');
  await writer.locator('.fakein').click();
  await writer.getByLabel('Title', { exact: true }).fill(`Cosy mysteries for winter ${s}`);
  await writer.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(writer).toHaveURL(/\/community\/p\//);
  const profileHref = await writer.locator('.post .who').getAttribute('href');

  const fan = await browser.newPage();
  await devLogin(fan, `fan-${s}@example.com`, '/community');
  await open(fan, '/community?tab=following');
  await expect(fan.locator('.feed')).not.toContainText(`Cosy mysteries for winter ${s}`);
  await open(fan, profileHref);
  let save = saved(fan);
  await fan.getByRole('button', { name: 'Follow', exact: true }).click();
  await save;
  await expect(fan.locator('.followrow')).toContainText('1 follower');
  await open(fan, '/community?tab=following');
  await expect(fan.locator('.feed')).toContainText(`Cosy mysteries for winter ${s}`);

  // Save it
  const card = fan.locator('.post', { hasText: `Cosy mysteries for winter ${s}` });
  save = saved(fan);
  await card.getByRole('button', { name: 'Save' }).click();
  await save;
  await open(fan, '/community?tab=saved');
  await expect(fan.locator('.feed .post')).toHaveCount(1);

  // Join a club from the clubs page; it appears under My Clubs
  await open(fan, '/community/clubs');
  const tile = fan.locator('.clubtile', { hasText: 'Sci-Fi Society' });
  save = saved(fan);
  await tile.getByRole('button', { name: 'Join' }).click();
  await save;
  await expect(tile.getByRole('button', { name: 'Joined' })).toBeVisible();
  await open(fan, '/community');
  await expect(fan.locator('.cside')).toContainText('My Clubs');
  await expect(fan.locator('.cside .clubs')).toContainText('Sci-Fi Society');

  // The writer was told about the follow
  await open(writer, '/notifications');
  await expect(writer.locator('.notelist')).toContainText('started following you');
  await writer.close();
  await fan.close();
});

test('reports reach moderators, and hidden posts disappear for everyone else', async ({ browser }) => {
  const s = stamp();
  const heading = `Totally real free movies here ${s}`;
  const spammer = await browser.newPage();
  await devLogin(spammer, `spam-${s}@example.com`, '/community');
  await spammer.locator('.fakein').click();
  await spammer.getByLabel('Title', { exact: true }).fill(heading);
  await spammer.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(spammer).toHaveURL(/\/community\/p\//);
  const url = spammer.url().split('?')[0];

  const reporter = await browser.newPage();
  await devLogin(reporter, `rep-${s}@example.com`, '/community');
  await open(reporter, url);
  await reporter.getByRole('button', { name: 'More options' }).click();
  await reporter.getByRole('button', { name: 'Report post' }).click();
  const dialog = reporter.getByRole('dialog');
  await dialog.getByLabel('Spam or advertising').check();
  await dialog.getByRole('button', { name: 'Send report' }).click();
  await expect(reporter.locator('.toast')).toContainText('moderators will take a look');

  // Non-staff can't open the reports page
  const r = await reporter.goto('/admin/reports');
  expect(r.status()).toBe(404);

  const admin = await browser.newPage();
  await devLogin(admin, process.env.ADMIN_EMAIL || 'admin@example.com', '/admin/reports');
  const item = admin.locator('.reportlist > li', { hasText: heading });
  await expect(item).toContainText('Spam or advertising');
  await item.getByRole('button', { name: 'Hide post' }).click();
  await expect(admin.locator('.reportlist > li', { hasText: heading })).toHaveCount(0);

  // Gone for others, still visible (marked hidden) to its author
  const gone = await reporter.goto(url);
  expect(gone.status()).toBe(404);
  await open(spammer, url);
  await expect(spammer.locator('.hiddenbar')).toContainText('Hidden by the moderators');
  await spammer.close();
  await reporter.close();
  await admin.close();
});

test('"Start a discussion" on a title page opens the composer with the title linked', async ({ page }) => {
  await devLogin(page, `disc-${stamp()}@example.com`, '/community');
  await open(page, '/title/the-shining-book');
  await page.getByRole('link', { name: 'Start a discussion' }).click();
  await expect(page).toHaveURL(/\/community\?title=the-shining-book/);
  await expect(page.locator('form.compose .tpick-chosen')).toContainText('The Shining');
});

test('the bell updates without leaving the page', async ({ browser }) => {
  const s = stamp();
  const author = await browser.newPage();
  await devLogin(author, `live-a-${s}@example.com`, '/community');
  await author.locator('.fakein').click();
  await author.getByLabel('Title', { exact: true }).fill(`Live bell ${s}`);
  await author.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(author).toHaveURL(/\/community\/p\//);
  const url = author.url().split('?')[0];
  await expect(author.getByRole('button', { name: /Notifications/ })).toHaveAccessibleName('Notifications');

  const fan = await browser.newPage();
  await devLogin(fan, `live-b-${s}@example.com`, '/community');
  await open(fan, url);
  const save = saved(fan);
  await fan.locator('.post .ac button[aria-pressed]').first().click();
  await save;

  // The author never navigates: coming back to the tab (or waiting 30 s) is enough
  await author.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(author.getByRole('button', { name: /Notifications/ })).toHaveAccessibleName(
    'Notifications (1 new)',
  );
  await author.close();
  await fan.close();
});
