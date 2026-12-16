import { describe, expect, it } from 'vitest';
import {
  EVENTS,
  cleanParams,
  cleanPath,
  cleanReferrer,
  cleanSearchTerm,
  cleanTitle,
  isUntracked,
} from '@/lib/analytics';

describe('search words (rules 1 + 2)', () => {
  it('sends words that matched the catalogue', () => {
    expect(cleanSearchTerm('  The Alchemist ', 4)).toBe('the alchemist');
    expect(cleanSearchTerm('Chetan Bhagat', 12)).toBe('chetan bhagat');
    expect(cleanSearchTerm('2001 a space odyssey', 1)).toBe('2001 a space odyssey');
    expect(cleanSearchTerm('1917', 2)).toBe('1917');
  });
  it('rule 1: never when nothing matched', () => {
    expect(cleanSearchTerm('priya sharma', 0)).toBeNull();
    expect(cleanSearchTerm('dune', undefined)).toBeNull();
  });
  it('rule 2: never emails, long numbers or web addresses, even with results', () => {
    expect(cleanSearchTerm('me@example.com', 3)).toBeNull();
    expect(cleanSearchTerm('dune 9876543210', 3)).toBeNull();
    expect(cleanSearchTerm('dune 98765 43210', 3)).toBeNull();
    expect(cleanSearchTerm('call 987-654-3210', 3)).toBeNull();
    expect(cleanSearchTerm('12345', 3)).toBeNull();
    expect(cleanSearchTerm('https://evil.test/x', 3)).toBeNull();
    expect(cleanSearchTerm('www.something', 3)).toBeNull();
    expect(cleanSearchTerm('mysite.com', 3)).toBeNull();
  });
  it('is cut to 50 characters', () => {
    expect(cleanSearchTerm('a'.repeat(80), 1)).toHaveLength(50);
  });
});

describe('event fields', () => {
  it('drops unknown events', () => {
    expect(cleanParams('steal_data', { email: 'x@y.z' })).toBeNull();
  });
  it('drops fields that are not on the list, and bad values', () => {
    expect(
      cleanParams('view_item', {
        content_type: 'movie',
        item_id: 'dune',
        genre: 'scifi',
        region: 'hollywood',
        email: 'me@x.com',
        name: 'Priya',
      }),
    ).toEqual({ content_type: 'movie', item_id: 'dune', genre: 'scifi', region: 'hollywood' });
    expect(cleanParams('view_item', { content_type: 'podcast', item_id: 'Not A Slug!' })).toEqual({});
    expect(cleanParams('review_submit', { rating: 7, has_text: 'yes' })).toEqual({});
    expect(cleanParams('review_submit', { rating: 4.5, has_text: true })).toEqual({
      rating: 4.5,
      has_text: true,
    });
  });
  it('applies the search rules inside the search event', () => {
    expect(cleanParams('search', { search_term: 'Dune', results: 3, search_type: 'all' })).toEqual({
      search_term: 'dune',
      results: 3,
      search_type: 'all',
    });
    expect(cleanParams('search', { search_term: 'a@b.com', results: 3 })).toEqual({ results: 3 });
    expect(cleanParams('search_no_results', { search_term: 'secret', search_type: 'book' })).toEqual({
      search_type: 'book',
    });
  });
  it('no event carries a free-text field', () => {
    for (const fields of Object.values(EVENTS))
      for (const f of fields)
        expect(['name', 'email', 'username', 'body', 'heading', 'user_id']).not.toContain(f);
  });
});

describe('page addresses', () => {
  it('removes usernames, ids, tokens and search words', () => {
    expect(cleanPath('/u/priya_reads')).toBe('/u/[user]');
    expect(cleanPath('/u/priya_reads/followers')).toBe('/u/[user]/followers');
    expect(cleanPath('/playlists/abc123')).toBe('/playlists/[id]');
    expect(cleanPath('/community/p/xyz789')).toBe('/community/p/[post]');
    expect(cleanPath('/reset-password', '?token=SECRET')).toBe('/reset-password');
    expect(cleanPath('/verify-email', '?token=SECRET')).toBe('/verify-email');
    expect(cleanPath('/verify-email', '?confirmed=1&utm_source=x')).toBe('/verify-email');
    expect(cleanPath('/search', '?q=my+name&type=BOOK')).toBe('/search?type=BOOK');
    expect(cleanPath('/login', '?callbackUrl=%2Fu%2Fpriya&email=a@b.com')).toBe('/login');
  });
  it('keeps safe, useful details', () => {
    expect(cleanPath('/movies/comedy', '?region=bollywood')).toBe('/movies/comedy?region=bollywood');
    expect(cleanPath('/profile', '?tab=badges')).toBe('/profile?tab=badges');
    expect(cleanPath('/', '?utm_source=instagram&utm_medium=social&fbclid=123')).toBe(
      '/?utm_source=instagram&utm_medium=social',
    );
    expect(cleanPath('/title/dune')).toBe('/title/dune');
  });
  it('replaces odd segments', () => {
    expect(cleanPath('/something/me@example.com')).toBe('/something/[x]');
  });
  it('never tracks admin or api pages', () => {
    expect(isUntracked('/admin')).toBe(true);
    expect(isUntracked('/admin/events')).toBe(true);
    expect(isUntracked('/api/search')).toBe(true);
    expect(isUntracked('/administrator-fan-club')).toBe(false);
  });
});

