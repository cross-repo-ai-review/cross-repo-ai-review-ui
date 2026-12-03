import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import { error, signedInAdmin } from '../mocks/handlers';
import { server } from '../mocks/server';

export type Provider = components['schemas']['Provider'];
export type Roles = components['schemas']['ProviderRoles'];
export type Report = components['schemas']['ConnectionReport'];

export const provider = (over: Partial<Provider> & { name: string }): Provider => ({
  type: 'openai-compatible',
  model: 'qwen2.5-coder',
  baseUrl: 'http://gpu-box:11434/v1',
  apiVersion: null,
  command: null,
  contextWindow: 32_000,
  maxOutputTokens: 4_096,
  supportsJsonOutput: true,
  temperature: 0,
  timeoutMs: 120_000,
  maxConcurrency: 1,
  dataLocation: 'local',
  acknowledgedBy: null,
  acknowledgedAt: null,
  enabled: true,
  hasCredential: false,
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-10T10:00:00.000Z',
  updatedBy: 'user:ada@example.com',
  ...over,
});

export const external = (name: string): Provider =>
  provider({
    name,
    type: 'anthropic',
    model: 'claude-test',
    baseUrl: null,
    dataLocation: 'external',
    acknowledgedBy: 'user:ada@example.com',
    acknowledgedAt: '2026-11-02T09:00:00.000Z',
    hasCredential: true,
  });

export const noRoles: Roles = { reasoning: null, summary: null, extraction: null, fallback: null };

/**
 * A hub that remembers providers and roles, lists the providers the way the real one does (search,
 * sort, offset cursors, total), and records what the screens sent, with the CSRF header.
 */
export function fakeProvidersHub(
  initial: Provider[],
  options: {
    roles?: Roles;
    report?: Report;
    refuse?: Partial<Record<'add' | 'enable' | 'remove' | 'roles' | 'test', Response>>;
  } = {},
) {
  let list = initial.map((p) => ({ ...p }));
  let roles: Roles = { ...(options.roles ?? noRoles) };
  const calls = {
    list: [] as Record<string, string>[],
    add: [] as Record<string, unknown>[],
    enable: [] as { name: string; body: Record<string, unknown> }[],
    remove: [] as string[],
    test: [] as string[],
    roles: [] as Record<string, unknown>[],
    csrf: [] as (string | null)[],
  };

  server.use(
    http.get('/api/v1/providers', ({ request }) => {
      const url = new URL(request.url);
      calls.list.push(Object.fromEntries(url.searchParams));
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const sort = url.searchParams.get('sort') ?? 'name';
      const dir = url.searchParams.get('order') === 'desc' ? -1 : 1;
      const size = Number(url.searchParams.get('limit') ?? 50);
      const from = Number(url.searchParams.get('cursor') ?? 0);
      const key = (p: Provider): string | number =>
        sort === 'status' ? Number(p.enabled) : String(p[sort as keyof Provider] ?? '');
      const matching = list
        .filter((p) => `${p.name} ${p.model}`.toLowerCase().includes(q))
        .sort((a, b) => {
          const [x, y] = [key(a), key(b)];
          return (x < y ? -1 : x > y ? 1 : a.name.localeCompare(b.name)) * dir;
        });
      const next = from + size;
      return HttpResponse.json({
        items: matching.slice(from, next),
        nextCursor: next < matching.length ? String(next) : null,
        total: matching.length,
      });
    }),
    http.post('/api/v1/providers', async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      calls.add.push(body);
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      if (options.refuse?.add !== undefined) return options.refuse.add.clone();
      const added = provider({
        name: String(body['name']),
        type: body['type'] as Provider['type'],
        model: String(body['model']),
        dataLocation: body['dataLocation'] as Provider['dataLocation'],
        hasCredential: typeof body['credential'] === 'string',
        ...(body['acknowledgeExternal'] === true && {
          acknowledgedBy: `user:${signedInAdmin.user.username}`,
          acknowledgedAt: '2026-11-11T10:00:00.000Z',
        }),
      });
      list = [...list, added];
      return HttpResponse.json(added, { status: 201 });
    }),
    http.patch('/api/v1/providers/:name', async ({ request, params }) => {
      const body = (await request.json()) as Record<string, unknown>;
      calls.enable.push({ name: String(params['name']), body });
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      if (options.refuse?.enable !== undefined) return options.refuse.enable.clone();
      const found = list.find((p) => p.name === params['name']);
      if (found === undefined) return error('PROVIDER_NOT_FOUND', 'No such provider', 404);
      found.enabled = body['enabled'] === true;
      return HttpResponse.json(found);
    }),
    http.delete('/api/v1/providers/:name', ({ request, params }) => {
      calls.remove.push(String(params['name']));
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      if (options.refuse?.remove !== undefined) return options.refuse.remove.clone();
      list = list.filter((p) => p.name !== params['name']);
      return HttpResponse.json({ name: String(params['name']) });
    }),
    http.post('/api/v1/providers/:name/test', ({ request, params }) => {
      calls.test.push(String(params['name']));
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      if (options.refuse?.test !== undefined) return options.refuse.test.clone();
      return HttpResponse.json(
        options.report ?? {
          ok: true,
          checks: [
            { name: 'auth', ok: true },
            { name: 'model', ok: true, detail: 'qwen2.5-coder found' },
            { name: 'json', ok: true },
          ],
          tokensPerSecond: 42,
        },
      );
    }),
    http.get('/api/v1/provider-roles', () => HttpResponse.json(roles)),
    http.put('/api/v1/provider-roles', async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      calls.roles.push(body);
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      if (options.refuse?.roles !== undefined) return options.refuse.roles.clone();
      roles = { ...roles, ...(body as Partial<Roles>) };
      return HttpResponse.json(roles);
    }),
  );
  return { calls, roles: () => roles };
}
