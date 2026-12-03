import { useState, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { Button, TextField } from '../../components/form';
import { newPasswordProblem, PASSWORD_MIN_LENGTH } from '../../lib/password-rules';
import { safeReturnTo } from '../../lib/return-to';
import { useChangePassword, useSession, useSignOut } from './session';

/**
 * Choosing a new password. It is forced for a new account and for the default `admin` (the hub
 * allows nothing else until then), and open to anyone who wants to change theirs.
 */
export function ChangePasswordPage() {
  const session = useSession();
  const changePassword = useChangePassword();
  const signOut = useSignOut();
  const [params] = useSearchParams();
  const returnTo = safeReturnTo(params.get('returnTo'));
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [problems, setProblems] = useState<{ next?: string; confirm?: string; form?: string }>({});

  if (session.status !== 'signed-in') return null; // the session guard above sends them to sign in
  if (done) return <Navigate to={returnTo} replace />;
  const forced = session.mustChangePassword;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const found: typeof problems = {};
    const problem = newPasswordProblem(next, { username: session.username, current });
    if (problem !== undefined) found.next = problem;
    if (next !== confirm) found.confirm = 'The two passwords are not the same.';
    setProblems(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    const outcome = await changePassword(current, next);
    setBusy(false);
    if (outcome.ok) {
      setDone(true);
      return;
    }
    setCurrent('');
    // The hub's own explanation of a refused new password belongs next to that field.
    if (outcome.refusal.code === 'PASSWORD_TOO_WEAK')
      setProblems({ next: outcome.refusal.message });
    else setProblems({ form: outcome.refusal.message });
  };

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-4 py-8">
      <h1 className="text-2xl font-semibold">
        {forced ? 'Choose Your Own Password' : 'Change Your Password'}
      </h1>
      {forced ? (
        <p className="text-fg-muted">
          You logged in with a temporary password. Choose a password of your own to continue, the
          temporary one stops working then.
        </p>
      ) : (
        <p className="text-fg-muted">Changing it signs you out of every other place.</p>
      )}
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4" noValidate>
        <TextField
          label={forced ? 'Temporary password' : 'Current password'}
          name="current-password"
          type="password"
          autoComplete="current-password"
          required
          value={current}
          onChange={(e) => {
            setCurrent(e.target.value);
          }}
        />
        <TextField
          label="New password"
          name="new-password"
          type="password"
          autoComplete="new-password"
          required
          hint={`At least ${String(PASSWORD_MIN_LENGTH)} characters. A few random words work well.`}
          error={problems.next}
          value={next}
          onChange={(e) => {
            setNext(e.target.value);
          }}
        />
        <TextField
          label="New password again"
          name="confirm-password"
          type="password"
          autoComplete="new-password"
          required
          error={problems.confirm}
          value={confirm}
          onChange={(e) => {
            setConfirm(e.target.value);
          }}
        />
        {problems.form !== undefined && (
          <p role="alert" className="text-danger">
            {problems.form}
          </p>
        )}
        <Button
          type="submit"
          busy={busy}
          disabled={current === '' || next === '' || confirm === ''}
        >
          {busy ? 'Saving…' : 'Save new password'}
        </Button>
      </form>
      {forced ? (
        <button
          type="button"
          className="min-h-11 self-start underline"
          onClick={() => {
            void signOut();
          }}
        >
          Log out instead
        </button>
      ) : (
        <Link to={returnTo} className="min-h-11 self-start underline">
          Back
        </Link>
      )}
    </main>
  );
}
