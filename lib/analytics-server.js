import { cookies } from 'next/headers';
import { SERVER_EVENTS, SERVER_EVENT_COOKIE } from './analytics';

/**
 * For actions that end in a redirect (sign-up, new playlist): leaves the event's name in a 2-minute
 * cookie so the next page can count it, if the visitor accepted analytics. Holds nothing about the user.
 */
export async function queueEvent(name, source) {
  if (!Object.hasOwn(SERVER_EVENTS, name)) return;
  try {
    const jar = await cookies();
    const item = source && /^[a-z_]{1,30}$/.test(source) ? `${name}:${source}` : name;
    const prev = (jar.get(SERVER_EVENT_COOKIE)?.value || '').split(',').filter(Boolean).slice(-3);
    jar.set(SERVER_EVENT_COOKIE, [...prev, item].join(','), {
      path: '/',
      maxAge: 120,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      httpOnly: false, // the browser script reads and deletes it
    });
  } catch {
    /* counting must never break the action */
  }
}
