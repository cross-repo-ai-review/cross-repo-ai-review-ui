import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import { error } from '../mocks/handlers';
import { server } from '../mocks/server';

export type Review = components['schemas']['ReviewSummary'];
export type ReviewDetail = components['schemas']['ReviewDetail'];
export type ReviewFinding = components['schemas']['ReviewFinding'];

export const SHA = 'a'.repeat(40);

export const review = (over: Partial<Review> = {}): Review => ({
  repo: 'host',
  pr: 7,
  headSha: SHA,
  headRef: 'feat/remove-card',
  baseRef: 'main',
  status: 'succeeded',
  verdict: 'breaks-now',
  findings: 2,
  durationMs: 4_000,
  createdAt: '2026-11-10T10:00:00.000Z',
  updatedAt: '2026-11-10T10:05:00.000Z',
  finishedAt: '2026-11-10T10:05:00.000Z',
  ...over,
});

export const finding = (over: Partial<ReviewFinding> = {}): ReviewFinding => ({
  fingerprint: 'fp-1',
  category: 'cross_repo_breaking',
  severity: 'high',
  title: 'Card was removed',
  contractId: 'host:component:./ui#Card',
  provider: { repo: 'host', path: 'src/ui.jsx', line: 12 },
  consumers: [
    {
      repo: 'cart',
      path: 'src/App.jsx',
      line: 3,
      verdict: 'breaks-now',
      ai: { assessment: 'breaks', reason: 'Card is rendered here' },
    },
  ],
  reason: 'The PR removes Card and cart still uses it.',
  fixes: [{ repo: 'host', kind: 'backward-compatible', snippet: 'export { Card } from "./Card"' }],
  verified: true,
  commented: true,
  ...over,
});

export const detail = (over: Partial<ReviewDetail> = {}): ReviewDetail => {
  const { findings: count, ...summary } = review();
  void count;
  return {
    ...summary,
    findings: [
      finding(),
      finding({
        fingerprint: 'fp-2',
        severity: 'low',
        title: 'Odd name',
        consumers: [],
        fixes: [],
      }),
    ],
    brainVersions: [
      { repoId: 'host', version: 3 },
      { repoId: 'cart', version: 2 },
    ],
    tokens: { input: 100, output: 20 },
    modelCalls: [
      {
        role: 'impact-analyser',
        prompt: 'impact-analyser@1',
        provider: 'local-ollama',
        model: 'llama',
        inputTokens: 100,
        outputTokens: 20,
        durationMs: 900,
      },
    ],
    changes: [
      {
        contractId: 'host:component:./ui#Card',
        name: './ui#Card',
        kind: 'component',
        change: 'removed',
        severity: 'breaking',
        path: 'src/ui.jsx',
        line: 12,
      },
    ],
    conflictsWith: [],
    dependsOn: [],
    ...over,
  };
};

/**
 * A hub that lists reviews the way the real one does (search, filters, sort, offset cursors, total)
 * opens one, and runs one again (`options.rerun` may refuse it). `calls` records what the screens sent.
 */
export function fakeReviewsHub(
  reviews: Review[],
  opened: ReviewDetail[] = [],
  options: { rerun?: () => Response | undefined } = {},
) {
  const calls = {
    list: [] as Record<string, string>[],
    opened: [] as string[],
    rerun: [] as string[],
    csrf: [] as (string | null)[],
  };
  server.use(
    http.get('/api/v1/reviews', ({ request }) => {
      const url = new URL(request.url);
      calls.list.push(Object.fromEntries(url.searchParams));
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const status = url.searchParams.get('status');
      const verdict = url.searchParams.get('verdict');
      const sort = (url.searchParams.get('sort') ?? 'updatedAt') as keyof Review;
      const dir = url.searchParams.get('order') === 'asc' ? 1 : -1;
      const size = Number(url.searchParams.get('limit') ?? 50);
      const from = Number(url.searchParams.get('cursor') ?? 0);
      const matching = reviews
        .filter((r) => (status === null ? true : r.status === status))
        .filter((r) => (verdict === null ? true : r.verdict === verdict))
        .filter((r) => `${r.repo} ${r.headRef ?? ''} ${r.headSha}`.toLowerCase().includes(q))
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
    http.get('/api/v1/reviews/:repo/:pr/:headSha', ({ params }) => {
      const id = `${String(params['repo'])}#${String(params['pr'])}#${String(params['headSha'])}`;
      calls.opened.push(id);
      const found = opened.find((r) => `${r.repo}#${String(r.pr)}#${r.headSha}` === id);
      return found === undefined
        ? error('REVIEW_NOT_FOUND', `No review of ${id}`, 404)
        : HttpResponse.json(found);
    }),
    http.post('/api/v1/reviews/:repo/:pr/:headSha/rerun', ({ params, request }) => {
      calls.rerun.push(
        `${String(params['repo'])}#${String(params['pr'])}#${String(params['headSha'])}`,
      );
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      const refused = options.rerun?.();
      if (refused !== undefined) return refused;
      return HttpResponse.json(
        {
          repo: String(params['repo']),
          pr: Number(params['pr']),
          headSha: String(params['headSha']),
          status: 'pending',
          reruns: 1,
        },
        { status: 202 },
      );
    }),
  );
  return { calls };
}
