import { Navigate, Outlet, useLocation } from 'react-router';
import { ErrorState, LoadingState } from '../../components/states';
import { useSession } from './session';

// Everything except the sign-in page needs a session, and a person who must still choose a password
// can reach only the page for that. A signed-out visitor is sent to /sign-in and
// comes back to the address they asked for.
export function RequireSession() {
  const session = useSession();
  const location = useLocation();

  if (session.status === 'loading') {
    return (
      <main className="mx-auto max-w-2xl p-4">
        <LoadingState label="Checking your session…" />
      </main>
    );
  }
  if (session.status === 'error') {
    return (
      <main className="mx-auto max-w-2xl p-4">
        <ErrorState
          title="Could Not Reach the Hub"
          message={session.message}
          onRetry={session.retry}
          busy={session.retrying}
        />
      </main>
    );
  }
  if (session.status === 'signed-out') {
    const params = new URLSearchParams({
      returnTo: location.pathname + location.search + location.hash,
    });
    if (session.ended) params.set('reason', 'ended');
    return <Navigate to={`/sign-in?${params}`} replace />;
  }
  // Until a password of their own is chosen, the hub allows nothing else, so there is nowhere else to go.
  if (session.mustChangePassword && location.pathname !== '/change-password') {
    const params = new URLSearchParams({
      returnTo: location.pathname + location.search + location.hash,
    });
    return <Navigate to={`/change-password?${params}`} replace />;
  }
  return <Outlet />;
}
