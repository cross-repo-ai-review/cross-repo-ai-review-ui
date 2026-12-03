import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import { server } from '../mocks/server';

export type Repo = components['schemas']['RepoSummary'];

export const repo = (over: Partial<Repo> & { repoId: string }): Repo => ({
  host: 'github',
  gitUrl: `https://github.com/acme/${over.repoId}.git`,
  trackedBranch: 'main',
  enabled: true,
  localOnly: false,
  reviewPromptUrl: null,
  recommendedPrompt: false,
  deletedAt: null,
  purgeAt: null,
  brain: {
    state: 'fresh',
    version: 3,
    commitSha: 'abcdef1234567890',
    updatedAt: '2026-11-10T10:00:00.000Z',
  },
  ...over,
});

/**
 * A hub that remembers repos and lists them, `pageSize` at a time unless the screen asks for another limit, for tests of the Repos screen.
 * `calls` records what was sent to add one, with the CSRF header; `refuse` and `refuseChange` make an add or a change fail; `scan` chooses the answer to a scan.
 */
export function fakeReposHub(
  repos: Repo[],
  pageSize = 50,
  options: {
    refuse?: Response;
    refuseChange?: Response;
    scan?: () => Response;
    /** What a delete affects, as the confirmation shows it. */
    preview?: Partial<components['schemas']['DeletionPreview']>;
    /** Makes a delete, restore or removal fail. */
    refuseLifecycle?: Response;
  } = {},
) {
  // Copies, so a change made through the hub never leaks into a fixture another test uses.
  const list = repos.map((r) => ({ ...r }));
  const calls = {
    list: [] as Record<string, string>[],
    add: [] as Record<string, unknown>[],
    change: [] as { repoId: string; body: Record<string, unknown> }[],
    scan: [] as { repoId: string; body: Record<string, unknown> }[],
    /** Deletes, restores and removals for good, in order. */
    lifecycle: [] as { step: 'delete' | 'restore' | 'purge'; repoId: string }[],
    csrf: [] as (string | null)[],
  };
  const lifecycle = (step: 'delete' | 'restore' | 'purge', repoId: string) => {
    calls.lifecycle.push({ step, repoId });
    if (options.refuseLifecycle !== undefined) return options.refuseLifecycle.clone();
    const found = list.find((r) => r.repoId === repoId);
    if (found === undefined)
      return HttpResponse.json(
        { error: { code: 'REPO_NOT_FOUND', message: 'No such repo', requestId: 'r' } },
        { status: 404 },
      );
    if (step === 'purge') {
      list.splice(list.indexOf(found), 1);
      return new HttpResponse(null, { status: 204 });
    }
    found.deletedAt = step === 'delete' ? '2026-11-12T10:00:00.000Z' : null;
    found.purgeAt = step === 'delete' ? '2026-11-27T10:00:00.000Z' : null;
    return HttpResponse.json(found);
  };
  server.use(
    http.get('/api/v1/repos', ({ request }) => {
      const url = new URL(request.url);
      calls.list.push(Object.fromEntries(url.searchParams));
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const sort = url.searchParams.get('sort') ?? 'repoId';
      const dir = url.searchParams.get('order') === 'desc' ? -1 : 1;
      const size = Number(url.searchParams.get('limit') ?? pageSize);
      const from = Number(url.searchParams.get('cursor') ?? 0);
      const key = (r: Repo): string | number =>
        sort === 'status'
          ? Number(r.enabled)
          : sort === 'trackedBranch'
            ? r.trackedBranch
            : r.repoId;
      const wantDeleted = url.searchParams.get('deleted') === 'true';
      const matching = list
        .filter((r) => (r.deletedAt !== null) === wantDeleted)
        .filter((r) => `${r.repoId} ${r.gitUrl}`.toLowerCase().includes(q))
        .sort((a, b) => {
          const [x, y] = [key(a), key(b)];
          return (x < y ? -1 : x > y ? 1 : a.repoId.localeCompare(b.repoId)) * dir;
        });
      const next = from + size;
      return HttpResponse.json({
        items: matching.slice(from, next),
        nextCursor: next < matching.length ? String(next) : null,
        total: matching.length,
      });
    }),
    http.post('/api/v1/repos', async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      calls.add.push(body);
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      if (options.refuse !== undefined) return options.refuse.clone();
      const added = repo({
        repoId: String(body['repoId']),
        gitUrl: String(body['gitUrl']),
        trackedBranch: String(body['trackedBranch']),
        reviewPromptUrl:
          typeof body['reviewPromptUrl'] === 'string' ? body['reviewPromptUrl'] : null,
        brain: { state: 'unscanned', version: null, commitSha: null, updatedAt: null },
      });
      list.push(added);
      return HttpResponse.json(added, { status: 201 });
    }),
    http.patch('/api/v1/repos/:repoId', async ({ request, params }) => {
      const body = (await request.json()) as Record<string, unknown>;
      calls.change.push({ repoId: String(params['repoId']), body });
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      if (options.refuseChange !== undefined) return options.refuseChange.clone();
      const found = list.find((r) => r.repoId === params['repoId']);
      if (found === undefined)
        return HttpResponse.json(
          { error: { code: 'REPO_NOT_FOUND', message: 'No such repo', requestId: 'r' } },
          { status: 404 },
        );
      Object.assign(found, body);
      return HttpResponse.json(found);
    }),
    http.get('/api/v1/repos/:repoId/deletion-preview', ({ params }) =>
      HttpResponse.json({
        repoId: String(params['repoId']),
        usedBy: [],
        uses: [],
        openReviews: 0,
        queuedScans: 0,
        runningScans: 0,
        keepDays: 15,
        ...options.preview,
      }),
    ),
    http.delete('/api/v1/repos/:repoId', ({ params }) =>
      lifecycle('delete', String(params['repoId'])),
    ),
    http.post('/api/v1/repos/:repoId/restore', ({ params }) =>
      lifecycle('restore', String(params['repoId'])),
    ),
    http.post('/api/v1/repos/:repoId/purge', ({ params }) =>
      lifecycle('purge', String(params['repoId'])),
    ),
    http.post('/api/v1/repos/:repoId/scans', async ({ request, params }) => {
      calls.scan.push({
        repoId: String(params['repoId']),
        body: (await request.json()) as Record<string, unknown>,
      });
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      return options.scan?.() ?? queued;
    }),
  );
  return { calls };
}

const scanJob = (status: 'queued' | 'running' | 'succeeded' | 'dead') => ({
  repoId: 'host',
  sha: 'abcdef1234567890abcdef1234567890abcdef12',
  type: 'incremental',
  status,
  attempts: 0,
  createdAt: '2026-11-10T10:00:00.000Z',
  updatedAt: '2026-11-10T10:00:00.000Z',
});
const queued = HttpResponse.json({ accepted: true, scan: scanJob('queued') }, { status: 202 });
/** What the hub answers when it does not queue a scan, because of the scan's state. */
export const notQueued = (status: 'running' | 'succeeded' | 'dead') => () =>
  HttpResponse.json({ accepted: false, scan: scanJob(status) });
