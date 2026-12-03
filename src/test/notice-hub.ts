import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import { error } from '../mocks/handlers';
import { server } from '../mocks/server';

export type NoticeChannel = components['schemas']['NoticeChannel'];

export const channel = (over: Partial<NoticeChannel> = {}): NoticeChannel => ({
  repoId: 'host',
  kind: 'slack',
  host: 'hooks.slack.com',
  createdAt: '2026-11-25T10:00:00.000Z',
  createdBy: 'user:ada@example.com',
  updatedAt: '2026-11-25T10:00:00.000Z',
  updatedBy: 'user:ada@example.com',
  lastTest: null,
  ...over,
});

/** No channel on any repo: what the hub answers until an admin sets one. */
export const noChannel = http.get('/api/v1/repos/:repoId/notice-channel', () =>
  error('NOTICE_CHANNEL_NOT_FOUND', 'Repo host has no notice channel', 404),
);

/**
 * The hub's notice channel routes for one repo. It keeps what was set, answers like the hub (the
 * address never comes back, a wrong address is a 400), and records what the screen sent.
 */
export function fakeNoticeHub(
  initial: NoticeChannel | null = null,
  options: { refuseAddress?: boolean; testFails?: boolean } = {},
) {
  let current = initial;
  const calls = {
    set: [] as { kind: string; webhookUrl: string }[],
    csrf: [] as (string | null)[],
    removed: 0,
    tested: 0,
  };
  server.use(
    http.get('/api/v1/repos/:repoId/notice-channel', () =>
      current === null
        ? error('NOTICE_CHANNEL_NOT_FOUND', 'Repo host has no notice channel', 404)
        : HttpResponse.json(current),
    ),
    http.put('/api/v1/repos/:repoId/notice-channel', async ({ request, params }) => {
      const body = (await request.json()) as { kind: 'slack' | 'teams'; webhookUrl: string };
      calls.set.push(body);
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      if (options.refuseAddress === true)
        return error(
          'VALIDATION_FAILED',
          'webhookUrl: a Slack webhook address is expected (hooks.slack.com)',
          400,
        );
      current = channel({
        repoId: String(params.repoId),
        kind: body.kind,
        host: body.kind === 'slack' ? 'hooks.slack.com' : 'contoso.webhook.office.com',
        updatedAt: '2026-11-25T12:00:00.000Z',
      });
      return HttpResponse.json(current);
    }),
    http.delete('/api/v1/repos/:repoId/notice-channel', ({ params }) => {
      calls.removed += 1;
      current = null;
      return HttpResponse.json({ repoId: String(params.repoId) });
    }),
    http.post('/api/v1/repos/:repoId/notice-channel/test', () => {
      calls.tested += 1;
      const ok = options.testFails !== true;
      if (current !== null)
        current = {
          ...current,
          lastTest: {
            ok,
            by: 'user:ada@example.com',
            at: '2026-11-25T13:00:00.000Z',
            code: ok ? null : 'NOTICE_DELIVERY_FAILED',
          },
        };
      return HttpResponse.json(ok ? { ok: true } : { ok: false, code: 'NOTICE_DELIVERY_FAILED' });
    }),
  );
  return { calls, now: () => current };
}
