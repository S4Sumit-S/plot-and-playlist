import { describe, expect, it } from 'vitest';
import { escapeHtml, resetPasswordMessage, verifyEmailMessage } from '@/lib/email-templates';

describe('emails', () => {
  const link = 'https://www.example.com/verify-email?token=abc123';
  it('escape anything people typed', () => {
    const m = verifyEmailMessage({ name: '<script>alert(1)</script> Smith', link });
    expect(m.html).not.toContain('<script>');
    expect(m.html).toContain('&lt;script&gt;');
    expect(escapeHtml(`"'&<>`)).toBe('&quot;&#39;&amp;&lt;&gt;');
  });
  it('greet by first name only, and include the link in both versions', () => {
    const m = verifyEmailMessage({ name: 'Priya Sharma', link });
    expect(m.text).toContain('Hi Priya,');
    expect(m.text).not.toContain('Sharma');
    expect(m.text).toContain(link);
    expect(m.html).toContain(link);
    expect(m.subject).toMatch(/Confirm your email/);
  });
  it('reset emails say how long the link works', () => {
    const m = resetPasswordMessage({ name: '', link });
    expect(m.text).toMatch(/^Hi,/);
    expect(m.text).toContain('within an hour');
    expect(m.html).toContain('Choose a new password');
  });
});
