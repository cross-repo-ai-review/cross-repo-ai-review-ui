// Where to send a person after sign-in. The value comes from the address bar, so it is untrusted:
// only a path on this site is kept, anything else (another site, `//host`, the sign-in page
// itself) becomes `/`. The hub applies the same rule again on its side.
export function safeReturnTo(value: string | null | undefined): string {
  if (!value || value.length > 2000) return '/';
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/';
  if ([...value].some((char) => char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f))
    return '/';
  const path = value.split(/[?#]/)[0];
  if (path === '/sign-in') return '/';
  return value;
}
