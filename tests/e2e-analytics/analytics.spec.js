import { test, expect } from '@playwright/test';
import { devLogin, open, signUp } from '../e2e/helpers';

// Google's script is replaced by an empty file, so nothing ever reaches Google during tests.
// What *would* be sent is read from window.dataLayer.
let gtmRequests;
test.beforeEach(async ({ page }) => {
  gtmRequests = [];
  await page.route(/googletagmanager\.com|google-analytics\.com/, (route) => {
    gtmRequests.push(route.request().url());
    route.fulfill({ status: 200, contentType: 'text/javascript', body: '/* stub */' });
  });
});

/** Everything pushed to Google's queue, as plain arrays. */
const sent = (page) =>
  page.evaluate(() => (window.dataLayer || []).map((a) => JSON.parse(JSON.stringify(Array.from(a)))));
const events = async (page, name) => (await sent(page)).filter((a) => a[0] === 'event' && a[1] === name);
const banner = (page) => page.getByRole('region', { name: 'Analytics notice' });

test('the Google tag is in the <head> of every page, and visits count straight away', async ({
  page,
  request,
}) => {
  // The page HTML itself (what "View page source" shows)
  for (const path of ['/', '/books', '/title/dune', '/cookies']) {
    const html = await (await request.get(path)).text();
    const head = html.slice(0, html.indexOf('</head>'));
    expect(head).toMatch(/<script[^>]*src="https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-TEST12345"/);
    expect(head).toMatch(/<script[^>]*nonce="[^"]+"[^>]*src="https:\/\/www\.googletagmanager\.com/);
    expect(head).toContain("gtag('config'");
  }
  await open(page, '/');
  await expect(banner(page)).toBeVisible();
  expect(gtmRequests[0]).toContain('id=G-TEST12345');
  // No click needed: the page view is sent
  await expect.poll(async () => (await events(page, 'page_view')).length).toBeGreaterThan(0);
  const all = await sent(page);
  expect(all.find((a) => a[0] === 'config')[2]).toMatchObject({
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  expect(all.find((a) => a[0] === 'consent' && a[1] === 'default')[2]).toEqual({
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'granted',
  });
  // "OK" just hides the notice, and it stays hidden
  await banner(page).getByRole('button', { name: 'OK' }).click();
  await expect(banner(page)).toBeHidden();
  await open(page, '/books');
  await expect(banner(page)).toBeHidden();
  await expect.poll(async () => JSON.stringify(await events(page, 'page_view'))).toContain('/books');
});

test('Turn off: nothing more is sent, also after reloading', async ({ page, context }) => {
  await open(page, '/');
  await banner(page).getByRole('button', { name: 'Turn off' }).click();
  await expect(banner(page)).toBeHidden();
  expect(await page.evaluate(() => window['ga-disable-G-TEST12345'])).toBe(true);
  await open(page, '/title/dune');
  await page.waitForTimeout(600);
  expect(await events(page, 'page_view')).toEqual([]);
  expect(await events(page, 'view_item')).toEqual([]);
  const consent = (await sent(page)).find((a) => a[0] === 'consent' && a[1] === 'default');
  expect(consent[2].analytics_storage).toBe('denied');
  expect(await page.evaluate(() => window['ga-disable-G-TEST12345'])).toBe(true);
  await expect(banner(page)).toBeHidden();
  expect((await context.cookies()).some((c) => c.name.startsWith('_ga'))).toBe(false);
});

test('Global Privacy Control turns it off automatically', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'globalPrivacyControl', { get: () => true }),
  );
  await open(page, '/');
  await expect(banner(page)).toBeHidden();
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window['ga-disable-G-TEST12345'])).toBe(true);
  expect(await events(page, 'page_view')).toEqual([]);
});

test('Page views and events are cleaned', async ({ page }) => {
  await open(page, '/');
  await expect.poll(async () => (await events(page, 'page_view')).length).toBeGreaterThan(0);

  // A search for an email: the address and title must not contain it
  await open(page, '/search?q=someone%40example.com');
  await expect.poll(async () => (await events(page, 'search_no_results')).length).toBe(1);
  const text = JSON.stringify(await sent(page));
  expect(text).not.toContain('someone');
  expect(text).not.toContain('example.com');

  // A search that matches the catalogue: the words are sent
  await open(page, '/search?q=Dune');
  await expect
    .poll(async () => (await events(page, 'search')).map((e) => e[2].search_term))
    .toContain('dune');

  // Reset-password tokens never leave the browser (not even in the first, early setup)
  await open(page, '/reset-password?token=SECRET-TOKEN-123');
  await expect.poll(async () => JSON.stringify(await events(page, 'page_view'))).toContain('/reset-password');
  expect(JSON.stringify(await sent(page))).not.toContain('SECRET-TOKEN-123');

  // Title page: view_item with catalogue fields only
  await open(page, '/title/dune');
  await expect.poll(async () => (await events(page, 'view_item')).map((e) => e[2].item_id)).toContain('dune');

  // Admin pages are never tracked
  await open(page, '/admin');
  await page.waitForTimeout(600);
  expect(JSON.stringify(await sent(page))).not.toContain('/admin');
});

