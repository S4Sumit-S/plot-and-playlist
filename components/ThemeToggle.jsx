'use client';
import { useEffect, useSyncExternalStore } from 'react';
import Icon from './Icon';
import { applyTheme, currentTheme, onThemeChange, setPref } from '@/lib/theme';

const useTheme = () => useSyncExternalStore(onThemeChange, currentTheme, () => 'light');

/**
 * The Light / Dark switch in the navbar: a sun and a moon side by side, like the
 * Hollywood / Bollywood switch. The chosen side is highlighted and remembered.
 */
export default function ThemeToggle() {
  const theme = useTheme();
  // Match the phone toolbar colour to the theme picked before the page loaded.
  useEffect(() => applyTheme(currentTheme()), []);
  return (
    <div className="themesw" role="radiogroup" aria-label="Light or dark mode">
      {[
        ['light', 'Light mode', 'sun'],
        ['dark', 'Dark mode', 'moon'],
      ].map(([value, label, icon]) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          aria-label={label}
          title={label}
          className={theme === value ? 'on' : ''}
          onClick={() => theme !== value && setPref(value)}
        >
          <Icon name={icon} />
        </button>
      ))}
    </div>
  );
}

const CHOICES = [
  ['light', 'Light', 'sun'],
  ['dark', 'Dark', 'moon'],
];

/** Light / Dark choice, for the account menu and Settings. */
export function ThemeChoice({ compact = false }) {
  const pref = useTheme();
  return (
    <div className={`themechoice ${compact ? 'compact' : ''}`} role="radiogroup" aria-label="Appearance">
      {CHOICES.map(([value, label, icon]) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={pref === value}
          className={pref === value ? 'on' : ''}
          onClick={() => setPref(value)}
        >
          <Icon name={icon} /> {label}
        </button>
      ))}
    </div>
  );
}
