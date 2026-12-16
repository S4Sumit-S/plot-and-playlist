// The site's emails: one simple, branded layout that works in Gmail, Outlook and phone mail apps.
// Everything people typed (like their name) is escaped. Emails hold no personal details beyond a greeting,
// and no images (many inboxes block them, and they can be used to track opens).

export const escapeHtml = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

const WINE = '#7a1530';
const INK = '#2b1118';
const MUTED = '#7b6268';
const PAGE = '#fdf5f3';

/** Only the first name, trimmed, so emails say "Hi Priya," and never echo anything long. */
const firstName = (name) =>
  String(name || '')
    .trim()
    .split(/\s+/)[0]
    .slice(0, 40);

function layout({ preheader, heading, paragraphs, button, footnote }) {
  const p = (t) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:${INK};">${t}</p>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background:${PAGE};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAGE};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;border:1px solid #f0dfe0;">
<tr><td style="padding:28px 32px 8px;font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:bold;color:${WINE};">The Plot &amp; Playlist</td></tr>
<tr><td style="padding:8px 32px 8px;font-family:Arial,Helvetica,sans-serif;">
<h1 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.3;color:${INK};">${escapeHtml(heading)}</h1>
${paragraphs.map(p).join('\n')}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;"><tr>
<td style="border-radius:999px;background:${WINE};">
<a href="${escapeHtml(button.href)}" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:999px;">${escapeHtml(button.label)}</a>
</td></tr></table>
<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:${MUTED};">If the button doesn’t work, copy this link into your browser:</p>
<p style="margin:0 0 24px;font-size:13px;line-height:1.5;word-break:break-all;"><a href="${escapeHtml(button.href)}" style="color:${WINE};">${escapeHtml(button.href)}</a></p>
<p style="margin:0 0 24px;font-size:13px;line-height:1.5;color:${MUTED};">${footnote}</p>
</td></tr>
</table>
<p style="margin:16px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:${MUTED};">The Plot &amp; Playlist · Where stories find their people</p>
</td></tr>
</table>
</body>
</html>`;
}

export function verifyEmailMessage({ name, link }) {
  const hi = firstName(name);
  return {
    subject: 'Confirm your email · The Plot & Playlist',
    text: `Hi${hi ? ` ${hi}` : ''},

Welcome to The Plot & Playlist! Please confirm this is your email address by opening this link (it works for 24 hours):

${link}

Once confirmed, you can post, comment, vote, join challenges and share playlists.

If you didn't create an account, you can ignore this email; nothing will happen.`,
    html: layout({
      preheader: 'Confirm your email to start posting and sharing.',
      heading: 'Confirm your email',
      paragraphs: [
        `Hi${hi ? ` ${escapeHtml(hi)}` : ''},`,
        'Welcome to The Plot &amp; Playlist! Please confirm this is your email address. Once confirmed, you can post, comment, vote, join challenges and share playlists.',
      ],
      button: { href: link, label: 'Confirm my email' },
      footnote:
        'This link works for 24 hours. If you didn’t create an account, you can ignore this email; nothing will happen.',
    }),
  };
}

export function resetPasswordMessage({ name, link }) {
  const hi = firstName(name);
  return {
    subject: 'Reset your password · The Plot & Playlist',
    text: `Hi${hi ? ` ${hi}` : ''},

Someone (hopefully you) asked to reset the password for your account. Open this link within an hour to choose a new password:

${link}

If you didn't ask for this, you can ignore this email; your password won't change.`,
    html: layout({
      preheader: 'Choose a new password (link works for 1 hour).',
      heading: 'Reset your password',
      paragraphs: [
        `Hi${hi ? ` ${escapeHtml(hi)}` : ''},`,
        'Someone (hopefully you) asked to reset the password for your account. Use the button within an hour to choose a new one.',
      ],
      button: { href: link, label: 'Choose a new password' },
      footnote:
        'If you didn’t ask for this, you can ignore this email; your password won’t change. Never share this link with anyone.',
    }),
  };
}