test('Profiles are sent without the username; Cookie settings can turn it off', async ({ page }) => {
  await open(page, '/');
  await devLogin(page, 'analytics-tester@example.com');
  const username = new URL(page.url()).pathname.split('/')[2];
  await expect.poll(async () => JSON.stringify(await events(page, 'page_view'))).toContain('/u/[user]');
  const text = JSON.stringify(await sent(page));
  expect(text).not.toContain(username);
  expect(text).not.toContain('analytics-tester');

  await page.getByRole('button', { name: 'Cookie settings' }).click();
  await expect(banner(page)).toContainText('Right now: On');
  await banner(page).getByRole('button', { name: 'Turn off' }).click();
  expect(await page.evaluate(() => window['ga-disable-G-TEST12345'])).toBe(true);
  const last = (await sent(page)).filter((a) => a[0] === 'consent').at(-1);
  expect(last).toEqual(['consent', 'update', { analytics_storage: 'denied' }]);
  // Nothing new is queued after declining (moving around inside the site)…
  const count = (await sent(page)).length;
  await page.locator('nav.main').getByRole('link', { name: 'Books' }).click();
  await expect(page).toHaveURL(/\/books/);
  await page.waitForTimeout(600);
  expect((await sent(page)).length).toBe(count);
  // …and after a fresh page load the tag stays switched off
  await open(page, '/movies');
  await page.waitForTimeout(600);
  expect(await events(page, 'page_view')).toEqual([]);
  expect(await page.evaluate(() => window['ga-disable-G-TEST12345'])).toBe(true);
  expect((await page.context().cookies()).some((c) => c.name.startsWith('_ga'))).toBe(false);
  // And it can be turned back on
  await page.getByRole('button', { name: 'Cookie settings' }).click();
  await banner(page).getByRole('button', { name: 'Turn on' }).click();
  await page.locator('nav.main').getByRole('link', { name: 'Books' }).click();
  await expect.poll(async () => JSON.stringify(await events(page, 'page_view'))).toContain('/books');
});

test('Sign-up start and completion are counted, without personal details', async ({ page }) => {
  await open(page, '/');
  const email = `ga-${Date.now()}@example.com`;
  await signUp(page, { name: 'Analytics Person', email });
  await expect.poll(async () => (await events(page, 'sign_up')).length).toBe(1);
  expect((await events(page, 'sign_up'))[0][2]).toMatchObject({ method: 'email' });
  const text = JSON.stringify(await sent(page));
  expect(text).not.toContain(email);
  expect(text).not.toContain('Analytics Person');
  // The temporary cookie is gone
  expect((await page.context().cookies()).some((c) => c.name === 'pp_ev')).toBe(false);
});

test('The security header allows only Google Analytics', async ({ request }) => {
  const res = await request.get('/');
  const csp = res.headers()['content-security-policy'];
  expect(csp).toContain('script-src');
  expect(csp).toContain('https://www.googletagmanager.com');
  expect(csp).toContain('https://*.google-analytics.com');
  expect(csp).not.toContain('doubleclick');
});

