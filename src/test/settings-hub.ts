import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import { error } from '../mocks/handlers';
import { server } from '../mocks/server';

export type PlatformSettings = components['schemas']['PlatformSettings'];
export type Setting = PlatformSettings['groups'][number]['settings'][number];

export const setting = (over: Partial<Setting> & { key: string }): Setting => ({
  label: 'A Setting',
  description: 'What it does.',
  kind: 'integer',
  default: 2,
  value: 2,
  source: 'default',
  applies: 'restart',
  ...over,
});

export const scanConcurrency = setting({
  key: 'scan.concurrency',
  label: 'Scans at Once per Worker',
  description: 'How many scans one worker process runs at the same time.',
  min: 1,
  max: 32,
  applies: 'live',
});
export const scanTimeout = setting({
  key: 'scan.jobTimeoutMs',
  label: 'Longest Scan',
  description: 'The longest a single scan may run.',
  unit: 'milliseconds',
  min: 1_000,
  default: 600_000,
  value: 600_000,
  applies: 'live',
});
export const reviewConcurrency = setting({
  key: 'review.concurrency',
  label: 'Reviews at Once per Worker',
  description: 'How many reviews one worker runs at once.',
  min: 1,
  max: 32,
  value: 5,
  source: 'deployment',
  applies: 'live',
});
export const pollInterval = setting({
  key: 'sync.pollIntervalMs',
  label: 'Check Branches Every',
  description: 'How often tracked branches are compared with the brain.',
  unit: 'milliseconds',
  min: 60_000,
  default: 300_000,
  value: 300_000,
  applies: 'live',
});
export const cron = setting({
  key: 'sync.reconcileCron',
  label: 'Nightly Check Schedule',
  description: 'When the nightly reconciliation runs.',
  kind: 'schedule',
  default: '0 3 * * *',
  value: '0 3 * * *',
  applies: 'live',
});
export const hosts = setting({
  key: 'git.allowedHosts',
  label: 'Allowed Git Hosts',
  description: 'Where repos may be cloned from.',
  kind: 'list',
  default: ['github.com'],
  value: ['github.com'],
  applies: 'restart',
});
export const apiUrl = setting({
  key: 'github.apiUrl',
  label: 'GitHub API Address',
  description: "GitHub's API.",
  kind: 'url',
  default: 'https://api.github.com',
  value: 'https://api.github.com',
  applies: 'restart',
});

export const gateMode = setting({
  key: 'gate.mode',
  label: 'Gate Mode',
  description: 'Advisory or blocking.',
  kind: 'choice',
  options: ['advisory', 'blocking'],
  default: 'advisory',
  value: 'advisory',
  applies: 'live',
});
export const failOn = setting({
  key: 'gate.failOn',
  label: 'Fail the Check On',
  description: 'The verdicts that fail the check.',
  kind: 'list',
  default: ['breaks_now', 'inrepo_high'],
  value: ['breaks_now', 'inrepo_high'],
  applies: 'live',
});
export const overrideLabel = setting({
  key: 'gate.overrideLabel',
  label: 'Override Label',
  description: 'The label that lets a change through.',
  kind: 'text',
  default: 'cross-repo-ack',
  value: 'cross-repo-ack',
  applies: 'live',
});
export const platform = (over: Partial<PlatformSettings> = {}): PlatformSettings => ({
  groups: [
    {
      id: 'scanning',
      label: 'Scanning',
      description: 'How the workers clone and read repos.',
      settings: [scanConcurrency, scanTimeout],
    },
    {
      id: 'reviews',
      label: 'Reviews',
      description: 'How many reviews run at once.',
      settings: [reviewConcurrency],
    },
    {
      id: 'change-detection',
      label: 'Change Detection',
      description: 'How the hub notices pushes.',
      settings: [pollInterval, cron],
    },
    {
      id: 'merge-gate',
      label: 'Merge Gate',
      description: 'What a review does to a pull request by default.',
      settings: [gateMode, failOn, overrideLabel],
    },
    {
      id: 'git',
      label: 'Git Hosts',
      description: 'Where repos may be cloned from.',
      settings: [hosts, apiUrl],
    },
  ] as PlatformSettings['groups'],
  deployment: [
    {
      env: 'PORT',
      label: 'Port',
      description: 'The port the hub listens on.',
      value: '3000',
      set: false,
    },
    {
      env: 'PUBLIC_URL',
      label: 'Public Address',
      description: 'Where browsers reach the hub.',
      value: 'https://hub.example.com',
      set: true,
    },
    {
      env: 'MONGODB_URI',
      label: 'MongoDB Address',
      description: 'Where the hub keeps everything.',
      value: 'mongodb://db.internal:27017/crr',
      set: true,
    },
    {
      env: 'ADMIN_TOKEN',
      label: 'Admin Token',
      description: 'A token for scripts.',
      value: null,
      set: true,
    },
    {
      env: 'SECRETS_ENCRYPTION_KEY',
      label: 'Encryption Key',
      description: 'Encrypts the secrets.',
      value: null,
      set: false,
    },
  ],
  updatedAt: null,
  updatedBy: null,
  ...over,
});

/**
 * A hub that keeps the settings in memory and changes them the way the real one does: a value
 * makes a setting custom (remembering a deployment value it hides), `null` puts it back to the
 * deployment value or the default, an unknown key is refused. `calls` records what the screen sent.
 */
export function fakeSettingsHub(
  initial: PlatformSettings = platform(),
  options: { refuse?: (changes: Record<string, unknown>) => Response | undefined } = {},
) {
  let current = structuredClone(initial);
  const calls = {
    get: 0,
    changes: [] as Record<string, unknown>[],
    csrf: [] as (string | null)[],
  };
  server.use(
    http.get('/api/v1/settings/platform', () => {
      calls.get += 1;
      return HttpResponse.json(current);
    }),
    http.patch('/api/v1/settings/platform', async ({ request }) => {
      const body = (await request.json()) as { changes: Record<string, unknown> };
      calls.changes.push(body.changes);
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      const refused = options.refuse?.(body.changes);
      if (refused !== undefined) return refused;
      const all = current.groups.flatMap((g) => g.settings);
      for (const key of Object.keys(body.changes))
        if (!all.some((s) => s.key === key))
          return error('VALIDATION_FAILED', `Invalid request: ${key}: not a setting`, 400);
      const next = structuredClone(current);
      for (const s of next.groups.flatMap((g) => g.settings)) {
        if (!(s.key in body.changes)) continue;
        const value = body.changes[s.key];
        if (value === null) {
          const back = s.deploymentValue ?? s.default;
          s.value = back as Setting['value'];
          s.source = s.deploymentValue === undefined ? 'default' : 'deployment';
          delete s.deploymentValue;
        } else {
          if (s.source === 'deployment') s.deploymentValue = s.value;
          s.value = value as Setting['value'];
          s.source = 'custom';
        }
      }
      next.updatedAt = '2026-11-12T10:00:00.000Z';
      next.updatedBy = 'user:ada@example.com';
      current = next;
      return HttpResponse.json(current);
    }),
  );
  return { calls, now: () => current };
}
