import { useState } from 'react';
import { Dialog } from '../../components/dialog';
import { buttonClass } from '../../components/form';
import { PlusIcon } from '../../components/icons';
import { EmptyState, ErrorState, LoadingState } from '../../components/states';
import { useQueryView } from '../../lib/use-query-view';
import { EmailForm } from './email-form';
import { DeleteSettings } from './remove-settings';
import { SmtpDetails } from './smtp-details';
import { TestEmail } from './test-email';
import { useEmailSettings } from './use-email-settings';

export function EmailSettingsPage() {
  const query = useEmailSettings();
  const [editing, setEditing] = useState(false);

  const queryView = useQueryView(query);
  const saved = query.data;
  const none = saved === null;
  const configured = saved !== undefined && saved !== null;
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">Email Settings</h1>
          {none && (
            <button
              type="button"
              className={`${buttonClass} gap-2`}
              onClick={() => {
                setEditing(true);
              }}
            >
              <PlusIcon />
              SMTP config
            </button>
          )}
        </div>
        <p className="text-fg-muted">
          The hub sends people their temporary password by email when you add them. The mail
          server's password is saved encrypted and is never shown again.
        </p>
      </div>
      {queryView.pending && <LoadingState label="Loading the email settings…" />}
      {queryView.failure !== undefined && (
        <ErrorState
          title="Could Not Load the Email Settings"
          message={queryView.failure.message}
          onRetry={() => void query.refetch()}
          busy={query.isFetching}
        />
      )}
      {none && (
        <div className="flex min-h-64 items-center justify-center">
          <EmptyState title="No SMTP Configured">
            Nobody can be added until email is set up. Use SMTP config above to set it up.
          </EmptyState>
        </div>
      )}
      {configured && (
        <>
          <SmtpDetails saved={saved} />
          {saved.provider === 'microsoft' && (
            <p role="note" className="rounded-md border border-border bg-surface p-4">
              <b>
                Microsoft 365 has never been tested against a real tenant, and it may or may not
                work.
              </b>{' '}
              If the test email fails, use an SMTP relay or an app password with the Password
              sign-in.
            </p>
          )}
          <TestEmail />
          <div className="flex flex-wrap justify-end gap-2">
            <DeleteSettings />
            <button
              type="button"
              className={buttonClass}
              onClick={() => {
                setEditing(true);
              }}
            >
              Modify settings
            </button>
          </div>
        </>
      )}
      {editing && saved !== undefined && (
        <Dialog
          title={saved === null ? 'SMTP Config' : 'Modify SMTP Config'}
          variant="drawer"
          onClose={() => {
            setEditing(false);
          }}
        >
          <EmailForm
            saved={saved}
            onCancel={() => {
              setEditing(false);
            }}
            onSaved={() => {
              setEditing(false);
            }}
          />
        </Dialog>
      )}
    </div>
  );
}
