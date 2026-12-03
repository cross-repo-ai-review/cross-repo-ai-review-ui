import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import { error, signedInAdmin } from '../mocks/handlers';
import { server } from '../mocks/server';
import { savedSettings, testedSettings } from './mail-hub';

export type User = components['schemas']['User'];

export const user = (over: Partial<User> & { username: string }): User => ({
  id: `id-${over.username}`,
  email: over.username,
  role: 'viewer',
  enabled: true,
  mustChangePassword: false,
  createdBy: 'user:ada@example.com',
  createdAt: '2026-11-01T10:00:00.000Z',
  ...over,
});

/** The signed-in admin, as the hub lists them. */
export const ada = user({
  username: signedInAdmin.user.username,
  name: 'Ada Admin',
  role: 'admin',
  lastSignInAt: '2026-11-10T09:00:00.000Z',
});

/**
 * A hub that remembers the accounts, for tests of the People screen. `calls` records what the
 * screen sent, with the CSRF header; `refuse` makes one kind of call answer with an error.
 */
export function fakeUsersHub(
  initial: User[] = [ada],
  options: {
    refuse?: Partial<Record<'add' | 'change' | 'reset' | 'remove', Response>>;
    /** What the hub says about email, which the screen needs before it lets anyone be added. Ready by default. */
    email?: 'ready' | 'none' | 'untested' | 'failed' | 'error';
  } = {},
) {
  // Copies, so a change made through the hub never leaks into a fixture another test uses.
  let users = initial.map((u) => ({ ...u }));
  const calls = {
    list: [] as Record<string, string>[],
    add: [] as Record<string, unknown>[],
    change: [] as { id: string; body: Record<string, unknown> }[],
    reset: [] as string[],
    remove: [] as string[],
    csrf: [] as (string | null)[],
  };
  const find = (id: string) => users.find((u) => u.id === id);

  server.use(
    http.get('/api/v1/settings/email', () => {
      switch (options.email ?? 'ready') {
        case 'none':
          return error('EMAIL_NOT_CONFIGURED', 'No email settings are saved', 404);
        case 'error':
          return error('INTERNAL', 'Boom', 500);
        case 'untested':
          return HttpResponse.json(savedSettings);
        case 'failed':
          return HttpResponse.json({
            ...savedSettings,
            lastTest: {
              ok: false,
              by: 'user:ada@example.com',
              at: '2026-11-10T10:30:00.000Z',
              to: 'ada@example.com',
              error: {
                code: 'MAIL_AUTH_FAILED',
                message: 'The mail server refused the username or password',
              },
            },
          });
        default:
          return HttpResponse.json(testedSettings);
      }
    }),
    http.get('/api/v1/users', ({ request }) => {
      const url = new URL(request.url);
      calls.list.push(Object.fromEntries(url.searchParams));
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const sort = (url.searchParams.get('sort') ?? 'username') as keyof User | 'status';
      const dir = url.searchParams.get('order') === 'desc' ? -1 : 1;
      const size = Number(url.searchParams.get('limit') ?? 50);
      const from = Number(url.searchParams.get('cursor') ?? 0);
      const key = (u: User): string | number =>
        sort === 'status' ? Number(u.enabled) : String(u[sort as keyof User] ?? '');
      const matching = users
        .filter((u) => `${u.username} ${u.name ?? ''}`.toLowerCase().includes(q))
        .sort((a, b) => {
          const [x, y] = [key(a), key(b)];
          return (x < y ? -1 : x > y ? 1 : a.username.localeCompare(b.username)) * dir;
        });
      const next = from + size;
      return HttpResponse.json({
        items: matching.slice(from, next),
        nextCursor: next < matching.length ? String(next) : null,
        total: matching.length,
      });
    }),
    http.post('/api/v1/users', async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      calls.add.push(body);
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      if (options.refuse?.add !== undefined) return options.refuse.add.clone();
      const email = String(body['email']);
      const added = user({
        username: email,
        role: body['role'] as User['role'],
        mustChangePassword: true,
        tempPasswordExpiresAt: '2026-11-13T10:00:00.000Z',
        ...(typeof body['name'] === 'string' && { name: body['name'] }),
      });
      users = [...users, added];
      return HttpResponse.json(added, { status: 201 });
    }),
    http.patch('/api/v1/users/:id', async ({ request, params }) => {
      const body = (await request.json()) as Record<string, unknown>;
      calls.change.push({ id: String(params['id']), body });
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      if (options.refuse?.change !== undefined) return options.refuse.change.clone();
      const found = find(String(params['id']));
      if (found === undefined) return error('USER_NOT_FOUND', 'No such person', 404);
      Object.assign(found, body);
      return HttpResponse.json(found);
    }),
    http.delete('/api/v1/users/:id', ({ request, params }) => {
      calls.remove.push(String(params['id']));
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      if (options.refuse?.remove !== undefined) return options.refuse.remove.clone();
      if (find(String(params['id'])) === undefined)
        return error('USER_NOT_FOUND', 'No such person', 404);
      users = users.filter((u) => u.id !== params['id']);
      return new HttpResponse(null, { status: 204 });
    }),
    http.post('/api/v1/users/:id/reset-password', ({ request, params }) => {
      calls.reset.push(String(params['id']));
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      if (options.refuse?.reset !== undefined) return options.refuse.reset.clone();
      const found = find(String(params['id']));
      if (found === undefined) return error('USER_NOT_FOUND', 'No such person', 404);
      found.mustChangePassword = true;
      return HttpResponse.json(found);
    }),
  );
  return { calls, current: () => users };
}
