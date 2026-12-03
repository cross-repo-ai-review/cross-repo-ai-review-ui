import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { useQueryView } from '../../lib/use-query-view';
import { useEffect, type ReactNode } from 'react';
import { api } from '../../api/client';
import { authMiddleware } from '../../api/auth-middleware';
import type { components } from '../../api/schema';
import type { Role } from '../../lib/roles';

type Me = components['schemas']['Me'];

// What the `me` query holds. `ended` is true when a session that existed stopped working while
// the page was open, so the sign-in page can say so.
type MeResult = { kind: 'signed-in'; me: Me } | { kind: 'signed-out'; ended: boolean };

export type SessionState =
  | { status: 'loading' }
  | { status: 'signed-out'; ended: boolean }
  | { status: 'error'; message: string; retry: () => void; retrying: boolean }
  | {
      status: 'signed-in';
      name: string;
      username: string;
      role: Role;
      expiresAt: string;
      /** True until the person has chosen their own password; the hub allows nothing else until then. */
      mustChangePassword: boolean;
    };

// One definition of the query, so reads and writes of its cache share a typed key.
const meQuery = queryOptions<MeResult>({
  queryKey: ['me'],
  retry: false,
  // Coming back to the tab is the moment a session is most likely to have ended.
  refetchOnWindowFocus: true,
  queryFn: async () => {
    const { data, error, response } = await api.GET('/api/v1/me');
    // 401 is a normal answer here, not an error: nobody is signed in.
    if (response.status === 401) return { kind: 'signed-out', ended: false };
    if (error || !data) throw new Error(error?.error.message ?? 'The hub did not answer.');
    return { kind: 'signed-in', me: data };
  },
});

// Installs the CSRF and expiry handling on the shared API client for as long as the app is mounted.
export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const middleware = authMiddleware({
      getCsrfToken: () => {
        const current = queryClient.getQueryData(meQuery.queryKey);
        return current?.kind === 'signed-in' ? current.me.csrfToken : undefined;
      },
      onSessionEnded: () => {
        const current = queryClient.getQueryData(meQuery.queryKey);
        if (current?.kind === 'signed-in') {
          const ended: MeResult = { kind: 'signed-out', ended: true };
          queryClient.setQueryData(meQuery.queryKey, ended);
        }
      },
    });
    api.use(middleware);
    return () => api.eject(middleware);
  }, [queryClient]);

  return children;
}

export function useSession(): SessionState {
  const query = useQuery(meQuery);

  const view = useQueryView(query);

  if (view.pending) return { status: 'loading' };
  if (view.failure !== undefined) {
    return {
      status: 'error',
      message: view.failure.message,
      retry: () => void query.refetch(),
      retrying: query.isFetching,
    };
  }
  if (query.data === undefined) return { status: 'loading' };
  if (query.data.kind === 'signed-out') return { status: 'signed-out', ended: query.data.ended };
  const { user, role, expiresAt, mustChangePassword } = query.data.me;
  return {
    status: 'signed-in',
    name: user.name ?? user.email ?? user.username,
    username: user.username,
    role,
    expiresAt,
    mustChangePassword,
  };
}

/** What the hub said when it refused, in words for the form. */
export interface Refusal {
  code: string;
  message: string;
  /** Seconds to wait, when the hub is throttling. */
  retryAfterSeconds?: number;
}

type Outcome = { ok: true } | { ok: false; refusal: Refusal };

function refusalOf(error: unknown, response: Response): Refusal {
  const body = (error as { error?: { code?: string; message?: string } } | undefined)?.error;
  const retry = Number(response.headers.get('Retry-After'));
  const code = body?.code ?? 'UNKNOWN';
  if (code === 'TOO_MANY_ATTEMPTS') {
    const minutes = Number.isFinite(retry) && retry > 0 ? Math.ceil(retry / 60) : undefined;
    return {
      code,
      message:
        minutes === undefined
          ? 'Too many failed attempts. Try again later.'
          : `Too many failed attempts. Try again in ${String(minutes)} ${minutes === 1 ? 'minute' : 'minutes'}.`,
      ...(minutes !== undefined && { retryAfterSeconds: retry }),
    };
  }
  return { code, message: body?.message ?? 'The hub did not accept that. Try again.' };
}

function remember(queryClient: ReturnType<typeof useQueryClient>, me: Me): void {
  const signedIn: MeResult = { kind: 'signed-in', me };
  queryClient.setQueryData(meQuery.queryKey, signedIn);
}

/** Signs in with a username and password. The hub's answer is the same body as `GET /me`. */
export function useSignIn() {
  const queryClient = useQueryClient();
  return async (username: string, password: string): Promise<Outcome> => {
    const { data, error, response } = await api.POST('/auth/sign-in', {
      body: { username, password },
    });
    if (data === undefined) return { ok: false, refusal: refusalOf(error, response) };
    remember(queryClient, data);
    return { ok: true };
  };
}

/** Chooses a new password. The hub ends every session and starts a fresh one with a new CSRF token. */
export function useChangePassword() {
  const queryClient = useQueryClient();
  return async (currentPassword: string, newPassword: string): Promise<Outcome> => {
    const { data, error, response } = await api.POST('/api/v1/me/password', {
      body: { currentPassword, newPassword },
    });
    if (data === undefined) return { ok: false, refusal: refusalOf(error, response) };
    remember(queryClient, data);
    return { ok: true };
  };
}

// Signs out on the hub, then forgets the session here. A failure leaves the person signed in and
// says why (the hub's `CSRF_REJECTED`, for example).
export function useSignOut() {
  const queryClient = useQueryClient();
  return async (): Promise<string | null> => {
    const { error, response } = await api.POST('/auth/sign-out');
    // 401: the session was already gone, which is what signing out wanted anyway.
    if (!response.ok && response.status !== 401) {
      return (
        (error as { error?: { message?: string } } | undefined)?.error?.message ?? 'Logout failed.'
      );
    }
    const signedOut: MeResult = { kind: 'signed-out', ended: false };
    queryClient.setQueryData(meQuery.queryKey, signedOut);
    return null;
  };
}
