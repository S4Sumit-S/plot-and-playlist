// Google Analytics 4, done carefully.
//
// - The standard Google tag (gtag.js) is in the <head> of every page (see app/layout.js).
// - Analytics is on by default. A notice says so, and "Turn off" (or the browser's Global Privacy
//   Control signal) stops all sending and removes Google's cookies.
// - Only the events and fields listed below can ever be sent. Anything else is dropped, so a name,
//   email, username or anything someone typed can't leak by accident.
// - Web addresses and page titles are cleaned first (no reset tokens, usernames, search words, etc.).
//
// The pure helpers here (cleanPath, cleanTitle, cleanSearchTerm, cleanParams) are unit-tested.

/** The Measurement ID from Vercel (NEXT_PUBLIC_GA_ID). Anything that doesn't look like one turns analytics off. */
export const GA_ID = /^G-[A-Z0-9]{4,16}$/.test(process.env.NEXT_PUBLIC_GA_ID || '')
  ? process.env.NEXT_PUBLIC_GA_ID
  : null;

export const CONSENT_KEY = 'analytics-consent';
const CONSENT_EVENT = 'pp-consent';
export const OPEN_SETTINGS_EVENT = 'pp-open-consent';

/* ─────────────────────────── What may be sent ─────────────────────────── */

const oneOf =
  (...values) =>
  (v) =>
    values.includes(v) ? v : undefined;
const pattern = (re) => (v) => (typeof v === 'string' && re.test(v) ? v : undefined);
const int = (min, max) => (v) => (Number.isInteger(v) && v >= min && v <= max ? v : undefined);

const SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/;
/** Every field that can be sent, with the only values it may have. */
const FIELDS = {
  content_type: oneOf('book', 'movie', 'series'),
  item_id: pattern(SLUG), // a catalogue title's slug, e.g. "dune"
  genre: pattern(/^[a-z][a-z-]{0,29}$/),
  section: oneOf('books', 'movies'),
  region: oneOf('hollywood', 'bollywood'),
  list_name: pattern(/^[a-z][a-z_]{0,39}$/),
  item_count: int(0, 500),
  source: pattern(/^[a-z][a-z_]{0,29}$/),
  method: oneOf('email', 'google', 'apple'),
  vibe: pattern(/^[A-Za-z][A-Za-z '’-]{0,39}$/), // Story Vibe names are fixed by the site
  provider: pattern(/^[A-Za-z0-9][A-Za-z0-9 .+&'’()-]{0,39}$/), // "Netflix", "Prime Video", …
  rating: (v) => (typeof v === 'number' && v >= 0.5 && v <= 5 && (v * 2) % 1 === 0 ? v : undefined),
  has_text: (v) => (typeof v === 'boolean' ? v : undefined),
  results: int(0, 10000),
  search_type: oneOf('all', 'book', 'movie', 'series'),
  search_term: (v) => (typeof v === 'string' ? v : undefined), // cleaned separately (rules 1 + 2)
  challenge: pattern(SLUG),
};

/** Every event that can be sent, with the fields it may carry. */
export const EVENTS = {
  sign_up_start: [],
  sign_up: ['method'],
  verification_resend: [],
  email_confirmed: [],
  quiz_start: [],
  quiz_complete: ['vibe'],
  view_item_list: ['list_name', 'item_count'],
  select_content: ['list_name', 'content_type', 'item_id'],
  view_item: ['content_type', 'item_id', 'genre', 'region'],
  add_to_favourites: ['content_type', 'item_id'],
  where_to_click: ['provider', 'content_type', 'item_id'],
  playlist_create_click: ['source'],
  playlist_create: ['source'],
  playlist_save: [],
  playlist_share: [],
  post_view: [],
  post_like: [],
  comment_create: [],
  post_create: [],
  review_submit: ['content_type', 'rating', 'has_text'],
  rate_title: ['content_type', 'rating'],
  search: ['search_term', 'results', 'search_type', 'source'],
  search_no_results: ['search_type', 'source'],
  genre_select: ['section', 'genre', 'region'],
  challenge_join: ['challenge'],
};

/** Events a server action can ask the browser to send on the next page (they end in a redirect). */
export const SERVER_EVENTS = { sign_up: { method: 'email' }, playlist_create: {} };
export const SERVER_EVENT_COOKIE = 'pp_ev';

/**
 * Search words: Rule 1, only when the search found something in the catalogue.
 * Rule 2, never anything that looks like an email, a phone/ID number or a web address.
 * Returns the cleaned words, or null when they must not be sent.
 */
export function cleanSearchTerm(term, results) {
  if (typeof term !== 'string' || !(Number.isInteger(results) && results > 0)) return null;
  const t = term.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!t) return null;
  if (t.includes('@')) return null;
  // 5+ digits in a row, also when written with spaces, dots or dashes in between ("98765 43210")
  if (/\d{5,}/.test(t.replace(/(?<=\d)[\s.\-()/]+(?=\d)/g, ''))) return null;
  if (/:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|in|io|co|me|app|dev|uk|info)\b/.test(t)) return null;
  return t.slice(0, 50).trim();
}

/** Keeps only the allowed fields with allowed values. Unknown events give null. */
export function cleanParams(event, params = {}) {
  const allowed = EVENTS[event];
  if (!allowed) return null;
  const out = {};
  for (const key of allowed) {
    if (key === 'search_term') continue;
    const v = FIELDS[key](params[key]);
    if (v !== undefined) out[key] = v;
  }
  if (allowed.includes('search_term')) {
    const term = cleanSearchTerm(params.search_term, out.results);
    if (term) out.search_term = term;
  }
  return out;
}

/* ─────────────────────────── Cleaning addresses ─────────────────────────── */

/** Address details that are safe and useful. Everything else after "?" is dropped. */
const KEEP_QUERY = {
  region: /^(hollywood|bollywood)$/,
  type: /^(BOOK|MOVIE|SERIES)$/,
  tab: /^[a-z-]{1,20}$/,
  view: /^all$/,
  utm_source: /^[\w.+-]{1,60}$/,
  utm_medium: /^[\w.+-]{1,60}$/,
  utm_campaign: /^[\w.+-]{1,60}$/,
  utm_content: /^[\w.+-]{1,60}$/,
  utm_term: /^[\w.+-]{1,60}$/,
};

/** Pages that are never tracked at all. */
export const isUntracked = (pathname) => /^\/(admin|api)(\/|$)/.test(pathname || '');

/**
 * The path + safe query that may be sent, e.g. "/u/priya?x=1" → "/u/[user]".
 * Usernames, private playlist ids, post ids, tokens and search words are taken out.
 */
export function cleanPath(pathname, search = '') {
  let p = String(pathname || '/').split(/[?#]/)[0] || '/';
  try {
    p = decodeURI(p);
  } catch {
    /* keep as is */
  }
  const parts = p.split('/').filter(Boolean);
  if (parts[0] === 'u' && parts[1]) parts[1] = '[user]';
  if (parts[0] === 'playlists' && parts[1]) parts[1] = '[id]';
  if (parts[0] === 'community' && parts[1] === 'p' && parts[2]) parts[2] = '[post]';
  // Pages whose links carry secret codes: only the page itself is ever sent.
  const secret = parts[0] === 'reset-password' || parts[0] === 'verify-email';
  if (secret) parts.length = 1;
  // Anything odd left in a segment (an email, spaces, very long values) is replaced too.
  const safe = parts.map((s) => (/^\[[a-z]+\]$/.test(s) || /^[a-z0-9-]{1,100}$/i.test(s) ? s : '[x]'));
  const path = `/${safe.join('/')}`;

  const kept = [];
  const q = new URLSearchParams(String(search || '').replace(/^\?/, ''));
  if (!secret && parts[0] !== 'search')
    for (const [k, re] of Object.entries(KEEP_QUERY)) {
      const v = q.get(k);
      if (v && re.test(v)) kept.push(`${k}=${encodeURIComponent(v)}`);
    }
  if (parts[0] === 'search') {
    const v = q.get('type');
    if (v && KEEP_QUERY.type.test(v)) kept.push(`type=${v}`);
  }
  return kept.length ? `${path}?${kept.join('&')}` : path;
}

/** Pages whose browser-tab title is safe to send (catalogue and site pages, not people or their writing). */
const TITLE_OK = [
  /^\/$/,
  /^\/(books|movies)(\/[a-z-]+)?$/,
  /^\/title\/[a-z0-9-]+$/,
  /^\/(quiz|for-you|playlists|book-vs-screen|login|signup|cookies|welcome|forgot-password)$/,
  /^\/community(\/(clubs|challenges|events))?$/,
  /^\/community\/(c|challenges)\/[a-z0-9-]+$/,
  /^\/community\/events\/[\w-]+$/,
];
const GENERIC = {
  u: 'Member profile',
  profile: 'My profile',
  search: 'Search',
  playlists: 'Playlist',
  community: 'Community post',
  notifications: 'Notifications',
  'reset-password': 'Reset password',
  'verify-email': 'Confirm email',
};
const SITE = 'The Plot & Playlist';

/** The page title that may be sent: the real one for catalogue/site pages, a plain label otherwise. */
export function cleanTitle(pathname, documentTitle) {
  const p = String(pathname || '/').split(/[?#]/)[0];
  if (TITLE_OK.some((re) => re.test(p)) && typeof documentTitle === 'string' && documentTitle)
    return documentTitle.slice(0, 100);
  const first = p.split('/').filter(Boolean)[0] || '';
  return GENERIC[first] ? `${GENERIC[first]} · ${SITE}` : SITE;
}

/** The referrer that may be sent: for this site, a cleaned path; for other sites, only the site's address. */
export function cleanReferrer(referrer, origin) {
  if (!referrer) return '';
  try {
    const u = new URL(referrer);
    if (u.origin === origin) return `${origin}${cleanPath(u.pathname, u.search)}`;
    return `${u.origin}/`;
  } catch {
    return '';
  }
}

/* ─────────────────────────── Consent (browser only) ─────────────────────────── */

const hasWindow = () => typeof window !== 'undefined';

/** The saved choice: 'granted' | 'denied' | null (never chosen). Only the two exact values count. */
export function savedChoice() {
  if (!hasWindow()) return null;
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === 'granted' || v === 'denied' ? v : null;
  } catch {
    return null;
  }
}

/** 'granted' | 'denied'. On unless the visitor turned it off, or their browser sends Global Privacy Control. */
export function readConsent() {
  if (!hasWindow()) return null;
  const v = savedChoice();
  if (v) return v;
  if (navigator.globalPrivacyControl === true) return 'denied';
  return 'granted';
}

/**
 * The Google tag's setup, run in the page <head> before anything else (app/layout.js). It honours a
 * "Turn off" choice or Global Privacy Control straight away, keeps advertising off, and only ever
 * gives Google a cleaned address (the exact one follows from components/analytics/Analytics.jsx).
 */
export function gaHeadScript(id) {
  if (!/^G-[A-Z0-9]{4,16}$/.test(id || '')) return '';
  return `(function(){var id=${JSON.stringify(id)},off=false;
try{var v=localStorage.getItem(${JSON.stringify(CONSENT_KEY)});off=v==='denied'||(v!=='granted'&&navigator.globalPrivacyControl===true);}catch(e){}
var p=location.pathname;if(/^\\/(admin|api)(\\/|$)/.test(p))off=true;
window['ga-disable-'+id]=off;
window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;
gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:off?'denied':'granted'});
gtag('set','ads_data_redaction',true);
gtag('js',new Date());
var s=p.split('/');if(s[1]==='u'&&s[2])s[2]='[user]';if(s[1]==='playlists'&&s[2])s[2]='[id]';if(s[1]==='community'&&s[2]==='p'&&s[3])s[3]='[post]';if(s[1]==='reset-password'||s[1]==='verify-email'||s[1]==='search')s.length=2;
gtag('config',id,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,cookie_expires:34128000,cookie_flags:location.protocol==='https:'?'SameSite=Lax;Secure':'SameSite=Lax',page_location:location.origin+s.join('/'),page_title:'The Plot & Playlist',page_referrer:''});
})();`;
}

export function onConsentChange(cb) {
  if (!hasWindow()) return () => {};
  const onStorage = (e) => e.key === CONSENT_KEY && cb();
  window.addEventListener('storage', onStorage);
  window.addEventListener(CONSENT_EVENT, cb);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(CONSENT_EVENT, cb);
  };
}

/** Removes Google Analytics cookies (_ga, _ga_XXXX) from this site and its parent domain. */
function deleteGaCookies() {
  const names = document.cookie
    .split(';')
    .map((c) => c.split('=')[0].trim())
    .filter((n) => n === '_ga' || n.startsWith('_ga_') || n === '_gid');
  const host = window.location.hostname;
  const domains = ['', host, `.${host}`, `.${host.split('.').slice(-2).join('.')}`];
  for (const n of names)
    for (const d of domains)
      document.cookie = `${n}=; Max-Age=0; path=/${d ? `; domain=${d}` : ''}; SameSite=Lax`;
}

export function setConsent(value) {
  if (!hasWindow() || (value !== 'granted' && value !== 'denied')) return;
  try {
    localStorage.setItem(CONSENT_KEY, value);
  } catch {
    /* storage blocked: the choice lasts for this page only */
  }
  window.__ppConsent = value;
  if (GA_ID) {
    window[`ga-disable-${GA_ID}`] = value !== 'granted';
    if (typeof window.gtag === 'function')
      window.gtag('consent', 'update', { analytics_storage: value === 'granted' ? 'granted' : 'denied' });
  }
  if (value === 'denied') deleteGaCookies();
  window.dispatchEvent(new Event(CONSENT_EVENT));
}

/** Current choice, including one made earlier on this page when storage is blocked. */
export const consentNow = () => (hasWindow() && window.__ppConsent) || readConsent();

/* ─────────────────────────── Sending ─────────────────────────── */

/** True only when there is an ID, the visitor accepted, and the page is one we track. */
export function canTrack() {
  return Boolean(
    GA_ID && hasWindow() && consentNow() === 'granted' && !isUntracked(window.location.pathname),
  );
}

/** Sends one event, if allowed. Safe to call from anywhere; it never throws. */
export function track(event, params) {
  try {
    if (!canTrack()) return;
    const clean = cleanParams(event, params);
    if (!clean) return;
    // The cleaned address of the page the event happened on (never the real one).
    clean.page_location = `${window.location.origin}${cleanPath(window.location.pathname, window.location.search)}`;
    if (typeof window.gtag === 'function') window.gtag('event', event, clean);
    else {
      // Google is still loading (first page after "Accept"): hold a few events until it's ready.
      window.__ppQueue = (window.__ppQueue || []).slice(-19);
      window.__ppQueue.push([event, clean]);
    }
  } catch {
    /* analytics must never break the site */
  }
}

/** Sends events that were held while Google was loading. */
export function drainQueue() {
  if (!hasWindow() || typeof window.gtag !== 'function') return;
  const q = window.__ppQueue || [];
  window.__ppQueue = [];
  if (consentNow() !== 'granted') return;
  for (const [event, params] of q) window.gtag('event', event, params);
}

/** "Book" / "Movie" / "Series" / "BOOK" → "book" / "movie" / "series". */
export const typeOf = (t) => {
  const v = String(t || '').toLowerCase();
  return v === 'book' || v === 'movie' || v === 'series' ? v : undefined;
};
