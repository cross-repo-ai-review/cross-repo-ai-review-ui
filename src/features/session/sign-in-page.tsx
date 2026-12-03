import { useState, type FormEvent } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { Button, TextField } from '../../components/form';
import { LoadingState } from '../../components/states';
import { safeReturnTo } from '../../lib/return-to';
import { useSession, useSignIn } from './session';

export function SignInPage() {
  const session = useSession();
  const signIn = useSignIn();
  const [params] = useSearchParams();
  const returnTo = safeReturnTo(params.get('returnTo'));
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  // Signed in (also right after the form succeeds): go where the person was going. If they still
  // have to choose a password, the session guard sends them on from there.
  if (session.status === 'signed-in') return <Navigate to={returnTo} replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const outcome = await signIn(username.trim(), password);
    if (!outcome.ok) {
      setError(outcome.refusal.message);
      setPassword('');
    }
    setBusy(false);
  };

  return (
    <>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-4 py-8">
        <img
          src="/logo.svg"
          alt=""
          width={200}
          height={183}
          className="mx-auto h-auto w-40 rounded-xl bg-logo-tile p-2"
        />
        <h1 className="text-center text-2xl font-semibold">Cross-Repo AI Review</h1>
        {session.status === 'loading' ? (
          <LoadingState label="Checking your session…" />
        ) : (
          <>
            {params.get('reason') === 'ended' && (
              <p role="status" className="rounded-lg border border-warning p-3 text-warning">
                Your session ended. Log in again to continue.
              </p>
            )}
            {session.status === 'error' && (
              <p role="alert" className="text-danger">
                Could not reach the hub: {session.message}
              </p>
            )}
            <form
              onSubmit={(event) => void submit(event)}
              className="flex flex-col gap-4"
              noValidate
            >
              <h2 className="text-lg font-semibold">Login</h2>
              <TextField
                label="Username"
                hint="Your email address. On a new hub: admin."
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                }}
              />
              <TextField
                label="Password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                }}
              />
              {error !== undefined && (
                <p role="alert" className="text-danger">
                  {error}
                </p>
              )}
              <Button
                type="submit"
                busy={busy}
                disabled={username.trim() === '' || password === ''}
              >
                {busy ? 'Logging in…' : 'Login'}
              </Button>
            </form>
          </>
        )}
      </main>
      {/* The same holder and year as the LICENSE. */}
      <footer className="px-4 pb-6 text-center text-sm text-fg-muted">© 2026 Prostil Hardi</footer>
    </>
  );
}
