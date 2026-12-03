import type { EmailSettings } from './use-email-settings';

/** How the hub signs in to the mail server, as the admin sees it. */
export type SignIn = 'password' | 'microsoft' | 'google-refresh-token' | 'google-service-account';
export type OAuth2SignIn = Exclude<SignIn, 'password'>;

export const signInOptions = [
  { value: 'password', label: 'Password (a username and password for the mail server)' },
  { value: 'microsoft', label: 'Microsoft 365 (OAuth2, never tested)' },
  { value: 'google-refresh-token', label: 'Google, refresh token (any Google account)' },
  { value: 'google-service-account', label: 'Google Workspace, service account' },
] as const;

/** What each OAuth2 choice sends to the hub as `provider` and `method`. */
export const OAUTH2: Record<
  OAuth2SignIn,
  {
    provider: 'microsoft' | 'google';
    method: 'client-credentials' | 'refresh-token' | 'service-account';
  }
> = {
  microsoft: { provider: 'microsoft', method: 'client-credentials' },
  'google-refresh-token': { provider: 'google', method: 'refresh-token' },
  'google-service-account': { provider: 'google', method: 'service-account' },
};

export const signInWords: Record<SignIn, string> = {
  password: 'Username and password',
  microsoft: 'Microsoft 365, OAuth2',
  'google-refresh-token': 'Google, refresh token',
  'google-service-account': 'Google Workspace, service account',
};

/** The choice that matches what is saved, `password` when nothing is. */
export function signInOf(saved: EmailSettings | null): SignIn {
  if (saved?.transport !== 'smtp-oauth2') return 'password';
  if (saved.provider === 'microsoft') return 'microsoft';
  return saved.method === 'service-account' ? 'google-service-account' : 'google-refresh-token';
}
