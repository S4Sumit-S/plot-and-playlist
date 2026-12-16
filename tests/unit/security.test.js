import { describe, it, expect, afterEach, vi } from 'vitest';
import { safePath, ipFrom } from '@/lib/request';

vi.mock('@/lib/db', () => ({ db: {}, schema: {} }));

describe('security helpers', () => {
  it('safePath only allows paths on this site', () => {
    expect(safePath('/books/horror?view=all')).toBe('/books/horror?view=all');
    for (const bad of [
      '//evil.com',
      '/\\evil.com',
      '/\\/evil.com',
      'https://evil.com',
      'evil.com',
      '/a\nb',
      '/a\tb',
      null,
      42,
    ])
      expect(safePath(bad)).toBe('/');
    expect(safePath('/' + 'a'.repeat(600))).toBe('/');
  });

  it('ipFrom never trusts addresses a visitor could type', () => {
    const h = (o) => (name) => o[name];
    expect(ipFrom(h({ 'x-real-ip': '5.5.5.5', 'x-forwarded-for': '1.1.1.1' }))).toBe('5.5.5.5');
    expect(ipFrom(h({ 'x-forwarded-for': '1.1.1.1, 2.2.2.2' }))).toBe('2.2.2.2');
    expect(ipFrom(h({}))).toBe('local');
  });
});

describe('ADMIN_EMAIL', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('makes admins on your computer only', async () => {
    const { adminEmailFor } = await import('@/services/accounts');
    vi.stubEnv('ADMIN_EMAIL', 'Me@Example.com');
    vi.stubEnv('NODE_ENV', 'development');
    expect(adminEmailFor()).toBe('me@example.com');
    vi.stubEnv('NODE_ENV', 'production');
    expect(adminEmailFor()).toBeNull();
  });
});

describe('final security check (Phase 5)', async () => {
  const { csvCell } = await import('@/lib/csv');
  const { siteUrl } = await import('@/lib/mailer');

  it('spreadsheet cells can never start a formula', () => {
    expect(csvCell('=HYPERLINK("http://evil","x")')).toBe(`"'=HYPERLINK(""http://evil"",""x"")"`);
    expect(csvCell('+1')).toBe(`"'+1"`);
    expect(csvCell('@SUM(A1)')).toBe(`"'@SUM(A1)"`);
    expect(csvCell('Dune')).toBe('"Dune"');
    expect(csvCell(null)).toBe('""');
  });

  it('reset links use the configured address or Vercel’s, never the visitor’s', () => {
    const keep = { ...process.env };
    delete process.env.AUTH_URL;
    delete process.env.SITE_URL;
    process.env.VERCEL_PROJECT_PRODUCTION_URL = 'plot-and-playlist.vercel.app';
    expect(siteUrl()).toBe('https://plot-and-playlist.vercel.app');
    process.env.SITE_URL = 'https://example.com/';
    expect(siteUrl()).toBe('https://example.com');
    process.env = keep;
  });
});
