import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import { server } from '../mocks/server';

export type AuditEntry = components['schemas']['AuditEntry'];

export const entry = (over: Partial<AuditEntry> = {}): AuditEntry => ({
  id: 'e1',
  actor: 'ada@example.com',
  action: 'repo.register',
  target: { type: 'repo', id: 'host' },
  outcome: 'succeeded',
  requestId: 'req-1',
  at: '2026-11-10T10:00:00.000Z',
  ...over,
});

/**
 * A hub that lists the audit log the way the real one does (search, sort, offset cursors, total).
 * `calls` records what the screen sent.
 */
export function fakeAuditHub(entries: AuditEntry[]) {
  const calls = { list: [] as Record<string, string>[] };
  server.use(
    http.get('/api/v1/audit', ({ request }) => {
      const url = new URL(request.url);
      calls.list.push(Object.fromEntries(url.searchParams));
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const sort = (url.searchParams.get('sort') ?? 'at') as keyof AuditEntry;
      const dir = url.searchParams.get('order') === 'asc' ? 1 : -1;
      const size = Number(url.searchParams.get('limit') ?? 50);
      const from = Number(url.searchParams.get('cursor') ?? 0);
      const matching = entries
        .filter((e) => `${e.actor} ${e.action} ${e.target.id}`.toLowerCase().includes(q))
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
  );
  return { calls };
}
