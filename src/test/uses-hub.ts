import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import { error } from '../mocks/handlers';
import { server } from '../mocks/server';

export type Contract = components['schemas']['ContractSummary'];
export type Consumers = components['schemas']['ConsumersResponse'];

export const contract = (over: Partial<Contract> = {}): Contract => ({
  contractId: 'host:component:./ui#Button',
  providerRepo: 'host',
  kind: 'component',
  consumerRepos: 2,
  uses: 5,
  ...over,
});

export const consumers = (over: Partial<Consumers> = {}): Consumers => ({
  contract: {
    contractId: 'host:component:./ui#Button',
    kind: 'component',
    name: './ui#Button',
    location: { path: 'src/ui/index.js', line: 12 },
    confidence: 'high',
    providerRepo: 'host',
    providerVersion: 3,
  },
  consumers: [
    {
      repo: 'cart',
      packagePath: '.',
      version: 2,
      usages: [
        {
          path: 'src/Page.jsx',
          line: 101,
          snippet: '<Button onClick={buy} />',
          foundBy: ['react@1.0.0'],
        },
        { path: 'src/Other.jsx', line: 7, foundBy: ['react@1.0.0'] },
      ],
    },
    {
      repo: 'catalog',
      packagePath: 'packages/ui',
      version: 4,
      inRange: false,
      usages: [{ path: 'src/List.jsx', line: 3, foundBy: ['js-modules@1.3.0'] }],
    },
  ],
  totalConsumers: 2,
  nextCursor: null,
  builtFromVersions: { host: 3, cart: 2 },
  coverage: {
    trackedRepos: ['host', 'cart', 'catalog'],
    consumerRepos: ['cart', 'catalog'],
    unresolvedRemotes: [],
  },
  warnings: [],
  ...over,
});

/**
 * A hub that lists contracts the way the real one does (search, sort, offset cursors, total) and
 * answers who uses each. `calls` records what the screens sent.
 */
export function fakeUsesHub(
  contracts: Contract[],
  answers: Record<string, Consumers | 'not-found'> = {},
) {
  const calls = { list: [] as Record<string, string>[], consumers: [] as Record<string, string>[] };
  server.use(
    http.get('/api/v1/contracts', ({ request }) => {
      const url = new URL(request.url);
      calls.list.push(Object.fromEntries(url.searchParams));
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const sort = (url.searchParams.get('sort') ?? 'consumerRepos') as keyof Contract;
      const dir = url.searchParams.get('order') === 'asc' ? 1 : -1;
      const size = Number(url.searchParams.get('limit') ?? 50);
      const from = Number(url.searchParams.get('cursor') ?? 0);
      const matching = contracts
        .filter((c) => c.contractId.toLowerCase().includes(q))
        .sort((a, b) => {
          const [x, y] = [a[sort], b[sort]];
          return (x < y ? -1 : x > y ? 1 : 0) * dir;
        });
      const next = from + size;
      return HttpResponse.json({
        items: matching.slice(from, next),
        nextCursor: next < matching.length ? String(next) : null,
        total: matching.length,
      });
    }),
    http.get('/api/v1/consumers', ({ request }) => {
      const url = new URL(request.url);
      calls.consumers.push(Object.fromEntries(url.searchParams));
      const answer = answers[url.searchParams.get('contractId') ?? ''];
      if (answer === undefined || answer === 'not-found')
        return error('CONTRACT_NOT_FOUND', 'No tracked repo provides that contract', 404);
      return HttpResponse.json(answer);
    }),
  );
  return { calls };
}
