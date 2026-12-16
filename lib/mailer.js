// Sends emails through Resend when AUTH_RESEND_KEY and EMAIL_FROM are set in .env.
// Without them (e.g. on your computer) the email is printed in the terminal instead, so you can
// still open reset links while developing.
export const emailConfigured = () => Boolean(process.env.AUTH_RESEND_KEY && process.env.EMAIL_FROM);

export async function sendEmail({ to, subject, text, html }) {
  if (!emailConfigured()) {
    // On the live site, never print emails: they can hold password-reset links, and logs are kept.
    if (process.env.NODE_ENV === 'production') {
      console.warn(`✖ Email not sent (no email service set up): ${subject}`);
      return { sent: false };
    }
    console.log(
      `\n✉  Email (not sent: no email service configured)\n   To: ${to}\n   Subject: ${subject}\n\n${text}\n`,
    );
    return { sent: false };
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.AUTH_RESEND_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, text, html }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    // Logs keep only the email's domain, not the whole address.
    const where = String(to).split('@')[1] || 'unknown';
    console.error(`✖ Email to …@${where} failed: ${res.status} ${await res.text().catch(() => '')}`);
    return { sent: false };
  }
  return { sent: true };
}

/** The site's own address for links in emails, e.g. https://plotandplaylist.com */
export function siteUrl() {
  const env = process.env;
  // Vercel tells the app its own address (never taken from the visitor's request, which could be forged).
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : null;
  return (env.AUTH_URL || env.SITE_URL || vercel || 'http://localhost:3000').replace(/\/$/, '');
}
