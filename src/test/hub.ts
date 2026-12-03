import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import { error, signedInAdmin } from '../mocks/handlers';
import { server } from '../mocks/server';

type Me = components['schemas']['Me'];

/**
 * A hub that remembers whether anyone is signed in, for tests of the sign-in and password forms.
 * Install it with `server.use(...hub.handlers)`; `hub.calls` records what the forms sent.
 */
export function fakeHub(
  options: {
    /** Who signs in with the right password. */
    account?: Partial<Me> & { password?: string };
    signedIn?: boolean;
  } = {},
) {
  const { password = 'right password 123', ...over } = options.account ?? {};
  const me: Me = { ...signedInAdmin, ...over };
  const state = { signedIn: options.signedIn ?? false, mustChange: me.mustChangePassword };
  const calls: { signIn: unknown[]; changePassword: unknown[]; csrf: (string | null)[] } = {
    signIn: [],
    changePassword: [],
    csrf: [],
  };
  const current = (): Me => ({ ...me, mustChangePassword: state.mustChange });

  const handlers = [
    http.get('/api/v1/me', () =>
      state.signedIn
        ? HttpResponse.json(current())
        : error('UNAUTHENTICATED', 'Sign in first', 401),
    ),
    http.post('/auth/sign-in', async ({ request }) => {
      const body = (await request.json()) as { username: string; password: string };
      calls.signIn.push(body);
      if (body.username !== me.user.username || body.password !== password)
        return error('INVALID_CREDENTIALS', 'Wrong username or password', 401);
      state.signedIn = true;
      return HttpResponse.json(current());
    }),
    http.post('/api/v1/me/password', async ({ request }) => {
      const body = (await request.json()) as { currentPassword: string; newPassword: string };
      calls.changePassword.push(body);
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      if (!state.signedIn) return error('UNAUTHENTICATED', 'Sign in first', 401);
      if (body.currentPassword !== password)
        return error('CURRENT_PASSWORD_WRONG', 'The current password is not right', 403);
      if (body.newPassword.length < 12)
        return error(
          'PASSWORD_TOO_WEAK',
          'The new password is not accepted: use at least 12 characters',
          400,
        );
      state.mustChange = false;
      return HttpResponse.json({ ...current(), csrfToken: 'csrf-after-change' });
    }),
    http.post('/auth/sign-out', () => {
      state.signedIn = false;
      return new HttpResponse(null, { status: 204 });
    }),
  ];
  server.use(...handlers);
  return { state, calls, handlers };
}
