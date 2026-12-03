import { useId } from 'react';
import { ExternalLink } from '../../components/external-link';
import { TextField } from '../../components/form';
import { titleCase } from '../../lib/title-case';
import { OAUTH2, signInOf, type OAuth2SignIn } from './sign-in';
import type { EmailSettings, SaveEmailSettings } from './use-email-settings';

const GUIDE =
  'https://github.com/cross-repo-ai-review/cross-repo-ai-review/blob/main/docs/admin/email-oauth2.md';
const MICROSOFT_GUIDE =
  'https://learn.microsoft.com/en-us/exchange/client-developer/legacy-protocols/how-to-authenticate-an-imap-pop-smtp-application-by-using-oauth';
const GOOGLE_CONSOLE = 'https://console.cloud.google.com/';
const GOOGLE_PLAYGROUND = 'https://developers.google.com/oauthplayground';

/** What the admin types for an OAuth2 sign-in. The secrets are write-only: they start empty. */
export interface OAuth2State {
  mailbox: string;
  tenantId: string;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  serviceAccountKey: string;
}
export type OAuth2Problems = Partial<Record<keyof OAuth2State, string>>;

export const oauth2StateOf = (saved: EmailSettings | null): OAuth2State => ({
  mailbox: saved?.mailbox ?? '',
  tenantId: saved?.tenantId ?? '',
  clientId: saved?.clientId ?? '',
  clientSecret: '',
  refreshToken: '',
  serviceAccountKey: '',
});

const GUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Checks what is typed before anything is sent. `secretSaved` is a secret of this same sign-in already on the hub. */
export function oauth2Problems(
  signIn: OAuth2SignIn,
  state: OAuth2State,
  secretSaved: boolean,
): OAuth2Problems {
  const problems: OAuth2Problems = {};
  if (!EMAIL.test(state.mailbox.trim()))
    problems.mailbox = 'Enter the email address the hub signs in as.';
  const needs = (field: 'clientSecret' | 'refreshToken' | 'serviceAccountKey', message: string) => {
    if (!secretSaved && state[field].trim() === '') problems[field] = message;
  };
  if (signIn === 'microsoft') {
    if (!GUID.test(state.tenantId.trim()))
      problems.tenantId =
        'Enter the directory (tenant) ID, which looks like 11111111-2222-3333-4444-555555555555.';
    if (!GUID.test(state.clientId.trim()))
      problems.clientId = 'Enter the application (client) ID, which looks like a GUID.';
    needs('clientSecret', 'Enter the client secret Value.');
  }
  if (signIn === 'google-refresh-token') {
    if (state.clientId.trim() === '') problems.clientId = 'Enter the OAuth client ID.';
    needs('clientSecret', 'Enter the OAuth client secret.');
    needs('refreshToken', 'Enter the refresh token.');
  }
  if (signIn === 'google-service-account') {
    const key = state.serviceAccountKey.trim();
    if (key === '') needs('serviceAccountKey', 'Paste the JSON key file of the service account.');
    else if (!isServiceAccountKey(key))
      problems.serviceAccountKey = 'This is not a service account key file. Paste the whole JSON.';
  }
  return problems;
}

function isServiceAccountKey(text: string): boolean {
  try {
    const value: unknown = JSON.parse(text);
    return (
      typeof value === 'object' &&
      value !== null &&
      'client_email' in value &&
      'private_key' in value
    );
  } catch {
    return false;
  }
}

/** The request for an OAuth2 sign-in. A secret left empty is left out, so the hub keeps the one it has. */
export function oauth2Payload(
  signIn: OAuth2SignIn,
  state: OAuth2State,
  from: { address: string; name: string },
): SaveEmailSettings {
  const mailbox = state.mailbox.trim();
  const present = (text: string) => text.trim() !== '';
  return {
    transport: 'smtp-oauth2',
    ...OAUTH2[signIn],
    mailbox,
    ...(signIn === 'microsoft' && { tenantId: state.tenantId.trim() }),
    ...(signIn !== 'google-service-account' && { clientId: state.clientId.trim() }),
    ...(signIn !== 'google-service-account' &&
      present(state.clientSecret) && { clientSecret: state.clientSecret }),
    ...(signIn === 'google-refresh-token' &&
      present(state.refreshToken) && { refreshToken: state.refreshToken.trim() }),
    ...(signIn === 'google-service-account' &&
      present(state.serviceAccountKey) && { serviceAccountKey: state.serviceAccountKey.trim() }),
    fromAddress: from.address.trim() === '' ? mailbox : from.address.trim(),
    fromName: from.name.trim() === '' ? null : from.name.trim(),
  };
}

