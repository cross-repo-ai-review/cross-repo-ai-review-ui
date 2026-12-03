import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { error, meAs, signedInAdmin } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { openFromSettings } from '../../test/settings-nav';
import { renderApp } from '../../test/render-app';
import {
  fakeSystemHub,
  failing,
  healthy,
  noWorker,
  part,
  polled,
  restartNeeded,
} from '../../test/system-hub';

type User = ReturnType<typeof userEvent.setup>;

const table = async () => screen.findByRole('table', { name: 'System parts' });
const rowOf = async (name: string) => {
  const rows = within(await table())
    .getAllByRole('row')
    .slice(1);
  const found = rows.find((r) => within(r).getAllByRole('cell')[0]?.textContent === name);
  if (found === undefined) throw new Error(`No row for ${name}`);
  return within(found);
};
const pick = async (user: User, name: string, item: string) => {
  await user.click((await rowOf(name)).getByRole('button', { name: `Actions for ${name}` }));
  await user.click(screen.getByRole('menuitem', { name: item }));
};

describe('the System Status screen', () => {
  describe('who sees it', () => {
    it('is in the navigation for an admin, and opens', async () => {
      const user = userEvent.setup();
      fakeSystemHub(healthy);
      renderApp('/');
      await openFromSettings(user, 'System');
      expect(await screen.findByRole('heading', { name: 'System Status' })).toBeInTheDocument();
    });

    it.each(['viewer', 'auditor'] as const)(
      'is not offered to a %s, nor opened by address, and never asked for',
      async (role) => {
        server.use(meAs(role));
        const hub = fakeSystemHub(healthy);
        renderApp('/system');
        expect(
          await screen.findByRole('heading', { name: 'You Do Not Have Access to This Page' }),
        ).toBeInTheDocument();
        expect(
          within(screen.getByRole('navigation', { name: 'Main' })).queryByRole('link', {
            name: 'System',
          }),
        ).not.toBeInTheDocument();
        expect(hub.calls.status).toBe(0);
      },
    );
  });

  describe('when everything is running', () => {
    it('lists every part with its state in words and what is behind it', async () => {
      fakeSystemHub(healthy);
      renderApp('/system');
      expect(
        within(await table())
          .getAllByRole('columnheader')
          .map((h) => h.textContent),
      ).toEqual(['Part', 'Status', 'Details', 'Actions']);
      const rows = within(await table())
        .getAllByRole('row')
        .slice(1);
      expect(rows.map((r) => within(r).getAllByRole('cell')[0]?.textContent)).toEqual([
        'Hub API',
        'MongoDB',
        'Redis',
        'Worker',
        'Queue',
        'Change detection',
        'Encryption key',
        'GitHub App',
        'Email',
        'Providers',
        'Settings',
      ]);
      const w = await rowOf('Worker');
      expect(w.getByText('Running')).toBeInTheDocument();
      expect(w.getByText('1 worker is running')).toBeInTheDocument();
      expect(
        w.getByText('mac:101: up for 2 hours, 2 scan slots and 2 review slots'),
      ).toBeInTheDocument();
      expect((await rowOf('Hub API')).getByText('Version 0.26.0')).toBeInTheDocument();
    });

    it('says everything is running, and when it was checked', async () => {
      fakeSystemHub(healthy);
      renderApp('/system');
      const overall = await screen.findByText(/Everything the hub needs is running/);
      expect(overall.closest('[data-overall]')).toHaveAttribute('data-overall', 'ok');
      expect(overall.closest('[data-overall]')).toHaveTextContent(/Checked/);
    });

    it('offers only Check again on a part that is running, and Run poll now on the worker, queue and change detection', async () => {
      const user = userEvent.setup();
      fakeSystemHub(healthy);
      renderApp('/system');
      // A part with one action shows it as a button in the row, not a menu with one item.
      const mongo = await rowOf('MongoDB');
      expect(mongo.queryByRole('button', { name: /Actions/ })).not.toBeInTheDocument();
      expect(mongo.getByRole('button', { name: 'Check again, MongoDB' })).toBeEnabled();
      const items = async (name: string) => {
        await user.click((await rowOf(name)).getByRole('button', { name: `Actions for ${name}` }));
        const names = within(screen.getByRole('menu'))
          .getAllByRole('menuitem')
          .map((i) => i.textContent);
        await user.keyboard('{Escape}');
        return names;
      };
      expect(await items('Worker')).toEqual(['Check again', 'Run poll now']);
      expect(await items('Queue')).toEqual(['Check again', 'Run poll now']);
      expect(await items('Change detection')).toEqual(['Check again', 'Run poll now']);
    });
  });

  describe('when no worker is running', () => {
    it('shows Running in green and Down in red, with the word and the icon as well', async () => {
      fakeSystemHub(noWorker);
      renderApp('/system');
      expect((await rowOf('Worker')).getByText('Down').closest('[data-status]')).toHaveClass(
        'text-danger',
      );
      expect((await rowOf('MongoDB')).getByText('Running').closest('[data-status]')).toHaveClass(
        'text-success',
      );
    });

    it('shows the worker, the queue and polling as down, says what happens, and says the system is down', async () => {
      fakeSystemHub(noWorker);
      renderApp('/system');
      const w = await rowOf('Worker');
      expect(w.getByText('Down')).toBeInTheDocument();
      expect(w.getByText('No worker is running')).toBeInTheDocument();
      expect(
        w.getByText('Scans and reviews stay queued until a worker starts.'),
      ).toBeInTheDocument();
      expect(
        (await rowOf('Queue')).getByText('4 jobs are waiting and no worker is running'),
      ).toBeInTheDocument();
      expect(
        (await rowOf('Change detection')).getByText('Not polling, no worker is running'),
      ).toBeInTheDocument();
      const overall = screen.getByText(/Something the hub needs is down/);
      expect(overall.closest('[data-overall]')).toHaveAttribute('data-overall', 'down');
    });

    it('says a part waiting for a restart needs a restart, not that it is late or slow', async () => {
      fakeSystemHub(restartNeeded);
      renderApp('/system');
      const row = await rowOf('Settings');
      expect(row.getByText('Restart needed')).toBeInTheDocument();
      expect(row.queryByText('Late or slow')).not.toBeInTheDocument();
      expect(row.getByText('A restart is needed to apply 2 settings')).toBeInTheDocument();
      expect(
        row.getByText(
          'Worker mac:101 runs with Request Limit Window 60000, the settings say 30000.',
        ),
      ).toBeInTheDocument();
      expect(
        row.getByText(
          'The hub runs with Allowed Git Hosts github.com, the settings say git.example.com, github.com.',
        ),
      ).toBeInTheDocument();
    });

    it('says every setting is applied when nothing waits', async () => {
      fakeSystemHub(healthy);
      renderApp('/system');
      const row = await rowOf('Settings');
      expect(row.getByText('Running')).toBeInTheDocument();
      expect(row.getByText('Every setting is applied')).toBeInTheDocument();
    });

    it('opens the steps to apply them: restart the processes named, then check again, and a link to the settings', async () => {
      const user = userEvent.setup();
      fakeSystemHub(restartNeeded);
      renderApp('/system');
      await pick(user, 'Settings', 'How to fix it');
      const dialog = within(screen.getByRole('dialog', { name: 'Restart to Apply Settings' }));
      expect(dialog.getByText(/Most settings apply within a few seconds/)).toBeInTheDocument();
      expect(dialog.getByText('docker compose restart hub worker')).toBeInTheDocument();
      expect(dialog.getByText(/stop `pnpm dev` and `pnpm worker`/)).toBeInTheDocument();
      expect(dialog.getByRole('link', { name: 'Open the Platform settings' })).toHaveAttribute(
        'href',
        '/settings/platform',
      );
      await user.click(dialog.getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('opens the steps to start it, as commands to copy, with a Close button at the bottom right', async () => {
      const user = userEvent.setup();
      fakeSystemHub(noWorker);
      renderApp('/system');
      await pick(user, 'Worker', 'How to fix it');
      const dialog = within(screen.getByRole('dialog', { name: 'Start the Worker' }));
      expect(
        dialog.getByText(/the hub only queues the work|The hub only queues the work/),
      ).toBeInTheDocument();
      expect(dialog.getByText('docker compose up -d --build worker')).toBeInTheDocument();
      expect(dialog.getByText('pnpm worker')).toBeInTheDocument();
      expect(dialog.getByText('docker compose up -d --build worker')).toHaveClass('select-all');
      expect(dialog.getByText(/A running worker shows up within 10 seconds/)).toBeInTheDocument();
      expect(dialog.getByRole('link', { name: 'the admin guide' })).toHaveAttribute(
        'href',
        expect.stringContaining('running-the-hub.md'),
      );
      const footer = dialog.getByRole('button', { name: 'Close' }).parentElement as HTMLElement;
      expect(footer).toHaveClass('sticky', 'bottom-0', 'justify-end');
      await user.click(dialog.getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('gives the same steps from the queue row, and from the polling row', async () => {
      const user = userEvent.setup();
      fakeSystemHub(noWorker);
      renderApp('/system');
      await pick(user, 'Queue', 'How to fix it');
      expect(screen.getByRole('dialog', { name: 'Start the Worker' })).toBeInTheDocument();
      await user.keyboard('{Escape}');
      await pick(user, 'Change detection', 'How to fix it');
      expect(screen.getByRole('dialog', { name: 'Start the Worker' })).toBeInTheDocument();
    });

    it('sees the worker come up on the next check, without a reload', async () => {
      const user = userEvent.setup();
      const hub = fakeSystemHub(noWorker);
      renderApp('/system');
      await rowOf('Worker');
      hub.set(healthy);
      await user.click(screen.getByRole('button', { name: 'Check again' }));
      await waitFor(async () => {
        expect((await rowOf('Worker')).getByText('Running')).toBeInTheDocument();
      });
      expect(screen.getByText(/Everything the hub needs is running/)).toBeInTheDocument();
      expect(hub.calls.status).toBeGreaterThanOrEqual(2);
    });
  });

  describe('other states', () => {
    it('says a late queue may be stuck, with other steps', async () => {
      const user = userEvent.setup();
      fakeSystemHub({
        ...healthy,
        overall: 'degraded',
        components: healthy.components.map((c) =>
          c.id === 'queue'
            ? part({
                id: 'queue',
                name: 'Queue',
                status: 'degraded',
                summary: '3 jobs are waiting, the oldest for 11 minutes',
              })
            : c,
        ),
      });
      renderApp('/system');
      expect((await rowOf('Queue')).getByText('Late or slow')).toBeInTheDocument();
      expect(
        screen.getByText(/Something is late or cannot be read/).closest('[data-overall]'),
      ).toHaveAttribute('data-overall', 'degraded');
      await pick(user, 'Queue', 'How to fix it');
      expect(screen.getByRole('dialog', { name: 'Look at the Worker' })).toBeInTheDocument();
      expect(screen.getByText('docker compose logs -f worker')).toBeInTheDocument();
    });

    it('says polling is off, which is not a failure, and how to turn it on', async () => {
      const user = userEvent.setup();
      fakeSystemHub({
        ...healthy,
        components: healthy.components.map((c) =>
          c.id === 'change-detection'
            ? part({
                id: 'change-detection',
                name: 'Change detection',
                status: 'off',
                summary: 'Polling is switched off',
              })
            : c,
        ),
      });
      renderApp('/system');
      expect((await rowOf('Change detection')).getByText('Off')).toBeInTheDocument();
      expect(screen.getByText(/Everything the hub needs is running/)).toBeInTheDocument();
      await pick(user, 'Change detection', 'How to fix it');
      expect(screen.getByRole('dialog', { name: 'Turn Polling On' })).toBeInTheDocument();
      expect(screen.getByText('POLL_INTERVAL_MS=300000')).toBeInTheDocument();
    });

    it.each([
      ['mongodb', 'MongoDB', 'Start MongoDB', 'docker compose up -d mongo'],
      ['redis', 'Redis', 'Start Redis', 'docker compose up -d redis'],
    ] as const)('says how to start %s', async (id, name, title, command) => {
      const user = userEvent.setup();
      fakeSystemHub({
        ...healthy,
        overall: 'down',
        components: healthy.components.map((c) =>
          c.id === id ? part({ id, name, status: 'down', summary: 'Does not answer' }) : c,
        ),
      });
      renderApp('/system');
      await pick(user, name, 'How to fix it');
      expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument();
      expect(screen.getByText(command)).toBeInTheDocument();
    });

    it.each([
      ['secrets-key', 'Encryption key', 'Set the Encryption Key', null],
      ['github-app', 'GitHub App', 'Connect GitHub', '/settings/github'],
      ['email', 'Email', 'Set Up Email', '/settings/email'],
      ['providers', 'Providers', 'Set Up a Provider', '/providers'],
    ] as const)(
      'points to where %s is set up, and does not call the system down',
      async (id, name, title, link) => {
        const user = userEvent.setup();
        fakeSystemHub({
          ...healthy,
          components: healthy.components.map((c) =>
            c.id === id
              ? part({ id, name, status: 'not-configured', summary: 'Nothing is saved yet' })
              : c,
          ),
        });
        renderApp('/system');
        expect((await rowOf(name)).getByText('Not set up')).toBeInTheDocument();
        expect(screen.getByText(/Everything the hub needs is running/)).toBeInTheDocument();
        await pick(user, name, 'How to fix it');
        const dialog = within(screen.getByRole('dialog', { name: title }));
        if (link === null)
          expect(dialog.getByText('pnpm secrets generate-key')).toBeInTheDocument();
        else expect(dialog.getByRole('link', { name: /Open the/ })).toHaveAttribute('href', link);
      },
    );

    it('says so when the status cannot be read, and tries again', async () => {
      const user = userEvent.setup();
      failing();
      renderApp('/system');
      expect(
        await screen.findByRole('heading', { name: 'Could Not Check the System' }),
      ).toBeInTheDocument();
      expect(screen.getByText('Database is down')).toBeInTheDocument();
      fakeSystemHub(healthy);
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await table()).toBeInTheDocument();
    });
  });

  describe('waiting for the hub', () => {
    /** A status answer that is held back until the test lets it go. */
    const held = () => {
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      server.use(
        http.get('/api/v1/system/status', async () => {
          await gate;
          return HttpResponse.json(healthy);
        }),
      );
      return release;
    };

    it('disables Try again and shows a loader until the hub answers', async () => {
      const user = userEvent.setup();
      failing();
      renderApp('/system');
      await screen.findByRole('heading', { name: 'Could Not Check the System' });
      const release = held();
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      const retry = await screen.findByRole('button', { name: 'Try again' });
      await waitFor(() => {
        expect(retry).toBeDisabled();
      });
      expect(retry.querySelector('[data-testid="spinner"]')).not.toBeNull();
      release();
      expect(await table()).toBeInTheDocument();
    });

    it('disables Check again and shows a loader while the status is being read', async () => {
      const user = userEvent.setup();
      fakeSystemHub(healthy);
      renderApp('/system');
      await table();
      const release = held();
      await user.click(screen.getByRole('button', { name: 'Check again' }));
      const button = await screen.findByRole('button', { name: 'Checking…' });
      expect(button).toBeDisabled();
      expect(button.querySelector('[data-testid="spinner"]')).not.toBeNull();
      release();
      expect(await screen.findByRole('button', { name: 'Check again' })).toBeEnabled();
    });
  });

  describe('checking again', () => {
    it('reads the status again from the button and the row menu', async () => {
      const user = userEvent.setup();
      const hub = fakeSystemHub(healthy);
      renderApp('/system');
      await table();
      const before = hub.calls.status;
      await user.click(screen.getByRole('button', { name: 'Check again' }));
      await waitFor(() => {
        expect(hub.calls.status).toBe(before + 1);
      });
      await user.click(
        (await rowOf('MongoDB')).getByRole('button', { name: 'Check again, MongoDB' }),
      );
      await waitFor(() => {
        expect(hub.calls.status).toBe(before + 2);
      });
    });

    it('reads it again by itself every 15 seconds', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const hub = fakeSystemHub(healthy);
        renderApp('/system');
        await table();
        const before = hub.calls.status;
        await vi.advanceTimersByTimeAsync(15_500);
        await waitFor(() => {
          expect(hub.calls.status).toBeGreaterThan(before);
        });
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('running the poll', () => {
    it('runs it from the row menu, with the CSRF token, and says what it found', async () => {
      const user = userEvent.setup();
      const hub = fakeSystemHub(noWorker);
      renderApp('/system');
      await pick(user, 'Queue', 'Run poll now');
      expect(
        await screen.findByText('Poll finished, checked 4 repos, queued 2 scans.'),
      ).toBeInTheDocument();
      expect(hub.calls.poll).toHaveLength(1);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
    });

    it('reads the status again after, because the queue changed', async () => {
      const user = userEvent.setup();
      const hub = fakeSystemHub(noWorker);
      renderApp('/system');
      await table();
      const before = hub.calls.status;
      await pick(user, 'Queue', 'Run poll now');
      await screen.findByText(/Poll finished/);
      await waitFor(() => {
        expect(hub.calls.status).toBeGreaterThan(before);
      });
    });

    it('says which repos could not be checked, as a failure', async () => {
      const user = userEvent.setup();
      fakeSystemHub(healthy, {
        report: { ...polled, failed: [{ repoId: 'old', code: 'GITHUB_API_UNAVAILABLE' }] },
      });
      renderApp('/system');
      await pick(user, 'Change detection', 'Run poll now');
      const toast = await screen.findByRole('alert');
      expect(toast).toHaveTextContent('1 could not be checked: old (GITHUB_API_UNAVAILABLE)');
    });

    it("shows the hub's reason when it refuses, for example while a poll is running", async () => {
      const user = userEvent.setup();
      fakeSystemHub(healthy, {
        poll: () =>
          error(
            'POLL_RUNNING',
            'A poll started from here is still running, wait for it to finish',
            409,
          ),
      });
      renderApp('/system');
      await pick(user, 'Worker', 'Run poll now');
      expect(await screen.findByRole('alert')).toHaveTextContent('still running');
    });
  });
});
