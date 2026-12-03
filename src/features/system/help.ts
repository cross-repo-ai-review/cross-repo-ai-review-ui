import type { Component } from './use-system';

export interface Step {
  text: string;
  /** Shown as a block to copy. */
  command?: string;
}

export interface Help {
  /** Title Case: it is the title of a dialog. */
  title: string;
  intro: string;
  steps: Step[];
  /** A screen in this app that sets the part up. */
  screen?: { to: string; label: string };
}

export const GUIDE_URL =
  'https://github.com/cross-repo-ai-review/cross-repo-ai-review/blob/main/docs/admin/running-the-hub.md';

const startWorker: Help = {
  title: 'Start the Worker',
  intro:
    'A worker is a separate process from the hub. It clones the repos, scans them, writes the reviews and checks the git host for pushes it missed. The hub only queues the work, so without a worker every scan stays queued.',
  steps: [
    {
      text: 'With Docker Compose, build and start it. The build makes sure it runs the current code, an older image does not report itself here:',
      command: 'docker compose up -d --build worker',
    },
    {
      text: 'From source, in the hub folder, with the same .env as the hub:',
      command: 'pnpm worker',
    },
    { text: 'Then choose Check again. A running worker shows up within 10 seconds.' },
    {
      text: 'Still Down? Read its log, the usual cause is that MongoDB or Redis is not running (see their rows above):',
      command: 'docker compose logs --tail 30 worker',
    },
  ],
};

const lookAtWorker: Help = {
  title: 'Look at the Worker',
  intro:
    'A worker is running but work is waiting too long or polling has stopped, so it may be busy, stuck or too slow.',
  steps: [
    {
      text: 'Read its log, for example with Docker Compose:',
      command: 'docker compose logs -f worker',
    },
    { text: 'If it is stuck, restart it:', command: 'docker compose restart worker' },
    { text: 'From source, stop `pnpm worker` with Ctrl+C and start it again.' },
    {
      text: 'More scan slots help a long queue: raise SCAN_CONCURRENCY in .env and restart the worker.',
    },
  ],
};

/**
 * What to do about a part that is not working. The hub cannot start a process itself, so this says
 * how, for the two ways it is run. Nothing here is secret. A running part has no help.
 */
export function helpFor(part: Component): Help | undefined {
  if (part.status === 'up') return undefined;
  switch (part.id) {
    case 'worker':
      return startWorker;
    case 'queue':
      return part.status === 'down' ? startWorker : lookAtWorker;
    case 'change-detection':
      if (part.status === 'off')
        return {
          title: 'Turn Polling On',
          intro:
            'Without polling, only a webhook starts a scan. A hub on your own machine cannot receive webhooks from GitHub, so nothing starts a scan by itself.',
          steps: [
            {
              text: 'Set the interval in milliseconds in the .env of the worker, for example every 5 minutes:',
              command: 'POLL_INTERVAL_MS=300000',
            },
            { text: 'Restart the worker, then choose Check again.' },
          ],
        };
      return part.status === 'down' ? startWorker : lookAtWorker;
    case 'mongodb':
      return {
        title: 'Start MongoDB',
        intro: 'The hub keeps everything in MongoDB: repos, brains, accounts and settings.',
        steps: [
          { text: 'With Docker Compose:', command: 'docker compose up -d mongo' },
          { text: 'Check that MONGODB_URI in .env points at it, then choose Check again.' },
        ],
      };
    case 'redis':
      return {
        title: 'Start Redis',
        intro:
          'Scans and reviews are queued in Redis, and workers tell the hub they are alive through it.',
        steps: [
          { text: 'With Docker Compose:', command: 'docker compose up -d redis' },
          { text: 'Check that REDIS_URL in .env points at it, then choose Check again.' },
        ],
      };
    case 'secrets-key':
      return {
        title: 'Set the Encryption Key',
        intro:
          'Passwords and keys saved in the hub are encrypted with a key that lives outside the database.',
        steps: [
          { text: 'Make a key:', command: 'pnpm secrets generate-key' },
          { text: 'Put it in .env as SECRETS_ENCRYPTION_KEY, for the hub and for the worker.' },
          { text: 'Restart both, then choose Check again.' },
        ],
      };
    case 'github-app':
      return {
        title: 'Connect GitHub',
        intro:
          'Without a GitHub App the hub reads public repos only and cannot post reviews or checks.',
        steps: [{ text: 'Enter the App ID and the private key on the GitHub screen.' }],
        screen: { to: '/settings/github', label: 'Open the GitHub screen' },
      };
    case 'email':
      return {
        title: 'Set Up Email',
        intro: 'Nobody can be added until the hub can email them a temporary password.',
        steps: [{ text: 'Enter the mail server on the Email screen and send a test email.' }],
        screen: { to: '/settings/email', label: 'Open the Email screen' },
      };
    case 'providers':
      return {
        title: 'Set Up a Provider',
        intro:
          'Reviews need a model. A provider is a model the hub may ask, and a role says which one serves what.',
        steps: [{ text: 'Add and enable a provider, then map the Reasoning role to it.' }],
        screen: { to: '/providers', label: 'Open the AI Providers screen' },
      };
    case 'settings':
      return {
        title: 'Restart to Apply Settings',
        intro:
          'Most settings apply within a few seconds. The ones listed in the row are fixed when the hub or a worker starts, so that process keeps the old value until it is restarted. Only the processes named in the row need it.',
        steps: [
          {
            text: 'With Docker Compose, restart them:',
            command: 'docker compose restart hub worker',
          },
          {
            text: 'From source, stop `pnpm dev` and `pnpm worker` with Ctrl+C and start them again.',
          },
          { text: 'Then choose Check again. The row says every setting is applied.' },
        ],
        screen: { to: '/settings/platform', label: 'Open the Platform settings' },
      };
    case 'api':
      return undefined;
  }
}
