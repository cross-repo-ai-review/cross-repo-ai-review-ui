import { useState } from 'react';
import { ConfirmDialog } from '../../components/dialog';
import { useToast } from '../../components/toast';
import { useRemoveEmailSettings } from './use-email-settings';

/** Deleting needs a second step, and says what is lost. */
export function DeleteSettings() {
  const remove = useRemoveEmailSettings();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    const outcome = await remove();
    setBusy(false);
    setAsking(false);
    if (outcome.ok) toast.success('Email settings deleted.');
    else toast.error(outcome.message);
  };

  return (
    <>
      <button
        type="button"
        className="inline-flex min-h-11 items-center rounded-md border border-danger px-4 text-danger"
        onClick={() => {
          setAsking(true);
        }}
      >
        Delete settings
      </button>
      {asking && (
        <ConfirmDialog
          title="Delete the Email Settings"
          confirmLabel="Yes, delete them"
          busy={busy}
          onCancel={() => {
            setAsking(false);
          }}
          onConfirm={() => void confirm()}
        >
          Delete the mail server and the saved password? Nobody can be added until email is set up
          again.
        </ConfirmDialog>
      )}
    </>
  );
}
