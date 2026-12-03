import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import { error } from '../mocks/handlers';
import { server } from '../mocks/server';
import { noChannel } from './notice-hub';

export type RepoConfig = components['schemas']['RepoConfig'];
export type RepoSetting = RepoConfig['settings'][number];

export const gateMode: RepoSetting = {
  key: 'gate.mode',
  label: 'Gate Mode',
  description: 'Advisory or blocking.',
  kind: 'choice',
  options: ['advisory', 'blocking'],
  default: 'advisory',
  value: 'advisory',
  source: 'default',
  platformValue: 'advisory',
  platformSource: 'default',
};
export const failOn: RepoSetting = {
  key: 'gate.failOn',
  label: 'Fail the Check On',
  description: 'The verdicts that fail the check.',
  kind: 'list',
  default: ['breaks_now', 'inrepo_high'],
  value: ['breaks_now', 'inrepo_high'],
  source: 'default',
  platformValue: ['breaks_now', 'inrepo_high'],
  platformSource: 'default',
};
export const overrideLabel: RepoSetting = {
  key: 'gate.overrideLabel',
  label: 'Override Label',
  description: 'The label that lets a change through.',
  kind: 'text',
  default: 'cross-repo-ack',
  value: 'cross-repo-ack',
  source: 'default',
  platformValue: 'cross-repo-ack',
  platformSource: 'default',
};

export const timeoutMinutes: RepoSetting = {
  key: 'gate.timeoutMinutes',
  label: 'Wait for a Verdict',
  description: 'How long a blocking review may wait, in minutes.',
  kind: 'integer',
  default: 15,
  value: 15,
  source: 'default',
  platformValue: 15,
  platformSource: 'default',
};
export const onTimeout: RepoSetting = {
  key: 'gate.onTimeout',
  label: 'When No Verdict Arrives',
  description: 'Open ends the check neutral, closed ends it failure.',
  kind: 'choice',
  options: ['open', 'closed'],
  default: 'open',
  value: 'open',
  source: 'default',
  platformValue: 'open',
  platformSource: 'default',
};

const hardLimit = (over: Partial<RepoSetting> & { key: string }): RepoSetting => ({
  label: 'A Limit',
  description: 'What it limits.',
  kind: 'integer',
  default: 0,
  value: 0,
  source: 'hard-limit',
  platformValue: 0,
  platformSource: 'default',
  ...over,
});
export const tokenBudget = hardLimit({
  key: 'limits.maxTokensPerRun',
  label: 'Token Budget per Run',
  description: 'The most tokens one review may spend.',
  default: 1_000_000,
  value: 250_000,
  platformValue: 250_000,
  platformSource: 'custom',
});
export const allowedModels = hardLimit({
  key: 'limits.allowedModels',
  label: 'Allowed Models',
  description: 'The models a provider may use.',
  kind: 'list',
  default: [],
  value: [],
  platformValue: [],
});
export const blockedPaths = hardLimit({
  key: 'limits.blockedPaths',
  label: 'Blocked Paths',
  description: 'Files never sent to a model.',
  kind: 'list',
  default: ['**/.env'],
  value: ['**/.env', '**/*.pem'],
  platformValue: ['**/.env', '**/*.pem'],
  platformSource: 'deployment',
});

export const repoConfig = (over: Partial<RepoConfig> = {}): RepoConfig => ({
  repoId: 'host',
  file: null,
  override: null,
  settings: [
    gateMode,
    failOn,
    timeoutMinutes,
    onTimeout,
    overrideLabel,
    allowedModels,
    blockedPaths,
    tokenBudget,
  ],
  ...over,
});

/** The hub's repo config answers, applying a change the way the hub does: a value sets an override, `null` removes it. */
export function fakeRepoConfigHub(
  initial: RepoConfig = repoConfig(),
  options: { refuse?: Response } = {},
) {
  let current = structuredClone(initial);
  const calls = { changes: [] as Record<string, unknown>[], csrf: [] as (string | null)[] };
  server.use(
    // The page also asks for the repo's notice channel; the tests of other things have none.
    noChannel,
    http.get('/api/v1/repos/:repoId/config', ({ params }) =>
      params.repoId === current.repoId
        ? HttpResponse.json(current)
        : error('REPO_NOT_FOUND', `No repo ${String(params.repoId)} is registered`, 404),
    ),
    http.patch('/api/v1/repos/:repoId/config', async ({ request }) => {
      const body = (await request.json()) as { changes: Record<string, unknown> };
      calls.changes.push(body.changes);
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      if (options.refuse !== undefined) return options.refuse;
      const next = structuredClone(current);
      for (const s of next.settings) {
        if (!(s.key in body.changes)) continue;
        const value = body.changes[s.key];
        if (value === null) {
          s.value = s.platformValue;
          s.source = s.platformSource;
        } else {
          s.value = value as RepoSetting['value'];
          s.source = 'repo-override';
        }
      }
      next.override = { updatedAt: '2026-11-12T12:00:00.000Z', updatedBy: 'user:ada@example.com' };
      current = next;
      return HttpResponse.json(current);
    }),
  );
  return { calls, now: () => current };
}
