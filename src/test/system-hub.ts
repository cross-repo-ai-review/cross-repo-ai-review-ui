import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import { error } from '../mocks/handlers';
import { server } from '../mocks/server';

export type SystemStatus = components['schemas']['SystemStatus'];
export type Component = SystemStatus['components'][number];
export type PollReport = components['schemas']['PollReport'];

export const part = (over: Partial<Component> & Pick<Component, 'id' | 'name'>): Component => ({
  status: 'up',
  summary: 'Answering',
  details: [],
  ...over,
});

/** Every part running, one worker, everything set up. */
export const healthy: SystemStatus = {
  checkedAt: '2026-11-11T12:00:00.000Z',
  overall: 'ok',
  components: [
    part({
      id: 'api',
      name: 'Hub API',
      summary: 'Answering requests',
      details: ['Version 0.26.0', 'Up for 3 hours'],
    }),
    part({ id: 'mongodb', name: 'MongoDB' }),
    part({ id: 'redis', name: 'Redis' }),
    part({
      id: 'worker',
      name: 'Worker',
      summary: '1 worker is running',
      details: ['mac:101: up for 2 hours, 2 scan slots and 2 review slots'],
    }),
    part({
      id: 'queue',
      name: 'Queue',
      summary: 'Nothing is waiting',
      details: ['Scans: 0 waiting, 0 running, 0 waiting to retry, 0 failed'],
    }),
    part({
      id: 'change-detection',
      name: 'Change detection',
      summary: 'Polls every 5 minutes, the last one finished 2 minutes ago',
    }),
    part({ id: 'secrets-key', name: 'Encryption key', summary: 'Set' }),
    part({ id: 'github-app', name: 'GitHub App', summary: 'App 4242 is saved' }),
    part({ id: 'email', name: 'Email', summary: 'Sends through smtp.example.com' }),
    part({
      id: 'providers',
      name: 'Providers',
      summary: '1 provider is enabled, Reasoning is served by local-ollama',
    }),
    part({ id: 'settings', name: 'Settings', summary: 'Every setting is applied' }),
  ],
};

/** The case this screen exists for: the hub is up and no worker is, so scans wait for ever. */
/** Everything runs, but the hub and a worker still run an old value of settings that wait for a restart. */
export const restartNeeded: SystemStatus = {
  ...healthy,
  overall: 'degraded',
  components: healthy.components.map((c) =>
    c.id === 'settings'
      ? part({
          id: 'settings',
          name: 'Settings',
          status: 'degraded',
          summary: 'A restart is needed to apply 2 settings',
          details: [
            'The hub runs with Allowed Git Hosts github.com, the settings say git.example.com, github.com.',
            'Worker mac:101 runs with Request Limit Window 60000, the settings say 30000.',
            'Restart what is listed to apply them. The rest of the settings already apply at once.',
          ],
        })
      : c,
  ),
};

export const noWorker: SystemStatus = {
  ...healthy,
  overall: 'down',
  components: healthy.components.map((c) => {
    if (c.id === 'worker')
      return part({
        id: 'worker',
        name: 'Worker',
        status: 'down',
        summary: 'No worker is running',
        details: ['Scans and reviews stay queued until a worker starts.'],
      });
    if (c.id === 'queue')
      return part({
        id: 'queue',
        name: 'Queue',
        status: 'down',
        summary: '4 jobs are waiting and no worker is running',
        details: ['The oldest has waited 2 hours.'],
      });
    if (c.id === 'change-detection')
      return part({
        id: 'change-detection',
        name: 'Change detection',
        status: 'down',
        summary: 'Not polling, no worker is running',
      });
    return c;
  }),
};

export const polled: PollReport = {
  checked: 4,
  upToDate: 2,
  queued: 2,
  inFlight: 0,
  dead: 0,
  corrected: 0,
  failed: [],
};

/** A hub that answers the status from `current()` (change it between reads), and a poll. */
export function fakeSystemHub(
  initial: SystemStatus,
  options: { poll?: () => Response | undefined; report?: PollReport } = {},
) {
  let current = initial;
  const calls = { status: 0, poll: [] as Record<string, unknown>[], csrf: [] as (string | null)[] };
  server.use(
    http.get('/api/v1/system/status', () => {
      calls.status += 1;
      return HttpResponse.json(current);
    }),
    http.post('/api/v1/system/poll', async ({ request }) => {
      calls.poll.push((await request.json().catch(() => ({}))) as Record<string, unknown>);
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      return options.poll?.() ?? HttpResponse.json(options.report ?? polled);
    }),
  );
  return {
    calls,
    set: (next: SystemStatus) => {
      current = next;
    },
  };
}

export const failing = () =>
  server.use(http.get('/api/v1/system/status', () => error('INTERNAL', 'Database is down', 500)));
