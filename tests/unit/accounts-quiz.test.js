import { describe, it, expect } from 'vitest';
import {
  hashPassword,
  verifyPassword,
  passwordProblem,
  passwordStrength,
  newToken,
  hashToken,
  normaliseEmail,
} from '@/lib/passwords';
import { cleanAnswers, storyVibe, answeredCount, QUESTIONS } from '@/lib/quiz';
import { THEMES, themeByKey, themeFor } from '@/lib/playlist-themes';

describe('passwords', () => {
  it('hashes with a random salt and verifies', async () => {
    const a = await hashPassword('Rainy sunday 7');
    const b = await hashPassword('Rainy sunday 7');
    expect(a).toMatch(/^scrypt\$16384\$8\$1\$/);
    expect(a).not.toBe(b);
    expect(await verifyPassword('Rainy sunday 7', a)).toBe(true);
    expect(await verifyPassword('rainy sunday 7', a)).toBe(false);
    expect(await verifyPassword('anything', null)).toBe(false);
    expect(await verifyPassword('anything', 'garbage')).toBe(false);
  });

  it('refuses short, common and personal passwords', () => {
    expect(passwordProblem('short1')).toMatch(/at least 8/);
    expect(passwordProblem('x'.repeat(129))).toMatch(/at most 128/);
    expect(passwordProblem('Password1')).toMatch(/too common/);
    expect(passwordProblem('aaaaaaaaaa')).toMatch(/too easy/);
    expect(passwordProblem('ashareader99', { email: 'asha@x.com', name: 'Asha Reader' })).toMatch(/name/);
    expect(passwordProblem('Correct horse battery 9', { email: 'asha@x.com' })).toBeNull();
  });

  it('rates strength for the meter', () => {
    expect(passwordStrength('')).toBe(0);
    expect(passwordStrength('password1')).toBe(0);
    expect(passwordStrength('abcdefgh')).toBe(1);
    expect(passwordStrength('Correct horse battery 9!')).toBe(4);
  });

  it('makes reset tokens and stores only their hash', () => {
    const { token, hash } = newToken();
    expect(token.length).toBeGreaterThan(40);
    expect(hash).toBe(hashToken(token));
    expect(hash).toHaveLength(64);
    expect(normaliseEmail('  Asha@Example.COM ')).toBe('asha@example.com');
  });
});

describe('Story Vibe quiz', () => {
  it('has the six questions from the design', () => {
    expect(QUESTIONS.map((q) => q.step)).toEqual([
      'Your Genres',
      'Your Mood',
      'Storytelling Style',
      'Your Preferred Format',
      'What You Love',
      'Recommendation Style',
    ]);
  });

  it('drops unknown answers', () => {
    const a = cleanAnswers({ genres: ['romance', 'nope', 'romance'], mood: 'cozy', hacker: ['x'] });
    expect(a.genres).toEqual(['romance']);
    expect(a.mood).toEqual([]);
    expect(Object.keys(a)).toHaveLength(6);
    expect(answeredCount(a)).toBe(1);
  });

  it('names the vibe from the first genre and mood', () => {
    expect(storyVibe({ genres: ['romance'], mood: ['cozy'] }).name).toBe('The Cosy Romantic');
    expect(storyVibe({ genres: ['mystery'], mood: ['spooked'] }).name).toBe('The Midnight Sleuth');
    expect(storyVibe({}).name).toBe('The Story Explorer');
    const v = storyVibe({ genres: ['thriller', 'mystery'], mood: ['edge'], format: ['Book', 'Series'] });
    expect(v.summary).toBe(
      'You’re drawn to Thriller & Psychological and Mystery & Crime, and want stories that feel gripping. Your sweet spot: books and series.',
    );
  });
});

describe('playlist covers', () => {
  it('maps theme keys and backgrounds both ways', () => {
    expect(themeByKey('ocean').art).toBe('compass');
    expect(themeByKey('nope')).toBe(THEMES[0]);
    expect(themeFor(themeByKey('night').background)).toBe('night');
    expect(themeFor('linear-gradient(red, blue)')).toBeNull();
  });
});
