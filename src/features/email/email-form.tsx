import { useState, type FormEvent } from 'react';
import { cancelButtonClass, DialogActions } from '../../components/dialog';
import { buttonClass, Button, SelectField, TextField } from '../../components/form';
import { useToast } from '../../components/toast';
import { AuthorityField } from './authority-field';
import {
  OAuth2Fields,
  oauth2Payload,
  oauth2Problems,
  oauth2StateOf,
  type OAuth2Problems,
  type OAuth2State,
} from './oauth2-fields';
import { signInOf, signInOptions, type SignIn } from './sign-in';
import { useSaveEmailSettings, type EmailSettings } from './use-email-settings';

type Security = EmailSettings['security'];

const securityOptions = [
  { value: 'starttls', label: 'STARTTLS (usually port 587)' },
  { value: 'tls', label: 'TLS from the start (usually port 465)' },
  { value: 'none', label: 'No encryption (this machine or a private network)' },
] as const;

interface Fields {
  host: string;
  port: string;
  security: Security;
  username: string;
  password: string;
  fromAddress: string;
  fromName: string;
  caCertificate: string;
  acknowledge: boolean;
}

type Problems = Partial<Record<keyof Fields, string>>;

/** This machine, where no acknowledgement is asked for. The hub makes the real decision. */
const onThisMachine = (host: string) =>
  /^(localhost|\[?::1\]?|127(\.\d{1,3}){3})$/i.test(host.trim());

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function problemsIn(
  fields: Fields,
  hasSavedPassword: boolean,
  acknowledgedBefore = false,
): Problems {
  const problems: Problems = {};
  const host = fields.host.trim();
  if (host === '') problems.host = 'Enter the mail server name or address.';
  else if (/[\s/:@]/.test(host) && !host.includes('::'))
    problems.host = 'Enter just the name or address, without smtp://, a port or a path.';
  const port = Number(fields.port);
  if (!Number.isInteger(port) || port < 1 || port > 65_535)
    problems.port = 'Enter a port from 1 to 65535.';
  if (!EMAIL.test(fields.fromAddress.trim()))
    problems.fromAddress = 'Enter an email address, such as hub@example.com.';
  if (fields.username.trim() !== '' && fields.password === '' && !hasSavedPassword)
    problems.password = 'A login needs a password.';
  const authority = fields.caCertificate.trim();
  if (authority !== '') {
    if (/PRIVATE KEY/.test(authority))
      problems.caCertificate = 'Paste the certificate only, never a private key.';
    else if (!authority.includes('-----BEGIN CERTIFICATE-----'))
      problems.caCertificate =
        'Paste the certificate in PEM form, starting with -----BEGIN CERTIFICATE-----.';
  }
  if (
    fields.security === 'none' &&
    !onThisMachine(host) &&
    !fields.acknowledge &&
    !acknowledgedBefore
  )
    problems.acknowledge = 'Tick this to send without encryption.';
  return problems;
}

