import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import { error } from '../mocks/handlers';
import { server } from '../mocks/server';

export type Scan = components['schemas']['ScanJob'];
export type RepoDetail = components['schemas']['RepoDetail'];
export type Version = components['schemas']['BrainVersionSummary'];

export const scan = (over: Partial<Scan> & { repoId: string }): Scan => ({
  sha: 'abcdef1234567890abcdef1234567890abcdef12',
  type: 'full',
  status: 'succeeded',
  attempts: 1,
  createdAt: '2026-11-10T10:00:00.000Z',
  updatedAt: '2026-11-10T10:05:00.000Z',
  ...over,
});

export const detail = (over: Partial<RepoDetail> = {}): RepoDetail => ({
  repoId: 'host',
  host: 'github',
  gitUrl: 'https://github.com/acme/host.git',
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
    updatedAt: '2026-11-10T10:05:00.000Z',
  },
  scannedAt: '2026-11-10T10:05:00.000Z',
  counts: { exposes: 4, consumes: 2, problems: 0 },
  stack: {
    packages: [
      {
        path: '',
        languages: ['typescript'],
        runtimes: ['node'],
        frameworks: ['react'],
        bundler: 'vite',
        federation: 'module-federation',
        packageManager: 'pnpm',
        extractors: ['react-components', 'module-federation'],
      },
    ],
    unsupported: ['deployment-config'],
  },
  recentScans: [],
  ...over,
});

export const version = (n: number, over: Partial<Version> = {}): Version => ({
  version: n,
  commitSha: `${String(n).repeat(7)}0000000000`,
  scannedAt: '2026-11-10T10:00:00.000Z',
  current: false,
  counts: { exposes: n, consumes: 1, problems: 0 },
  extractorVersions: {},
  parserVersions: {},
  ...over,
});

/**
 * A hub that lists scans the way the real one does (search, filter, sort, offset cursors, total),
 * takes a retry, and answers for one repo's page. `calls` records what the screens sent.
 */
export function fakeScansHub(
  scans: Scan[],
  options: {
    repo?: RepoDetail | null;
    versions?: Version[];
    /** The files the latest scan could not read, listed by `GET /repos/{id}/problems`. */
    problems?: { path: string; message: string }[];
    retry?: () => Response | undefined;
    scanNow?: () => Response | undefined;
  } = {},
) {
  const calls = {
    list: [] as Record<string, string>[],
    retry: [] as { repoId: string; body: Record<string, unknown> }[],
    versions: [] as Record<string, string>[],
    problems: [] as Record<string, string>[],
    csrf: [] as (string | null)[],
  };
  const versions = options.versions ?? [];

  const problems = options.problems ?? [];
  server.use(
    http.get('/api/v1/repos/:repoId/problems', ({ request }) => {
      const url = new URL(request.url);
      calls.problems.push(Object.fromEntries(url.searchParams));
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const sort = (url.searchParams.get('sort') ?? 'path') as 'path' | 'message';
      const dir = url.searchParams.get('order') === 'desc' ? -1 : 1;
      const size = Number(url.searchParams.get('limit') ?? 50);
      const from = Number(url.searchParams.get('cursor') ?? 0);
      const matching = problems
        .filter((p) => `${p.path} ${p.message}`.toLowerCase().includes(q))
        .sort((a, b) => (a[sort] < b[sort] ? -1 : a[sort] > b[sort] ? 1 : 0) * dir);
      const next = from + size;
      return HttpResponse.json({
        version: 3,
        items: matching.slice(from, next),
        nextCursor: next < matching.length ? String(next) : null,
        total: matching.length,
      });
    }),
    http.get('/api/v1/scans', ({ request }) => {
      const url = new URL(request.url);
      calls.list.push(Object.fromEntries(url.searchParams));
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const status = url.searchParams.get('status');
      const sort = (url.searchParams.get('sort') ?? 'updatedAt') as keyof Scan;
      const dir = url.searchParams.get('order') === 'asc' ? 1 : -1;
      const size = Number(url.searchParams.get('limit') ?? 50);
      const from = Number(url.searchParams.get('cursor') ?? 0);
      const matching = scans
        .filter((s) => (status === null ? true : s.status === status))
        .filter((s) => `${s.repoId} ${s.sha}`.toLowerCase().includes(q))
        .sort((a, b) => {
          const [x, y] = [String(a[sort] ?? ''), String(b[sort] ?? '')];
          return (x < y ? -1 : x > y ? 1 : 0) * dir;
        });
      const next = from + size;
      return HttpResponse.json({
        items: matching.slice(from, next),
        nextCursor: next < matching.length ? String(next) : null,
        total: matching.length,
      });
    }),
    http.post('/api/v1/repos/:repoId/scans', async ({ request, params }) => {
      const body = (await request.json()) as Record<string, unknown>;
      calls.retry.push({ repoId: String(params['repoId']), body });
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      const refused = (body['sha'] === undefined ? options.scanNow : options.retry)?.();
      if (refused !== undefined) return refused;
      return HttpResponse.json(
        { accepted: true, scan: scan({ repoId: String(params['repoId']), status: 'queued' }) },
        { status: 202 },
      );
    }),
    http.get('/api/v1/repos/:repoId', ({ params }) =>
      options.repo === null || options.repo === undefined
        ? error('REPO_NOT_FOUND', `No repo ${String(params['repoId'])} is registered`, 404)
        : HttpResponse.json(options.repo),
    ),
    http.get('/api/v1/repos/:repoId/versions', ({ request }) => {
      const url = new URL(request.url);
      calls.versions.push(Object.fromEntries(url.searchParams));
      const size = Number(url.searchParams.get('limit') ?? 50);
      const from = Number(url.searchParams.get('cursor') ?? 0);
      const newestFirst = [...versions].sort((a, b) => b.version - a.version);
      const next = from + size;
      return HttpResponse.json({
        items: newestFirst.slice(from, next),
        nextCursor: next < newestFirst.length ? String(next) : null,
        total: newestFirst.length,
      });
    }),
  );
  return { calls };
}
