import { useState, type FormEvent } from 'react';
import { cancelButtonClass, DialogActions } from '../../components/dialog';
import { buttonClass, Button, SelectField } from '../../components/form';
import { useToast } from '../../components/toast';
import { roleOptions } from './add-user-form';
import { useUserActions, type User, type UserRole } from './use-users';

/** Changes a person's role. Their sessions end at once, because a role is fixed for a session. */
export function EditUserForm({
  user,
  onSaved,
  onCancel,
}: {
  user: User;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { change } = useUserActions();
  const toast = useToast();
  const [role, setRole] = useState<UserRole>(user.role);
  const [problem, setProblem] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const label = user.name ?? user.email ?? user.username;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (role === user.role) {
      setProblem('That is already their role. Choose a different one.');
      return;
    }
    setProblem(undefined);
    setBusy(true);
    const outcome = await change(user.id, { role });
    setBusy(false);
    if (outcome.ok) {
      toast.success(`Role of ${label} changed. Their sessions ended.`);
      onSaved();
    } else toast.error(outcome.message);
  };

  return (
    <form
      onSubmit={(e) => void submit(e)}
      aria-label="Edit Person"
      className="flex flex-1 flex-col gap-4"
      noValidate
    >
      <div>
        <p className="font-medium">{label}</p>
        {label !== user.username && <p className="text-fg-muted">{user.username}</p>}
      </div>
      <SelectField
        label="Role"
        name="edit-user-role"
        value={role}
        options={roleOptions}
        hint="A new role takes effect at once: the person is logged out and logs in again."
        onChange={(e) => {
          setRole(e.target.value as UserRole);
          setProblem(undefined);
        }}
      />
      {problem !== undefined && <p className="text-sm text-danger">{problem}</p>}
      <DialogActions>
        <button type="button" onClick={onCancel} className={cancelButtonClass}>
          Cancel
        </button>
        <Button type="submit" busy={busy} className={buttonClass}>
          {busy ? 'Submitting…' : 'Submit'}
        </Button>
      </DialogActions>
    </form>
  );
}
