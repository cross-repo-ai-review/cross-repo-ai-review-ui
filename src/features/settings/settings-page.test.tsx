import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { error, meAs, signedInAdmin } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { openFromSettings } from '../../test/settings-nav';
import { renderApp } from '../../test/render-app';
import {
  fakeSettingsHub,
  hosts,
  platform,
  scanConcurrency,
  setting,
} from '../../test/settings-hub';

type User = ReturnType<typeof userEvent.setup>;

const table = async (name: string) => screen.findByRole('table', { name });
const rowOf = async (group: string, label: string) => {
  const rows = within(await table(group))
    .getAllByRole('row')
    .slice(1);
  const found = rows.find((r) => within(r).getAllByRole('cell')[0]?.textContent?.startsWith(label));
  if (found === undefined) throw new Error(`No row ${label} in ${group}`);
  return within(found);
};
const type = async (user: User, label: string, text: string) => {
  const input = await screen.findByRole('textbox', { name: label });
  await user.clear(input);
  if (text !== '') await user.type(input, text);
  return input;
};
const save = async (user: User, group: string) => {
  const form = (await table(group)).closest('form') as HTMLElement;
  await user.click(within(form).getByRole('button', { name: 'Save Changes' }));
};

describe('the Settings screen', () => {
  describe('who sees it', () => {
    it.each(['viewer', 'auditor', 'admin'] as const)(
      'is in the navigation for a %s, and opens',
      async (role) => {
        const user = userEvent.setup();
        server.use(meAs(role));
        fakeSettingsHub();
        renderApp('/');
        await openFromSettings(user, 'Platform');
        expect(
          await screen.findByRole('heading', { name: 'Platform Settings' }),
        ).toBeInTheDocument();
        expect(await table('Scanning')).toBeInTheDocument();
      },
    );

    it.each(['viewer', 'auditor'] as const)(
      'is read-only for a %s: the values as text, no inputs, no Save, no Reset',
      async (role) => {
        server.use(meAs(role));
        fakeSettingsHub(
          platform({
            groups: [
              {
                id: 'scanning',
                label: 'Scanning',
                description: 'x',
                settings: [{ ...scanConcurrency, value: 6, source: 'custom' }],
              },
            ],
          }),
        );
        renderApp('/settings/platform');
        const row = await rowOf('Scanning', 'Scans at Once per Worker');
        expect(row.getAllByText('6').length).toBeGreaterThan(0);
        expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Save Changes' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Reset to Default/ })).not.toBeInTheDocument();
        expect(screen.getByText(/Only an admin can change settings/)).toBeInTheDocument();
        expect(
          within(await table('Scanning'))
            .getAllByRole('columnheader')
            .map((h) => h.textContent),
        ).toEqual(['Setting', 'Value', 'Default', 'Source']);
      },
    );
  });

  describe('what each setting shows', () => {
    it('shows its name and what it does, its value in an input, its default and where the value comes from', async () => {
      fakeSettingsHub();
      renderApp('/settings/platform');
      expect(
        within(await table('Scanning'))
          .getAllByRole('columnheader')
          .map((h) => h.textContent),
      ).toEqual(['Setting', 'Value', 'Default', 'Source', 'Actions']);
      const row = await rowOf('Scanning', 'Scans at Once per Worker');
      expect(
        row.getByText('How many scans one worker process runs at the same time.'),
      ).toBeInTheDocument();
      expect(row.getByRole('textbox', { name: 'Scans at Once per Worker' })).toHaveValue('2');
      expect(row.getByText('Default', { selector: '[data-source]' })).toBeInTheDocument();
      expect(row.getByText('1 to 32. Applies at once.')).toBeInTheDocument();
    });

    it('says a value comes from the deployment, and that a custom one overrides it', async () => {
      fakeSettingsHub();
      renderApp('/settings/platform');
      const row = await rowOf('Reviews', 'Reviews at Once per Worker');
      expect(row.getByText('Deployment, from the environment')).toBeInTheDocument();
      expect(row.getByRole('textbox', { name: 'Reviews at Once per Worker' })).toHaveValue('5');
      expect(row.getByText('Not customized')).toBeInTheDocument();
    });

    it('writes a number of milliseconds as the time it is, in the default and as typed', async () => {
      const user = userEvent.setup();
      fakeSettingsHub();
      renderApp('/settings/platform');
      const row = await rowOf('Scanning', 'Longest Scan');
      expect(row.getByText('600,000 ms (10 minutes)')).toBeInTheDocument();
      expect(row.getByText(/= 10 minutes/)).toBeInTheDocument();
      await type(user, 'Longest Scan', '90000');
      expect(
        (await rowOf('Scanning', 'Longest Scan')).getByText(/= 90 seconds/),
      ).toBeInTheDocument();
    });

    it('shows a list as hosts separated by commas, a schedule as typed, and says when a schedule is empty', async () => {
      fakeSettingsHub();
      renderApp('/settings/platform');
      expect(await screen.findByRole('textbox', { name: 'Allowed Git Hosts' })).toHaveValue(
        'github.com',
      );
      expect(screen.getByRole('textbox', { name: 'Nightly Check Schedule' })).toHaveValue(
        '0 3 * * *',
      );
      expect(
        screen.getByText('Separate hosts with commas. Applies after a restart.'),
      ).toBeInTheDocument();
    });

    it('says in the intro that most changes apply within seconds, and on each row whether it does', async () => {
      fakeSettingsHub();
      renderApp('/settings/platform');
      expect(
        await screen.findByText(/Most changes apply within a few seconds/),
      ).toBeInTheDocument();
      expect(
        (await rowOf('Scanning', 'Scans at Once per Worker')).getByText(/Applies at once\./),
      ).toBeInTheDocument();
      expect(
        (await rowOf('Git Hosts', 'GitHub API Address')).getByText(/Applies after a restart\./),
      ).toBeInTheDocument();
    });
  });

  describe('saving', () => {
    it('puts Save Changes at the right, under the table', async () => {
      fakeSettingsHub();
      renderApp('/settings/platform');
      const form = (await table('Scanning')).closest('form') as HTMLElement;
      expect(within(form).getByRole('button', { name: 'Save Changes' })).toHaveClass('self-end');
    });

    it('keeps Save Changes off until something changes', async () => {
      const user = userEvent.setup();
      fakeSettingsHub();
      renderApp('/settings/platform');
      const form = (await table('Scanning')).closest('form') as HTMLElement;
      const button = within(form).getByRole('button', { name: 'Save Changes' });
      expect(button).toBeDisabled();
      await type(user, 'Scans at Once per Worker', '4');
      expect(button).toBeEnabled();
      await type(user, 'Scans at Once per Worker', '2');
      expect(button).toBeDisabled();
    });

    it('sends only what changed, with the CSRF token, and shows it as custom after', async () => {
      const user = userEvent.setup();
      const hub = fakeSettingsHub();
      renderApp('/settings/platform');
      await type(user, 'Scans at Once per Worker', '6');
      await save(user, 'Scanning');
      expect(
        await screen.findByText('Saved 1 setting in Scanning. It applies at once.'),
      ).toBeInTheDocument();
      expect(hub.calls.changes).toEqual([{ 'scan.concurrency': 6 }]);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
      const row = await rowOf('Scanning', 'Scans at Once per Worker');
      expect(row.getByRole('textbox', { name: 'Scans at Once per Worker' })).toHaveValue('6');
      expect(row.getByText('Custom', { selector: '[data-source]' })).toBeInTheDocument();
    });

    it('saves several settings of a group in one call, and says how many', async () => {
      const user = userEvent.setup();
      const hub = fakeSettingsHub();
      renderApp('/settings/platform');
      await type(user, 'Scans at Once per Worker', '3');
      await type(user, 'Longest Scan', '120000');
      await save(user, 'Scanning');
      expect(await screen.findByText(/Saved 2 settings in Scanning/)).toBeInTheDocument();
      expect(hub.calls.changes).toEqual([{ 'scan.concurrency': 3, 'scan.jobTimeoutMs': 120_000 }]);
    });

    it('says several settings apply at once, and that one that waits for a restart does', async () => {
      const user = userEvent.setup();
      fakeSettingsHub();
      renderApp('/settings/platform');
      await type(user, 'Scans at Once per Worker', '3');
      await type(user, 'Longest Scan', '120000');
      await save(user, 'Scanning');
      expect(
        await screen.findByText('Saved 2 settings in Scanning. They apply at once.'),
      ).toBeInTheDocument();
      await type(user, 'Allowed Git Hosts', 'git.example.com');
      await save(user, 'Git Hosts');
      expect(
        await screen.findByText(
          'Saved 1 setting in Git Hosts. It applies after the hub and the worker restart.',
        ),
      ).toBeInTheDocument();
    });

    it('says how many of a mixed save apply at once and how many wait for a restart', async () => {
      const user = userEvent.setup();
      fakeSettingsHub(
        platform({
          groups: [
            {
              id: 'git',
              label: 'Mixed',
              description: 'x',
              settings: [scanConcurrency, hosts],
            },
          ],
        }),
      );
      renderApp('/settings/platform');
      await type(user, 'Scans at Once per Worker', '3');
      await type(user, 'Allowed Git Hosts', 'git.example.com');
      await save(user, 'Mixed');
      expect(
        await screen.findByText(
          'Saved 2 settings in Mixed. 1 apply at once and 1 after the hub and the worker restart.',
        ),
      ).toBeInTheDocument();
    });

    it('does not send a field of another group that was typed in', async () => {
      const user = userEvent.setup();
      const hub = fakeSettingsHub();
      renderApp('/settings/platform');
      await type(user, 'Scans at Once per Worker', '3');
      await type(user, 'Reviews at Once per Worker', '9');
      await save(user, 'Scanning');
      await screen.findByText(/Saved 1 setting in Scanning/);
      expect(hub.calls.changes).toEqual([{ 'scan.concurrency': 3 }]);
      // The other group still holds what was typed, unsaved.
      expect(screen.getByRole('textbox', { name: 'Reviews at Once per Worker' })).toHaveValue('9');
    });

    it('sends a list of hosts as a list, trimmed, and a schedule as text, and a custom value that hides a deployment one remembers it', async () => {
      const user = userEvent.setup();
      const hub = fakeSettingsHub();
      renderApp('/settings/platform');
      await type(user, 'Allowed Git Hosts', ' github.com , git.example.com ,');
      await save(user, 'Git Hosts');
      await screen.findByText(/Saved 1 setting in Git Hosts/);
      expect(hub.calls.changes).toEqual([
        { 'git.allowedHosts': ['github.com', 'git.example.com'] },
      ]);
      await type(user, 'Reviews at Once per Worker', '8');
      await save(user, 'Reviews');
      await screen.findByText(/Saved 1 setting in Reviews/);
      expect(
        (await rowOf('Reviews', 'Reviews at Once per Worker')).getByText(
          'Custom, overrides the deployment value 5',
        ),
      ).toBeInTheDocument();
    });

    it('can turn off what allows zero, and sends an empty schedule', async () => {
      const user = userEvent.setup();
      const hub = fakeSettingsHub();
      renderApp('/settings/platform');
      await type(user, 'Nightly Check Schedule', '');
      await type(user, 'Check Branches Every', '0');
      await save(user, 'Change Detection');
      await screen.findByText(/Saved 2 settings in Change Detection/);
      expect(hub.calls.changes).toEqual([{ 'sync.pollIntervalMs': 0, 'sync.reconcileCron': '' }]);
    });

    it('waits with a loader and a disabled button until the hub answers', async () => {
      const user = userEvent.setup();
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      fakeSettingsHub(platform(), {
        refuse: () => {
          return undefined;
        },
      });
      server.use(
        http.patch('/api/v1/settings/platform', async () => {
          await gate;
          return error('INTERNAL', 'Database is down', 500);
        }),
      );
      renderApp('/settings/platform');
      await type(user, 'Scans at Once per Worker', '3');
      await save(user, 'Scanning');
      const form = (await table('Scanning')).closest('form') as HTMLElement;
      const button = within(form).getByRole('button', { name: 'Save Changes' });
      await waitFor(() => {
        expect(button).toBeDisabled();
      });
      expect(button.querySelector('[data-testid="spinner"]')).not.toBeNull();
      release();
      await screen.findByText('Database is down');
      await waitFor(() => {
        expect(button).toBeEnabled();
      });
    });
  });

  describe('what is refused', () => {
    it.each([
      ['scan.concurrency', 'Scans at Once per Worker', 'many'],
      ['scan.concurrency', 'Scans at Once per Worker', '2.5'],
      ['scan.concurrency', 'Scans at Once per Worker', ''],
    ])('does not send %s typed as %j before the hub is asked', async (_key, label, text) => {
      const user = userEvent.setup();
      const hub = fakeSettingsHub();
      renderApp('/settings/platform');
      await type(user, label, text);
      if (text === '') {
        // An emptied field is a change to nothing: it is refused as a whole number.
        await save(user, 'Scanning');
      } else await save(user, 'Scanning');
      expect(await screen.findByRole('alert')).toHaveTextContent('Enter a whole number.');
      expect(hub.calls.changes).toEqual([]);
      expect(screen.getByRole('textbox', { name: label })).toHaveAttribute('aria-invalid', 'true');
    });

    it('lets a choice be picked from its options, and sends the picked one', async () => {
      const user = userEvent.setup();
      const hub = fakeSettingsHub();
      renderApp('/settings/platform');
      const row = await rowOf('Merge Gate', 'Gate Mode');
      const select = row.getByRole('combobox', { name: 'Gate Mode' });
      expect(
        within(select)
          .getAllByRole('option')
          .map((o) => o.textContent),
      ).toEqual(['advisory', 'blocking']);
      expect(select).toHaveValue('advisory');
      await user.selectOptions(select, 'blocking');
      await save(user, 'Merge Gate');
      await waitFor(() => expect(hub.calls.changes).toEqual([{ 'gate.mode': 'blocking' }]));
      expect(
        hub
          .now()
          .groups.flatMap((g) => g.settings)
          .find((x) => x.key === 'gate.mode'),
      ).toMatchObject({
        value: 'blocking',
        source: 'custom',
      });
    });

    it('takes a text, refuses an empty one, and leaves the check of its form to the hub', async () => {
      const user = userEvent.setup();
      const hub = fakeSettingsHub();
      renderApp('/settings/platform');
      await type(user, 'Override Label', ' ');
      await save(user, 'Merge Gate');
      expect(await screen.findByRole('alert')).toHaveTextContent('Enter a value.');
      expect(hub.calls.changes).toEqual([]);
      await type(user, 'Override Label', 'ack');
      await save(user, 'Merge Gate');
      await waitFor(() => expect(hub.calls.changes).toEqual([{ 'gate.overrideLabel': 'ack' }]));
    });

    it('sends a list of words, may be emptied, and says items not hosts', async () => {
      const user = userEvent.setup();
      const hub = fakeSettingsHub();
      renderApp('/settings/platform');
      const row = await rowOf('Merge Gate', 'Fail the Check On');
      expect(row.getByText('Separate items with commas. Applies at once.')).toBeInTheDocument();
      await type(user, 'Fail the Check On', 'breaks_now, at_risk');
      await save(user, 'Merge Gate');
      await waitFor(() =>
        expect(hub.calls.changes).toEqual([{ 'gate.failOn': ['breaks_now', 'at_risk'] }]),
      );
      await type(user, 'Fail the Check On', '');
      await save(user, 'Merge Gate');
      await waitFor(() => expect(hub.calls.changes[1]).toEqual({ 'gate.failOn': [] }));
    });

    it('refuses no hosts at all', async () => {
      const user = userEvent.setup();
      const hub = fakeSettingsHub();
      renderApp('/settings/platform');
      await type(user, 'Allowed Git Hosts', ' , ');
      await save(user, 'Git Hosts');
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Enter at least one host, separated by commas.',
      );
      expect(hub.calls.changes).toEqual([]);
    });

    it("shows the hub's reason as a failure toast when it refuses, and keeps what was typed", async () => {
      const user = userEvent.setup();
      fakeSettingsHub(platform(), {
        refuse: () =>
          error(
            'VALIDATION_FAILED',
            'Invalid request: scan.concurrency: Too big: expected number to be <=32',
            400,
          ),
      });
      renderApp('/settings/platform');
      await type(user, 'Scans at Once per Worker', '99');
      await save(user, 'Scanning');
      expect(
        await screen.findByText(/scan\.concurrency: Too big: expected number to be <=32/),
      ).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Scans at Once per Worker' })).toHaveValue('99');
    });
  });

  describe('Reset to Default', () => {
    const customised = platform({
      groups: [
        {
          id: 'scanning',
          label: 'Scanning',
          description: 'x',
          settings: [
            { ...scanConcurrency, value: 7, source: 'custom' },
            setting({
              key: 'review.concurrency',
              label: 'Reviews at Once per Worker',
              min: 1,
              max: 32,
              value: 9,
              source: 'custom',
              deploymentValue: 5,
              applies: 'live',
            }),
          ],
        },
      ],
    });

    it('is a button in the row of a custom setting only, as one action needs no menu', async () => {
      fakeSettingsHub();
      renderApp('/settings/platform');
      const row = await rowOf('Scanning', 'Longest Scan');
      expect(row.queryByRole('button', { name: /Reset to Default/ })).not.toBeInTheDocument();
      expect(row.getByText('Not customized')).toBeInTheDocument();
    });

    it('sends null, says what it went back to, and shows the setting as default again', async () => {
      const user = userEvent.setup();
      const hub = fakeSettingsHub(customised);
      renderApp('/settings/platform');
      await user.click(
        (await rowOf('Scanning', 'Scans at Once per Worker')).getByRole('button', {
          name: /Reset to Default, Scans at Once per Worker/,
        }),
      );
      expect(
        await screen.findByText(
          'Scans at Once per Worker is back to its default, 2. It applies at once.',
        ),
      ).toBeInTheDocument();
      expect(hub.calls.changes).toEqual([{ 'scan.concurrency': null }]);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
      const row = await rowOf('Scanning', 'Scans at Once per Worker');
      expect(row.getByRole('textbox', { name: 'Scans at Once per Worker' })).toHaveValue('2');
      expect(row.getByText('Default', { selector: '[data-source]' })).toBeInTheDocument();
    });

    it('goes back to the deployment value when there is one, and says so', async () => {
      const user = userEvent.setup();
      fakeSettingsHub(customised);
      renderApp('/settings/platform');
      await user.click(
        (await rowOf('Scanning', 'Reviews at Once per Worker')).getByRole('button', {
          name: /Reset to Default/,
        }),
      );
      expect(
        await screen.findByText(
          'Reviews at Once per Worker is back to the deployment value, 5. It applies at once.',
        ),
      ).toBeInTheDocument();
      expect(
        (await rowOf('Scanning', 'Reviews at Once per Worker')).getByText(
          'Deployment, from the environment',
        ),
      ).toBeInTheDocument();
    });

    it('says a reset of a setting that waits for a restart does too', async () => {
      const user = userEvent.setup();
      fakeSettingsHub(
        platform({
          groups: [
            {
              id: 'git',
              label: 'Git Hosts',
              description: 'x',
              settings: [{ ...hosts, value: ['git.example.com'], source: 'custom' }],
            },
          ],
        }),
      );
      renderApp('/settings/platform');
      await user.click(
        (await rowOf('Git Hosts', 'Allowed Git Hosts')).getByRole('button', {
          name: /Reset to Default/,
        }),
      );
      expect(
        await screen.findByText(
          'Allowed Git Hosts is back to its default, github.com. It applies after the hub and the worker restart.',
        ),
      ).toBeInTheDocument();
    });

    it('throws away what was typed in that field, and waits with a loader meanwhile', async () => {
      const user = userEvent.setup();
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      fakeSettingsHub(customised);
      renderApp('/settings/platform');
      await type(user, 'Scans at Once per Worker', '12');
      server.use(
        http.patch('/api/v1/settings/platform', async () => {
          await gate;
          return error('INTERNAL', 'Database is down', 500);
        }),
      );
      const button = (await rowOf('Scanning', 'Scans at Once per Worker')).getByRole('button', {
        name: /Reset to Default/,
      });
      await user.click(button);
      await waitFor(() => {
        expect(button).toBeDisabled();
      });
      expect(button.querySelector('[data-testid="spinner"]')).not.toBeNull();
      release();
      await screen.findByText('Database is down');
      // It failed, so what was typed is still there.
      expect(screen.getByRole('textbox', { name: 'Scans at Once per Worker' })).toHaveValue('12');
    });
  });

  describe('what only the deployment changes', () => {
    it('is listed read-only, with the values that are not secret and never a secret', async () => {
      fakeSettingsHub();
      renderApp('/settings/platform');
      const deployment = within(await table('Set by the deployment'));
      expect(deployment.getByText('https://hub.example.com')).toBeInTheDocument();
      expect(deployment.getByText('mongodb://db.internal:27017/crr')).toBeInTheDocument();
      expect(deployment.getByText('PUBLIC_URL')).toBeInTheDocument();
      expect(deployment.getByText('Set, never shown')).toBeInTheDocument();
      expect(deployment.getByText('Not set')).toBeInTheDocument();
      expect(deployment.getByText('(default)')).toBeInTheDocument();
      expect(deployment.queryByRole('textbox')).not.toBeInTheDocument();
    });
  });

  describe('when the hub cannot be read', () => {
    it('says so and tries again', async () => {
      const user = userEvent.setup();
      server.use(
        http.get('/api/v1/settings/platform', () => error('INTERNAL', 'Database is down', 500)),
      );
      renderApp('/settings/platform');
      expect(await screen.findByText('Database is down')).toBeInTheDocument();
      fakeSettingsHub();
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await table('Scanning')).toBeInTheDocument();
    });
  });
});