/** What is and is not known about each sign-in, said plainly, with where to set it up. */
export function OAuth2Notice({ signIn }: { signIn: OAuth2SignIn }) {
  return (
    <div role="note" className="flex flex-col gap-2 rounded-md border border-border bg-surface p-4">
      {signIn === 'microsoft' && (
        <p>
          <b>Never tested against a real Microsoft 365 tenant, and it may or may not work.</b> If it
          does not, use an SMTP relay or an app password with the Password sign-in. Follow{' '}
          <ExternalLink href={MICROSOFT_GUIDE}>Microsoft's guide</ExternalLink> to register the
          application.
        </p>
      )}
      {signIn === 'google-refresh-token' && (
        <p>
          Make an OAuth client in the{' '}
          <ExternalLink href={GOOGLE_CONSOLE}>Google Cloud console</ExternalLink> and a refresh
          token in the <ExternalLink href={GOOGLE_PLAYGROUND}>OAuth Playground</ExternalLink> once,
          then enter them here. A token from an app still in testing mode stops working after 7
          days.
        </p>
      )}
      {signIn === 'google-service-account' && (
        <p>
          For a Google Workspace mailbox only, not a personal Gmail account. Make the service
          account in the <ExternalLink href={GOOGLE_CONSOLE}>Google Cloud console</ExternalLink> and
          allow it in the Workspace admin console with domain-wide delegation.
        </p>
      )}
      <p>
        The steps are in the <ExternalLink href={GUIDE}>email setup guide</ExternalLink>. Secrets
        are saved encrypted and never shown again.
      </p>
    </div>
  );
}

interface FieldsProps {
  signIn: OAuth2SignIn;
  state: OAuth2State;
  problems: OAuth2Problems;
  saved: EmailSettings | null;
  onChange: (name: keyof OAuth2State, value: string) => void;
}

/** The fields of an OAuth2 sign-in: the same mailbox for all, then what each provider needs. */
export function OAuth2Fields({ signIn, state, problems, saved, onChange }: FieldsProps) {
  const secretSaved = saved?.hasSecret === true && signInOf(saved) === signIn;
  const keep = secretSaved
    ? 'A secret is saved. Leave this empty to keep it, or enter a new one.'
    : undefined;
  const text = (name: keyof OAuth2State) => ({
    value: state[name],
    onChange: (e: { target: { value: string } }) => {
      onChange(name, e.target.value);
    },
    error: problems[name],
  });
  return (
    <>
      <OAuth2Notice signIn={signIn} />
      <TextField
        label="Mailbox"
        hint="The email address the hub signs in as."
        name="mailbox"
        type="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        {...text('mailbox')}
      />
      {signIn === 'microsoft' && (
        <TextField
          label="Tenant (directory) ID"
          name="tenantId"
          autoCapitalize="none"
          spellCheck={false}
          required
          {...text('tenantId')}
        />
      )}
      {signIn !== 'google-service-account' && (
        <TextField
          label={signIn === 'microsoft' ? 'Client (application) ID' : 'OAuth client ID'}
          name="clientId"
          autoCapitalize="none"
          spellCheck={false}
          required
          {...text('clientId')}
        />
      )}
      {signIn !== 'google-service-account' && (
        <TextField
          label={signIn === 'microsoft' ? 'Client secret' : 'OAuth client secret'}
          hint={
            keep ?? (signIn === 'microsoft' ? 'The secret Value, not its Secret ID.' : undefined)
          }
          type="password"
          name="clientSecret"
          autoComplete="new-password"
          {...text('clientSecret')}
        />
      )}
      {signIn === 'google-refresh-token' && (
        <TextField
          label="Refresh token"
          hint={keep}
          type="password"
          name="refreshToken"
          autoComplete="new-password"
          {...text('refreshToken')}
        />
      )}
      {signIn === 'google-service-account' && (
        <KeyField
          value={state.serviceAccountKey}
          error={problems.serviceAccountKey}
          hint={keep ?? 'Paste the whole JSON key file. Only its email and private key are used.'}
          onChange={(v) => {
            onChange('serviceAccountKey', v);
          }}
        />
      )}
    </>
  );
}

function KeyField({
  value,
  error,
  hint,
  onChange,
}: {
  value: string;
  error: string | undefined;
  hint: string;
  onChange: (text: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium">
        {titleCase('Service account key')}
      </label>
      <textarea
        id={id}
        name="serviceAccountKey"
        rows={6}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        aria-invalid={error === undefined ? undefined : true}
        aria-describedby={`${id}-hint${error === undefined ? '' : ` ${id}-error`}`}
        className="rounded-md border border-border bg-surface px-3 py-2 font-mono text-base"
      />
      <p id={`${id}-hint`} className="text-sm text-fg-muted">
        {hint}
      </p>
      {error !== undefined && (
        <p id={`${id}-error`} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
