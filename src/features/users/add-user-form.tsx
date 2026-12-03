import { useState, type FormEvent } from 'react';
import { cancelButtonClass, DialogActions } from '../../components/dialog';
import { buttonClass, Button, SelectField, TextField } from '../../components/form';
import { useToast } from '../../components/toast';
import { useUserActions, type UserRole } from './use-users';

export const roleOptions = [
  { value: 'viewer', label: 'Viewer: reads' },
  { value: 'auditor', label: 'Auditor: also reads the audit log' },
  { value: 'admin', label: 'Admin: also changes things and manages people' },
] as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Adds a person. The hub emails them a temporary password; it is never shown here. */
export function AddUserForm({
  onAdded,
  onCancel,
}: {
  onAdded: (email: string) => void;
  onCancel: () => void;
}) {
  const { add } = useUserActions();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('viewer');
  const [problem, setProblem] = useState<string | undefined>();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const address = email.trim();
    if (!EMAIL.test(address)) {
      setProblem('Enter the email address of the person to add.');
      return;
    }
    setProblem(undefined);
    setBusy(true);
    const outcome = await add({
      email: address,
      role,
      ...(name.trim() !== '' && { name: name.trim() }),
    });
    setBusy(false);
    if (outcome.ok) {
      toast.success(
        `Added ${address}. A temporary password was emailed to them, it works for 72 hours.`,
      );
      onAdded(address);
    } else
      toast.error(
        outcome.message,
        outcome.code === 'EMAIL_NOT_CONFIGURED'
          ? { label: 'Set up email', to: '/settings/email' }
          : undefined,
      );
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-1 flex-col gap-4" noValidate>
      <TextField
        label="Email address"
        hint="They log in with it. A temporary password is emailed to them."
        name="new-user-email"
        type="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={email}
        error={problem}
        onChange={(e) => {
          setEmail(e.target.value);
        }}
      />
      <TextField
        label="Name"
        hint="Optional, used in the greeting of the email."
        name="new-user-name"
        value={name}
        onChange={(e) => {
          setName(e.target.value);
        }}
      />
      <SelectField
        label="Role"
        name="new-user-role"
        value={role}
        options={roleOptions}
        onChange={(e) => {
          setRole(e.target.value as UserRole);
        }}
      />
      <DialogActions>
        <button type="button" onClick={onCancel} className={cancelButtonClass}>
          Cancel
        </button>
        <Button type="submit" busy={busy} className={buttonClass}>
          {busy ? 'Adding…' : 'Add person'}
        </Button>
      </DialogActions>
    </form>
  );
}
