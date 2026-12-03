import { Link } from 'react-router';
import { Button } from '../../components/form';
import { AlertIcon } from '../../components/icons';
import type { EmailReadiness } from '../email/use-email-readiness';

const emailSettings = (
  <Link to="/settings/email" className="underline">
    Email Settings
  </Link>
);

/** Why Add person is off, and what to do about it. Nothing while the check runs, and nothing when email is ready. */
export function EmailWarning({ readiness, id }: { readiness: EmailReadiness; id: string }) {
  if (readiness.state === 'checking' || readiness.state === 'ready') return null;
  return (
    <div
      id={id}
      role="note"
      className="flex items-start gap-3 rounded-md border border-warning bg-surface p-4"
    >
      <span className="mt-0.5 text-warning">
        <AlertIcon />
      </span>
      <div className="flex flex-col gap-2">
        <p>
          <b>
            {readiness.state === 'none' && 'Email is not set up.'}
            {readiness.state === 'untested' && 'Email has not been tested.'}
            {readiness.state === 'failed' && 'The last test email failed.'}
            {readiness.state === 'unknown' && 'Could not check the email settings.'}
          </b>{' '}
          {readiness.state === 'none' && (
            <>
              Adding a person emails them a temporary password, so Add person stays off until email
              is set up. Set it up in {emailSettings}.
            </>
          )}
          {readiness.state === 'untested' && (
            <>Add person stays off until a test email has passed. Send one from {emailSettings}.</>
          )}
          {readiness.state === 'failed' && (
            <>
              {readiness.reason !== undefined && `${readiness.reason}. `}Add person stays off until
              a test email passes. Fix the settings and send another from {emailSettings}.
            </>
          )}
          {readiness.state === 'unknown' && (
            <>{readiness.message}. Add person stays off until the settings can be read.</>
          )}
        </p>
        {readiness.state === 'unknown' && (
          <Button
            type="button"
            busy={readiness.busy}
            onClick={readiness.retry}
            className="inline-flex min-h-11 items-center self-start rounded-md border border-border px-4"
          >
            Try again
          </Button>
        )}
      </div>
    </div>
  );
}
