import { AlertIcon, CheckCircleIcon, InfoIcon } from '../../components/icons';
import { signInOf, signInWords } from './sign-in';
import type { EmailSettings } from './use-email-settings';

const encryptionWords: Record<EmailSettings['security'], string> = {
  starttls: 'STARTTLS',
  tls: 'TLS from the start',
  none: 'No encryption',
};

const when = (iso: string) => new Date(iso).toLocaleString();

function Fact({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-fg-muted">{name}</dt>
      <dd className="min-w-0 break-words pb-2 sm:pb-0">{children}</dd>
    </>
  );
}

/** How the settings did in their last test email, in words and with an icon (never colour alone). */
export function LastTest({ saved }: { saved: EmailSettings }) {
  const test = saved.lastTest;
  if (test === undefined)
    return (
      <span className="inline-flex items-center gap-2">
        <InfoIcon />
        Not tested yet. Send a test email below.
      </span>
    );
  const detail = `by ${test.by} on ${when(test.at)}, sent to ${test.to}`;
  return test.ok ? (
    <span className="inline-flex items-center gap-2 text-success">
      <CheckCircleIcon />
      <span>
        <b>Passed</b> {detail}
      </span>
    </span>
  ) : (
    <span className="inline-flex items-center gap-2 text-danger">
      <AlertIcon />
      <span>
        <b>Failed</b> {detail}.{test.error === undefined ? '' : ` ${test.error.message}`}
      </span>
    </span>
  );
}

/** The saved settings, read only. Nothing secret is here: the hub never returns one. */
export function SmtpDetails({ saved }: { saved: EmailSettings }) {
  return (
    <dl
      aria-label="The SMTP settings"
      className="grid grid-cols-1 gap-x-6 gap-y-0 rounded-lg border border-border bg-surface-muted p-4 sm:grid-cols-[max-content_1fr] sm:gap-y-2"
    >
      <Fact name="Mail Server">{saved.host}</Fact>
      <Fact name="Port">{saved.port}</Fact>
      <Fact name="Encryption">{encryptionWords[saved.security]}</Fact>
      {saved.security === 'none' && saved.unencryptedAcknowledgedBy !== undefined && (
        <Fact name="Agreed To">
          Sending without encryption, by {saved.unencryptedAcknowledgedBy}
          {saved.unencryptedAcknowledgedAt !== undefined &&
            ` on ${when(saved.unencryptedAcknowledgedAt)}`}
        </Fact>
      )}
      {saved.transport === 'smtp-oauth2' ? (
        <>
          <Fact name="Sign-In">{signInWords[signInOf(saved)]}</Fact>
          <Fact name="Mailbox">{saved.mailbox}</Fact>
          {saved.tenantId !== undefined && <Fact name="Tenant ID">{saved.tenantId}</Fact>}
          {saved.clientId !== undefined && <Fact name="Client ID">{saved.clientId}</Fact>}
          {saved.serviceAccountEmail !== undefined && (
            <Fact name="Service Account">{saved.serviceAccountEmail}</Fact>
          )}
          <Fact name="Secret">{saved.hasSecret ? 'Saved' : 'None'}</Fact>
        </>
      ) : (
        <>
          <Fact name="Username">{saved.username ?? 'No login'}</Fact>
          <Fact name="Password">{saved.hasPassword ? 'Saved' : 'None'}</Fact>
        </>
      )}
      <Fact name="Send From">{saved.fromAddress}</Fact>
      <Fact name="Sender Name">{saved.fromName ?? 'None'}</Fact>
      {saved.transport === 'smtp' && (
        <Fact name="Company Certificate Authority">
          {saved.caCertificate === undefined ? 'None' : 'Set'}
        </Fact>
      )}
      <Fact name="Last Test">
        <LastTest saved={saved} />
      </Fact>
      <Fact name="Last Changed">
        By {saved.updatedBy} on <time dateTime={saved.updatedAt}>{when(saved.updatedAt)}</time>
      </Fact>
    </dl>
  );
}