test('Feature events are counted, and none carry personal details', async ({ page, isMobile }) => {
  test.skip(isMobile, 'one run is enough');
  test.setTimeout(240_000);
  // Record everything pushed to Google's queue, across full page loads.
  const log = [];
  await page.exposeFunction('__record', (e) => log.push(e));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'dataLayer', {
      configurable: true,
      get() {
        return this.__dl;
      },
      set(v) {
        this.__dl = v;
        const push = v.push.bind(v);
        v.push = (...a) => {
          window.__record(JSON.parse(JSON.stringify(Array.from(a[0]))));
          return push(...a);
        };
      },
    });
  });
  const names = () => log.filter((a) => a[0] === 'event').map((a) => a[1]);
  const params = (n) => log.filter((a) => a[0] === 'event' && a[1] === n).map((a) => a[2]);

  const s = Date.now();
  const email = `feature-${s}@example.com`;
  await open(page, '/');
  await devLogin(page, email);

  // Quiz → recommendation click → title page
  await open(page, '/quiz');
  for (let i = 0; i < 6; i++) {
    await page.locator('.opt').first().click();
    await page.locator('.qfoot .btn-p').click();
  }
  await expect(page.locator('.quizpicks .tc').first()).toBeVisible();
  await page.locator('.quizpicks .tc').first().click();
  await expect(page).toHaveURL(/\/title\//);
  await page.waitForLoadState('networkidle');
  await expect
    .poll(() => names())
    .toEqual(expect.arrayContaining(['quiz_start', 'quiz_complete', 'view_item']));
  expect(params('select_content')[0]).toMatchObject({ list_name: 'quiz_picks' });

  // Favourite, rating, where-to, new playlist from the title page
  await open(page, '/title/dune');
  await page.getByRole('button', { name: 'Add to all-time favourites' }).click();
  await expect.poll(() => names()).toContain('add_to_favourites');
  await page.getByRole('radio', { name: '4 stars' }).click();
  await expect.poll(() => names()).toContain('rate_title');
  const popup = page.waitForEvent('popup');
  await page.locator('.whereto a').first().click();
  await (await popup).close();
  await expect.poll(() => params('where_to_click').length).toBe(1);
  await page.getByRole('button', { name: 'Add to Playlist' }).click();
  await page.getByLabel('New playlist name').fill(`Secret list ${s}`);
  await page.getByRole('button', { name: 'Create & add' }).click();
  await expect
    .poll(() => params('playlist_create'))
    .toContainEqual(expect.objectContaining({ source: 'title_page' }));

  // Genres and the Bollywood switch
  await open(page, '/movies/comedy?region=bollywood');
  await expect
    .poll(() => params('genre_select'))
    .toContainEqual(expect.objectContaining({ section: 'movies', genre: 'comedy', region: 'bollywood' }));

  // Community: post, view, comment
  await open(page, '/community');
  await page.locator('.compose .fakein').click();
  const form = page.getByRole('form', { name: 'New post' });
  await form.getByLabel('Title', { exact: true }).fill(`My private heading ${s}`);
  await form.getByLabel(/Your post/).fill(`Personal words ${s}`);
  await form.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page).toHaveURL(/\/community\/p\//);
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Your comment').fill(`A comment ${s}`);
  await page.getByRole('button', { name: 'Comment', exact: true }).click();
  await expect
    .poll(() => names())
    .toEqual(expect.arrayContaining(['post_create', 'post_view', 'comment_create']));

  // Challenges
  await open(page, '/community/challenges/30-day-reading');
  await page.getByRole('button', { name: 'Join challenge' }).click();
  await expect
    .poll(() => params('challenge_join'))
    .toContainEqual({
      challenge: '30-day-reading',
      page_location: expect.any(String),
    });

  // Playlists page: create (ends in a redirect, so it's counted on the next page), then share
  await open(page, '/playlists');
  await page.locator('.phero').getByRole('button', { name: 'Create New Playlist' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill(`Secret list two ${s}`);
  await dialog.getByRole('button', { name: 'Create playlist' }).click();
  await expect(page).toHaveURL(/\/playlists\/.+\?created=1$/);
  await expect
    .poll(() => params('playlist_create'))
    .toContainEqual(expect.objectContaining({ source: 'playlists_page' }));
  expect(params('playlist_create_click')).toContainEqual(
    expect.objectContaining({ source: 'playlists_page' }),
  );
  page.once('dialog', (d) => d.dismiss());
  await page.getByRole('button', { name: 'Share' }).click();
  await expect.poll(() => names()).toContain('playlist_share');

  // Quick search in the header
  await page.getByRole('search').first().getByRole('searchbox').fill('Dune');
  await page.locator('.drop.open .sr').first().click();
  await expect
    .poll(() => params('search'))
    .toContainEqual(expect.objectContaining({ search_term: 'dune', source: 'quick_search' }));

  // Nothing personal anywhere in what would have been sent
  const text = JSON.stringify(log);
  for (const secret of [
    email,
    'feature-',
    `Secret list`,
    `My private heading`,
    'Personal words',
    'A comment',
  ])
    expect(text).not.toContain(secret);
  expect(text).not.toMatch(/\/u\/(?!\[user\])/);
  expect(text).not.toMatch(/\/playlists\/(?!\[id\])[\w-]+/);
  expect(text).not.toMatch(/\/community\/p\/(?!\[post\])/);
});

test('Confirming an email is counted, and the link’s code is never sent', async ({ page, isMobile }) => {
  test.skip(isMobile, 'one run is enough');
  await open(page, '/');
  await signUp(page, { name: 'Confirm Counter' });
  const bar = page.getByRole('region', { name: 'Confirm your email' });
  await bar.getByRole('button', { name: 'Resend email' }).click();
  await expect.poll(async () => (await events(page, 'verification_resend')).length).toBe(1);
  const href = await bar.getByRole('link', { name: 'Open confirmation link' }).getAttribute('href');
  const url = new URL(href);
  const token = url.searchParams.get('token');

  // Arrive from the email link (a full page load), confirm
  await open(page, `${url.pathname}${url.search}`);
  await expect.poll(async () => JSON.stringify(await events(page, 'page_view'))).toContain('/verify-email');
  expect(JSON.stringify(await sent(page))).not.toContain(token);
  await page.getByRole('button', { name: 'Confirm my email' }).click();
  await expect(page.getByRole('heading', { name: 'Email confirmed' })).toBeVisible();
  await expect.poll(async () => (await events(page, 'email_confirmed')).length).toBe(1);
  const text = JSON.stringify(await sent(page));
  expect(text).not.toContain(token);
  expect(text).not.toContain('Confirm Counter');
});