/** The settings form. The saved password is never shown: it is write-only on the hub. */
export function EmailForm({
  saved,
  onCancel,
  onSaved,
}: {
  saved: EmailSettings | null;
  onCancel: () => void;
  /** Called once the hub has accepted the settings, so the drawer can close. */
  onSaved: () => void;
}) {
  const save = useSaveEmailSettings();
  const toast = useToast();
  const [fields, setFields] = useState<Fields>({
    host: saved?.host ?? '',
    port: saved === null ? '587' : String(saved.port),
    security: saved?.security ?? 'starttls',
    username: saved?.username ?? '',
    password: '',
    fromAddress: saved?.fromAddress ?? '',
    fromName: saved?.fromName ?? '',
    caCertificate: saved?.caCertificate ?? '',
    acknowledge: false,
  });
  const [problems, setProblems] = useState<Problems>({});
  const [signIn, setSignIn] = useState<SignIn>(signInOf(saved));
  const [oauth, setOauth] = useState<OAuth2State>(oauth2StateOf(saved));
  const [oauthProblems, setOauthProblems] = useState<OAuth2Problems>({});
  const [busy, setBusy] = useState(false);

  // The hub keeps an earlier acknowledgement while the host and the mode stay the same.
  const acknowledgedBefore =
    saved?.security === 'none' &&
    saved.host === fields.host.trim().toLowerCase() &&
    saved.unencryptedAcknowledgedBy !== undefined;
  const needsAcknowledgement = fields.security === 'none' && !onThisMachine(fields.host);

  const set = (name: keyof Fields) => (value: string | boolean) => {
    setFields((f) => ({ ...f, [name]: value }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (signIn !== 'password') {
      const secretSaved = saved?.hasSecret === true && signInOf(saved) === signIn;
      const bad = oauth2Problems(signIn, oauth, secretSaved);
      setOauthProblems(bad);
      if (Object.keys(bad).length > 0) return;
      setBusy(true);
      const outcome = await save(
        oauth2Payload(signIn, oauth, { address: fields.fromAddress, name: fields.fromName }),
      );
      setBusy(false);
      if (outcome.ok) {
        toast.success('Email settings saved. Send a test email to check them.');
        onSaved();
      } else toast.error(outcome.message);
      return;
    }
    const found = problemsIn(fields, saved?.hasPassword === true, acknowledgedBefore);
    setProblems(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    const username = fields.username.trim();
    const outcome = await save({
      transport: 'smtp',
      host: fields.host.trim(),
      port: Number(fields.port),
      security: fields.security,
      username: username === '' ? null : username,
      ...(fields.password !== '' && { password: fields.password }),
      fromAddress: fields.fromAddress.trim(),
      fromName: fields.fromName.trim() === '' ? null : fields.fromName.trim(),
      caCertificate: fields.caCertificate.trim() === '' ? null : fields.caCertificate.trim(),
      ...(needsAcknowledgement && fields.acknowledge && { acknowledgeUnencrypted: true }),
    });
    setBusy(false);
    if (outcome.ok) {
      toast.success('Email settings saved. Send a test email to check them.');
      onSaved();
    } else toast.error(outcome.message);
  };

  const input = (name: Exclude<keyof Fields, 'acknowledge'>) => ({
    value: fields[name],
    onChange: (e: { target: { value: string } }) => {
      set(name)(e.target.value);
    },
    error: problems[name],
  });

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-1 flex-col gap-4" noValidate>
      <SelectField
        label="Sign-in"
        name="signIn"
        value={signIn}
        options={signInOptions}
        hint="How the hub signs in to the mail server. Microsoft 365 and Google use OAuth2 instead of a password."
        onChange={(e) => {
          setSignIn(e.target.value as SignIn);
        }}
      />
      {signIn !== 'password' && (
        <OAuth2Fields
          signIn={signIn}
          state={oauth}
          problems={oauthProblems}
          saved={saved}
          onChange={(name, value) => {
            setOauth((o) => ({ ...o, [name]: value }));
          }}
        />
      )}
      {signIn === 'password' && (
        <>
          <TextField
            label="Mail server"
            hint="The name or address of your SMTP server, for example smtp.example.com."
            name="host"
            autoCapitalize="none"
            spellCheck={false}
            required
            {...input('host')}
          />
          <TextField label="Port" name="port" inputMode="numeric" required {...input('port')} />
          <SelectField
            label="Encryption"
            name="security"
            value={fields.security}
            options={securityOptions}
            hint={
              fields.security === 'none'
                ? 'Mail and the login are sent without encryption. The hub accepts this only for a server on its own machine, or on a private network after you agree below.'
                : "The hub checks the server's certificate."
            }
            onChange={(e) => {
              set('security')(e.target.value);
            }}
          />
          {needsAcknowledgement && (
            <div className="flex flex-col gap-1">
              <label className="flex min-h-11 items-start gap-3">
                <input
                  type="checkbox"
                  checked={fields.acknowledge}
                  onChange={(e) => {
                    set('acknowledge')(e.target.checked);
                  }}
                  aria-invalid={problems.acknowledge !== undefined}
                  className="mt-1 size-5"
                />
                <span>
                  I agree that mail and the login are sent without encryption over the private
                  network
                  <span className="block text-sm text-fg-muted">
                    {acknowledgedBefore && saved.unencryptedAcknowledgedBy !== undefined
                      ? `Already agreed by ${saved.unencryptedAcknowledgedBy}${saved.unencryptedAcknowledgedAt === undefined ? '' : ` on ${new Date(saved.unencryptedAcknowledgedAt).toLocaleString()}`}. It stays while the server stays the same.`
                      : 'You are recorded as having agreed, with the time. Only a private address is accepted.'}
                  </span>
                </span>
              </label>
              {problems.acknowledge !== undefined && (
                <p className="text-sm text-danger">{problems.acknowledge}</p>
              )}
            </div>
          )}
          <AuthorityField
            value={fields.caCertificate}
            error={problems.caCertificate}
            onChange={(text) => {
              set('caCertificate')(text);
            }}
          />
          <TextField
            label="Username"
            hint="Leave empty if the server needs no login."
            name="username"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            {...input('username')}
          />
          <TextField
            label="Password"
            type="password"
            name="password"
            autoComplete="new-password"
            hint={
              saved?.hasPassword === true
                ? 'A password is saved. Leave this empty to keep it, or type a new one.'
                : 'Saved encrypted on the hub and never shown again.'
            }
            {...input('password')}
          />
        </>
      )}
      <TextField
        label="Send from"
        hint={
          signIn === 'password'
            ? 'The address the hub sends as.'
            : 'The address the hub sends as. Leave it empty to send as the mailbox.'
        }
        name="fromAddress"
        type="email"
        autoCapitalize="none"
        spellCheck={false}
        required={signIn === 'password'}
        {...input('fromAddress')}
      />
      <TextField
        label="Sender name"
        hint="Optional, for example Cross-Repo AI Review."
        name="fromName"
        {...input('fromName')}
      />
      <DialogActions>
        <button type="button" onClick={onCancel} className={cancelButtonClass}>
          Cancel
        </button>
        <Button type="submit" busy={busy} className={buttonClass}>
          {busy ? 'Saving…' : 'Save email settings'}
        </Button>
      </DialogActions>
    </form>
  );
}
