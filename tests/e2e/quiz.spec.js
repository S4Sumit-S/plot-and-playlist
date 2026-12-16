import { test, expect } from '@playwright/test';
import { open, signUp } from './helpers';

async function answer(page, choices) {
  for (const c of choices) await page.locator('.opt', { hasText: c }).first().click();
  await page.locator('.qfoot .btn-p').click();
}

test('visitor takes the quiz, signs up, and the vibe is saved and used for picks', async ({ page }) => {
  await open(page, '/quiz');
  await answer(page, ['Thriller', 'Mystery']);
  await answer(page, ['On the Edge']);
  await page.getByRole('button', { name: 'Skip this question' }).click();
  await answer(page, ['Books', 'Series']);
  await answer(page, ['Unreliable']);
  await answer(page, ['Hidden Gems']);
  await expect(page.locator('.vibe h2')).toContainText('The Restless Thrill-Seeker');
  await expect(page.locator('.quizpicks .tc')).toHaveCount(12);

  await page.getByRole('link', { name: 'Save my vibe' }).click();
  await expect(page).toHaveURL(/\/signup\?callbackUrl=/);
  await page.getByLabel('Name', { exact: true }).fill('Quiz Taker');
  await page.getByLabel('Email', { exact: true }).fill(`quiz-${Date.now()}@example.com`);
  await page.getByLabel('Password', { exact: true }).fill('Midnight sleuth 2026');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/quiz\?resume=1$/);
  await expect(page.locator('.results .ok')).toContainText('Saved to your profile');

  await page.getByRole('button', { name: 'Save as playlist' }).click();
  await expect(page).toHaveURL(/\/playlists\/.+\?created=1$/);
  await expect(page.locator('.plitem')).toHaveCount(12);
  await expect(page.locator('.plchip')).toContainText('Private');

  await open(page, '/for-you');
  await expect(page.locator('.fyvibe b')).toHaveText('The Restless Thrill-Seeker');
  await expect(page.locator('.fygrid .tc')).toHaveCount(18);
  await open(page, '/');
  await expect(page.getByRole('heading', { name: /Picked for you, Quiz/ })).toBeVisible();
  await open(page, '/profile');
  await expect(page.locator('.pv-title h2')).toHaveText('The Restless Thrill-Seeker');
  await expect(page.locator('.pv-group', { hasText: 'Favourite genres' })).toContainText('Thriller');
  await expect(page.locator('.pv-pick')).toHaveCount(6);
  await page.getByRole('link', { name: 'See more on For You' }).click();
  await expect(page).toHaveURL(/\/for-you$/);

  // Taking the quiz again starts blank, and finishing needs at least one answer
  await open(page, '/quiz');
  await expect(page.locator('.opt.on')).toHaveCount(0);
  for (let i = 0; i < 6; i++) await page.locator('.qfoot .btn-p').click();
  await expect(page.locator('.qmain .err')).toContainText('Pick at least one answer');
});

test('new members can skip the whole quiz or close it, and are asked to take it later', async ({ page }) => {
  await signUp(page);
  await expect(page.locator('.quiz-welcome')).toContainText('You’re in!');
  await page.getByRole('button', { name: 'Skip the quiz' }).click();
  await expect(page).toHaveURL(/\/$/);
  // The × closes the quiz from any question
  await open(page, '/quiz');
  await page.locator('.qfoot .btn-p').click();
  await page.locator('.qfoot .btn-p').click();
  await page.getByRole('button', { name: 'Close the quiz' }).click();
  await expect(page).not.toHaveURL(/\/quiz/);
  await open(page, '/for-you');
  await expect(page.locator('.fyprompt')).toContainText('Tell us your Story Vibe');
  await open(page, '/');
  await expect(page.locator('.fyprompt')).toBeVisible();
});

test('shelving and rating changes the For You picks', async ({ page }) => {
  await signUp(page);
  await open(page, '/title/the-shining-book');
  await page.locator('.shelf-menu-wrap > button').click();
  await page.getByRole('menuitemradio', { name: 'Read', exact: true }).click();
  await page.getByRole('radio', { name: '5 stars' }).click();
  await expect(page.locator('.myreview')).toContainText('All-time favourite');
  await expect(page.getByText('Rating saved')).toBeVisible();
  await open(page, '/for-you');
  await expect(page.getByRole('heading', { name: 'Because you loved The Shining' })).toBeVisible();
  // Already-read titles are never recommended
  await expect(page.locator('.fygrid a[href="/title/the-shining-book"]')).toHaveCount(0);
});
