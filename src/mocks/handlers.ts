import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import type { Role } from '../lib/roles';

type Me = components['schemas']['Me'];

// Typed against the generated schema, so a change to /me in the spec breaks the build here.
export const signedInAdmin: Me = {
  user: { sub: 'user-1', username: 'ada@example.com', name: 'Ada Admin', email: 'ada@example.com' },
  role: 'admin',
  mustChangePassword: false,
  csrfToken: 'csrf-test-token',
  expiresAt: '2030-01-01T00:00:00.000Z',
};

export function meAs(role: Role, over: Partial<Me> = {}) {
  return http.get('/api/v1/me', () => HttpResponse.json({ ...signedInAdmin, role, ...over }));
}

export const error = (code: string, message: string, status: number, headers?: HeadersInit) =>
  HttpResponse.json(
    { error: { code, message, requestId: 'req-1' } },
    { status, ...(headers !== undefined && { headers }) },
  );

// Like the hub: sign-out is a change, so it needs the CSRF token from /me.
export const signOut = http.post('/auth/sign-out', ({ request }) =>
  request.headers.get('X-CSRF-Token') === signedInAdmin.csrfToken
    ? new HttpResponse(null, { status: 204 })
    : error('CSRF_REJECTED', 'Missing or wrong CSRF token', 403),
);

// Every admin page asks for the system status (the banner), so a test that does not care gets a
// system where everything runs.
const runningSystem: components['schemas']['SystemStatus'] = {
  checkedAt: '2026-11-11T12:00:00.000Z',
  overall: 'ok',
  components: [],
};

const emptyPage = () => HttpResponse.json({ items: [], nextCursor: null, total: 0 });

// What the Overview asks for, so a screen that is opened first (it is the home page) has an answer.
// A test of one of these screens puts its own handler in front.
export const handlers = [
  http.get('/api/v1/me', () => HttpResponse.json(signedInAdmin)),
  http.get('/api/v1/repos', emptyPage),
  http.get('/api/v1/scans', emptyPage),
  http.get('/api/v1/reviews', emptyPage),
  http.get('/api/v1/contracts', emptyPage),
  http.get('/api/v1/providers', emptyPage),
  http.get('/api/v1/analytics', () =>
    HttpResponse.json({
      dataAsOf: null,
      caught: 0,
      byConfidence: {},
      byOutcome: {},
      byStage: [],
      trend: [],
      byRepo: [],
      agentQuality: { byRepo: [], byCategory: [] },
    }),
  ),
  http.get('/api/v1/system/status', () => HttpResponse.json(runningSystem)),
  signOut,
];

export const unauthenticated = http.get('/api/v1/me', () =>
  error('UNAUTHENTICATED', 'Sign in first', 401),
);
