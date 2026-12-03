import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import { error, signedInAdmin } from '../mocks/handlers';
import { server } from '../mocks/server';

type GitHubApp = components['schemas']['GitHubAppSettings'];
type TestResult = components['schemas']['TestGitHubAppResult'];

export const savedApp: GitHubApp = {
  appId: 4242,
  fingerprint: 'SHA256:abc123',
  hasWebhookSecret: true,
  updatedAt: '2026-11-10T10:00:00.000Z',
  updatedBy: 'user:ada@example.com',
};

export const connected: TestResult = {
  ok: true,
  app: { slug: 'crar', name: 'Cross-Repo AI Review' },
  installations: [{ account: 'acme', accountType: 'Organization', repositories: 'selected' }],
};

/**
 * A hub that remembers the GitHub App, for tests of the screen. `calls` records what was sent
 * with the CSRF header; `over` makes one kind of call answer with something else.
 */
export function fakeGitHubHub(
  initial: GitHubApp | null = savedApp,
  over: {
    put?: () => Response | undefined;
    test?: (gitUrl: string | undefined) => Response | undefined;
    remove?: () => Response | undefined;
  } = {},
) {
  let current: GitHubApp | null = initial;
  const calls = {
    put: [] as Record<string, unknown>[],
    test: [] as (string | undefined)[],
    remove: 0,
    csrf: [] as (string | null)[],
  };
  server.use(
    http.get('/api/v1/settings/github-app', () =>
      current === null
        ? error('GITHUB_APP_NOT_CONFIGURED', 'No GitHub App is saved', 404)
        : HttpResponse.json(current),
    ),
    http.put('/api/v1/settings/github-app', async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      calls.put.push(body);
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      const refused = over.put?.();
      if (refused !== undefined) return refused;
      current = {
        appId: Number(body['appId']),
        fingerprint: 'SHA256:newkey',
        hasWebhookSecret:
          typeof body['webhookSecret'] === 'string' || (initial?.hasWebhookSecret ?? false),
        updatedAt: '2026-11-10T11:00:00.000Z',
        updatedBy: `user:${signedInAdmin.user.username}`,
      };
      return HttpResponse.json(current);
    }),
    http.delete('/api/v1/settings/github-app', ({ request }) => {
      calls.remove += 1;
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      const refused = over.remove?.();
      if (refused !== undefined) return refused;
      current = null;
      return new HttpResponse(null, { status: 204 });
    }),
    http.post('/api/v1/settings/github-app/test', async ({ request }) => {
      const { gitUrl } = (await request.json()) as { gitUrl?: string };
      calls.test.push(gitUrl);
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      return (
        over.test?.(gitUrl) ??
        HttpResponse.json(gitUrl === undefined ? connected : { ...connected, repo: 'acme/host' })
      );
    }),
  );
  return { calls, current: () => current };
}