describe('page titles and referrers', () => {
  it('keeps catalogue titles, hides people and their writing', () => {
    expect(cleanTitle('/title/dune', 'Dune · The Plot & Playlist')).toBe('Dune · The Plot & Playlist');
    expect(cleanTitle('/u/priya', 'Priya Sharma · The Plot & Playlist')).toBe(
      'Member profile · The Plot & Playlist',
    );
    expect(cleanTitle('/search', 'Search: my secret')).toBe('Search · The Plot & Playlist');
    expect(cleanTitle('/playlists/abc', 'Cry Night Picks')).toBe('Playlist · The Plot & Playlist');
    expect(cleanTitle('/community/p/abc', 'My private rant')).toBe('Community post · The Plot & Playlist');
    expect(cleanTitle('/notifications', 'Notifications')).toBe('Notifications · The Plot & Playlist');
    expect(cleanTitle('/verify-email', 'Confirm your email')).toBe('Confirm email · The Plot & Playlist');
  });
  it('cleans referrers', () => {
    const o = 'https://plot.example';
    expect(cleanReferrer('https://www.instagram.com/some/path?x=1', o)).toBe('https://www.instagram.com/');
    expect(cleanReferrer(`${o}/reset-password?token=abc`, o)).toBe(`${o}/reset-password`);
    expect(cleanReferrer(`${o}/verify-email?token=abc`, o)).toBe(`${o}/verify-email`);
    expect(cleanReferrer('https://mail.google.com/mail/u/0/#inbox/abc', o)).toBe('https://mail.google.com/');
    expect(cleanReferrer(`${o}/u/priya`, o)).toBe(`${o}/u/[user]`);
    expect(cleanReferrer('', o)).toBe('');
  });
});

describe('the Google tag setup in <head>', async () => {
  const { gaHeadScript } = await import('@/lib/analytics');
  const vm = await import('node:vm');
  const run = (pathname, { stored = null, gpc = false } = {}) => {
    const dataLayer = [];
    const window = { dataLayer };
    const ctx = {
      window,
      dataLayer,
      location: { pathname, search: '?token=SECRET', origin: 'https://www.example.com', protocol: 'https:' },
      localStorage: { getItem: () => stored },
      navigator: { globalPrivacyControl: gpc },
    };
    vm.runInNewContext(gaHeadScript('G-TEST12345'), ctx);
    const calls = dataLayer.map((a) => Array.from(a));
    return { calls, off: window['ga-disable-G-TEST12345'] };
  };
  it('refuses anything that is not a Measurement ID', () => {
    expect(gaHeadScript('</script><script>alert(1)')).toBe('');
  });
  it('is on by default, with advertising off and a cleaned first address', () => {
    const { calls, off } = run('/reset-password');
    expect(off).toBe(false);
    expect(calls.find((c) => c[0] === 'consent')[2]).toMatchObject({
      analytics_storage: 'granted',
      ad_storage: 'denied',
    });
    const config = calls.find((c) => c[0] === 'config')[2];
    expect(config.page_location).toBe('https://www.example.com/reset-password');
    expect(JSON.stringify(calls)).not.toContain('SECRET');
    expect(run('/u/priya').calls.find((c) => c[0] === 'config')[2].page_location).toBe(
      'https://www.example.com/u/[user]',
    );
  });
  it('stays off after "Turn off", with Global Privacy Control, and on admin pages', () => {
    expect(run('/', { stored: 'denied' }).off).toBe(true);
    expect(run('/', { gpc: true }).off).toBe(true);
    expect(run('/', { gpc: true, stored: 'granted' }).off).toBe(false);
    expect(run('/admin/users').off).toBe(true);
  });
});
