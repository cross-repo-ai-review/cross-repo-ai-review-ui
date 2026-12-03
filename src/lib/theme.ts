export type ThemePreference = 'light' | 'dark';

const KEY = 'crr-theme';

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'light' || value === 'dark';
}

/** The device's own setting, used until a person picks Light or Dark. */
function deviceTheme(): ThemePreference {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

// localStorage holds a per-viewer convenience only. It can throw or be empty (private windows,
// blocked site data), so every access is guarded and the page works without it. A value it does
// not know (such as `system`, an option that was removed) counts as no choice.
export function readPreference(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(KEY);
    return isThemePreference(stored) ? stored : deviceTheme();
  } catch {
    return deviceTheme();
  }
}

export function savePreference(preference: ThemePreference): void {
  try {
    window.localStorage.setItem(KEY, preference);
  } catch {
    // Not saving is fine: the choice still applies until the page closes.
  }
}

export function applyTheme(preference: ThemePreference): void {
  document.documentElement.setAttribute('data-theme', preference);
}
