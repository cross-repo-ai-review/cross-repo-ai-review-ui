import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import { error } from '../mocks/handlers';
import { server } from '../mocks/server';

export type AnalyticsReport = components['schemas']['AnalyticsReport'];

export const analyticsReport = (over: Partial<AnalyticsReport> = {}): AnalyticsReport => ({
  dataAsOf: '2026-11-20T00:00:00.000Z',
  caught: 10,
  byConfidence: { high: 6, possible: 3, unrecorded: 1 },
  byOutcome: { open: 3, fixed: 4, overridden: 1, merged_unresolved: 2 },
  byStage: [
    { stage: 'consumer-build', total: 6, byConfidence: { high: 5, possible: 1 } },
    { stage: 'deploy', total: 3, byConfidence: { high: 1, possible: 2 } },
    { stage: 'none', total: 1, byConfidence: { unrecorded: 1 } },
  ],
  trend: [
    { weekStart: '2026-11-02T00:00:00.000Z', total: 4, byConfidence: { high: 3, possible: 1 } },
    {
      weekStart: '2026-11-09T00:00:00.000Z',
      total: 6,
      byConfidence: { high: 3, possible: 2, unrecorded: 1 },
    },
  ],
  byRepo: [
    { repo: 'cart', caughtIn: 7, causedAsProvider: 0 },
    { repo: 'host', caughtIn: 3, causedAsProvider: 10 },
  ],
  agentQuality: {
    byRepo: [
      { repo: 'cart', posted: 7, handled: 1, rate: 1 / 7 },
      { repo: 'host', posted: 3, handled: 0, rate: 0 },
    ],
    byCategory: [{ category: 'cross_repo_breaking', posted: 10, handled: 1, rate: 0.1 }],
  },
  ...over,
});

/** A hub that answers the analytics report, and records the filters the screen asked with. */
export function fakeAnalyticsHub(
  report: AnalyticsReport | (() => Response) = analyticsReport(),
  repos: string[] = ['cart', 'host'],
) {
  const calls: Record<string, string>[] = [];
  server.use(
    http.get('/api/v1/analytics', ({ request }) => {
      calls.push(Object.fromEntries(new URL(request.url).searchParams));
      return typeof report === 'function' ? report() : HttpResponse.json(report);
    }),
    http.get('/api/v1/repos', () =>
      HttpResponse.json({
        items: repos.map((repoId) => ({
          repoId,
          host: 'github',
          gitUrl: `https://github.com/acme/${repoId}.git`,
          trackedBranch: 'main',
          enabled: true,
          localOnly: false,
          reviewPromptUrl: null,
          brain: {
            state: 'fresh',
            version: 1,
            commitSha: 'a'.repeat(40),
            updatedAt: '2026-11-10T10:00:00.000Z',
          },
          createdAt: '2026-11-01T10:00:00.000Z',
          updatedAt: '2026-11-10T10:00:00.000Z',
        })),
        nextCursor: null,
        total: repos.length,
      }),
    ),
  );
  return { calls, fail: () => error('INTERNAL', 'Boom', 500) };
}
