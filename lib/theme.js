// Light / dark theme. Light is the default; choosing Dark (or Light again) is remembered in this
// browser only (localStorage), so it works signed in or out and nothing is sent to the server.
// Only the exact values 'light' and 'dark' are ever read or written; anything else means light.

export const THEME_KEY = 'theme';
const LIGHT = '#fdf5f3';
const DARK = '#140a0e';

/**
 * Runs in <head> before the page paints, so a dark page never flashes white.
 * It's a fixed string (nothing from the visitor is put into it).
 */
export const THEME_SCRIPT = `(function(){var d=false;try{d=localStorage.getItem('${THEME_KEY}')==='dark';}catch(e){}document.documentElement.dataset.theme=d?'dark':'light';})();`;

export function readPref() {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

/** Saves the choice ('light' or 'dark') and applies it straight away. */
export function setPref(pref) {
  const theme = pref === 'dark' ? 'dark' : 'light';
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Private browsing can block storage: still switch for this page.
  }
  // A gentle cross-fade when someone flips the switch (never on page load).
  const root = document.documentElement;
  root.classList.add('theme-anim');
  applyTheme(theme);
  setTimeout(() => root.classList.remove('theme-anim'), 350);
}

export function applyTheme(theme = readPref()) {
  document.documentElement.dataset.theme = theme;
  // The browser's own toolbar colour (on phones) follows the theme too.
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? DARK : LIGHT);
  window.dispatchEvent(new Event('themechange'));
}

/** Subscribe to theme changes (our own switch, or another tab of the site). */
export function onThemeChange(cb) {
  const storage = (e) => {
    if (e.key === THEME_KEY) applyTheme();
  };
  window.addEventListener('storage', storage);
  window.addEventListener('themechange', cb);
  return () => {
    window.removeEventListener('storage', storage);
    window.removeEventListener('themechange', cb);
  };
}

export const currentTheme = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
