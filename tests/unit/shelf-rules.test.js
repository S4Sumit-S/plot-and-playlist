import { describe, it, expect } from 'vitest';
import {
  allowedStatuses,
  shelfLabel,
  applyStatus,
  progressPercent,
  progressText,
  goalPace,
  goalMessage,
  usernameProblem,
} from '@/lib/shelf-rules';
import { poolConfig } from '@/db/connection';

const D = (s) => new Date(s);

describe('shelves', () => {
  it('movies only have Want and Watched', () => {
    expect(allowedStatuses('MOVIE')).toEqual(['WANT', 'FINISHED']);
    expect(allowedStatuses('BOOK')).toHaveLength(4);
    expect(shelfLabel('MOVIE', 'FINISHED')).toBe('Watched');
    expect(shelfLabel('Book', 'IN_PROGRESS')).toBe('Reading');
    expect(shelfLabel('SERIES', 'DROPPED')).toBe('Dropped');
  });

  it('starting sets a start date, finishing sets a finish date and full progress', () => {
    const start = applyStatus(null, 'IN_PROGRESS', 'BOOK', D('2026-03-01'));
    expect(start.startedAt).toEqual(D('2026-03-01'));
    expect(start.finishedAt).toBeNull();
    const done = applyStatus(
      { ...start, status: 'IN_PROGRESS', progress: 40 },
      'FINISHED',
      'BOOK',
      D('2026-03-09'),
    );
    expect(done).toMatchObject({ startedAt: D('2026-03-01'), finishedAt: D('2026-03-09'), progress: 100 });
  });

  it('finishing a series jumps to the last episode; going back to Want clears dates', () => {
    const s = applyStatus({ status: 'IN_PROGRESS', progress: 3, progressOf: 8 }, 'FINISHED', 'SERIES');
    expect(s.progress).toBe(8);
    const back = applyStatus({ ...s, status: 'FINISHED' }, 'WANT', 'SERIES');
    expect(back).toMatchObject({ startedAt: null, finishedAt: null, progress: null });
  });

  it('re-saving a finished title keeps its original finish date', () => {
    const first = D('2025-12-31');
    const again = applyStatus({ status: 'FINISHED', finishedAt: first }, 'FINISHED', 'BOOK', D('2026-02-02'));
    expect(again.finishedAt).toEqual(first);
  });

  it('progress bars and labels', () => {
    expect(progressPercent({ status: 'IN_PROGRESS', progress: 65 }, 'BOOK')).toBe(65);
    expect(progressPercent({ status: 'IN_PROGRESS', progress: 3, progressOf: 6 }, 'SERIES')).toBe(50);
    expect(progressPercent({ status: 'FINISHED' }, 'SERIES')).toBe(100);
    expect(progressPercent({ status: 'IN_PROGRESS', progress: 140 }, 'BOOK')).toBe(100);
    expect(progressText({ status: 'IN_PROGRESS', progress: 3, progressOf: 6 }, 'SERIES')).toBe('Ep 3 / 6');
    expect(progressText({ status: 'IN_PROGRESS', progress: 20 }, 'BOOK')).toBe('20%');
  });
});

describe('reading goal', () => {
  it('works out pace through the year', () => {
    const july = D('2026-07-02T12:00:00');
    expect(goalPace(24, 12, july)).toMatchObject({ expected: 12, diff: 0, percent: 50, remaining: 12 });
    expect(goalPace(24, 15, july).diff).toBe(3);
    expect(goalMessage(24, 15, july)).toMatch(/3 books ahead/);
    expect(goalMessage(24, 10, july)).toMatch(/2 behind/);
    expect(goalMessage(10, 12, july)).toMatch(/Goal reached/);
    expect(goalPace(10, 12, july).percent).toBe(100);
  });
});

describe('usernames', () => {
  it('accepts simple handles and rejects the rest', () => {
    expect(usernameProblem('sumit_99')).toBeNull();
    expect(usernameProblem('ab')).toMatch(/3–24/);
    expect(usernameProblem('Has Space')).toMatch(/3–24/);
    expect(usernameProblem('a'.repeat(25))).toMatch(/3–24/);
    expect(usernameProblem('admin')).toMatch(/reserved/);
    expect(usernameProblem('undefined')).toMatch(/reserved/);
  });
});

describe('database connection settings', () => {
  it('passes SSL explicitly for Neon-style URLs (no pg warning) and verifies certificates', () => {
    const c = poolConfig({
      DATABASE_URL: 'postgresql://u:p@ep-x.neon.tech/db?sslmode=require&channel_binding=require',
    });
    expect(c.connectionString).toBe('postgresql://u:p@ep-x.neon.tech/db');
    expect(c.ssl).toEqual({ rejectUnauthorized: true });
  });

  it('uses no SSL for a local database, and respects the overrides', () => {
    expect(poolConfig({ DATABASE_URL: 'postgresql://u:p@localhost:5432/db' }).ssl).toBeUndefined();
    expect(poolConfig({ DATABASE_URL: 'postgresql://u@localhost/db?sslmode=disable' }).ssl).toBeUndefined();
    const c = poolConfig({
      DATABASE_URL: 'postgresql://h/db',
      DATABASE_SSL: 'true',
      DATABASE_SSL_VERIFY: 'false',
      DATABASE_POOL_MAX: '3',
    });
    expect(c).toMatchObject({ ssl: { rejectUnauthorized: false }, max: 3 });
    expect(() => poolConfig({})).toThrow(/DATABASE_URL/);
  });
});
