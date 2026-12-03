import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyTheme, isThemePreference, readPreference, savePreference } from './theme';

// jsdom has no matchMedia, so the device's setting is stubbed in.
const deviceIs = (dark: boolean) => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: dark, media: query }));
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

describe('theme preference', () => {
  it('accepts only light and dark', () => {
    expect(isThemePreference('dark')).toBe(true);
    expect(isThemePreference('light')).toBe(true);
    expect(isThemePreference('system')).toBe(false);
    expect(isThemePreference('sepia')).toBe(false);
    expect(isThemePreference(null)).toBe(false);
  });

  it('saves and reads a choice', () => {
    savePreference('dark');
    expect(readPreference()).toBe('dark');
  });

  it("starts from the device's setting without a choice, or with one it does not know such as system", () => {
    deviceIs(true);
    expect(readPreference()).toBe('dark');
    window.localStorage.setItem('crr-theme', 'system');
    expect(readPreference()).toBe('dark');
    deviceIs(false);
    expect(readPreference()).toBe('light');
  });

  it('works when storage and the media query throw', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.stubGlobal('matchMedia', () => {
      throw new Error('none');
    });
    expect(readPreference()).toBe('light');
    expect(() => savePreference('light')).not.toThrow();
  });

  it('always sets data-theme', () => {
    applyTheme('dark');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    applyTheme('light');
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  });
});
