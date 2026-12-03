import { describe, expect, it } from 'vitest';
import { safeReturnTo } from './return-to';

describe('safeReturnTo', () => {
  it('keeps a path on this site, with its query and hash', () => {
    expect(safeReturnTo('/repos')).toBe('/repos');
    expect(safeReturnTo('/repos/a?tab=scans#top')).toBe('/repos/a?tab=scans#top');
  });

  it.each([
    ['nothing', null],
    ['empty', ''],
    ['another site', 'https://evil.example/x'],
    ['a protocol-relative address', '//evil.example/x'],
    ['a backslash trick', '/\\evil.example'],
    ['a relative path', 'repos'],
    ['a control character', '/a\nb'],
    ['the sign-in page itself', '/sign-in'],
    ['the sign-in page with a query', '/sign-in?returnTo=/x'],
    ['an overlong value', `/${'a'.repeat(2000)}`],
  ])('falls back to / for %s', (_label, value) => {
    expect(safeReturnTo(value)).toBe('/');
  });
});
