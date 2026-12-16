import { describe, expect, it } from 'vitest';
import { cspFor } from '../../proxy';
import { likeEscape } from '@/lib/request';

describe('content security policy', () => {
  const csp = cspFor('abc123');
  const directive = (name) => csp.split('; ').find((d) => d.startsWith(`${name} `));
  it('only runs scripts with this request’s nonce', () => {
    expect(directive('script-src')).toContain("'nonce-abc123'");
    expect(directive('script-src')).toContain("'strict-dynamic'");
    expect(directive('script-src')).not.toContain("'unsafe-inline'");
  });
  it('keeps the other protections', () => {
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("base-uri 'self'");
  });
});

describe('LIKE escaping', () => {
  it('makes % and _ literal', () => {
    expect(likeEscape('50%_off')).toBe('50\\%\\_off');
    expect(likeEscape('a\\b')).toBe('a\\\\b');
  });
});
