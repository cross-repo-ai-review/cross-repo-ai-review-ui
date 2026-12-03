import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { error, meAs } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { http } from 'msw';
import {
  fakeRepoConfigHub,
  failOn,
  gateMode,
  repoConfig,
  onTimeout,
  timeoutMinutes,
  tokenBudget,
} from '../../test/repo-config-hub';
import { fakeReposHub, repo } from '../../test/repos-hub';
import { renderApp } from '../../test/render-app';
import { detail, fakeScansHub } from '../../test/scans-hub';

const FILE = {
  commitSha: 'abcdef1234567890abcdef1234567890abcdef12',
  readAt: '2026-11-12T10:00:00.000Z',
  warnings: [],
};
const rowOf = async (label: string) => {
  const table = await screen.findByRole('table', { name: 'Review settings' });
  const row = within(table)
    .getAllByRole('row')
    .slice(1)
    .find((r) => within(r).getAllByRole('cell')[0]?.textContent?.startsWith(label));
  if (row === undefined) throw new Error(`No row ${label}`);
  return within(row);
};

const typeInto = async (user: ReturnType<typeof userEvent.setup>, label: string, text: string) => {
  const input = await screen.findByRole('textbox', { name: label });
  await user.clear(input);
  if (text !== '') await user.type(input, text);
};

describe('the Repo Config screen', () => {
  it('opens from the repo page and goes back to it', async () => {
    const user = userEvent.setup();
    fakeReposHub([repo({ repoId: 'host' })]);
    fakeScansHub([], { repo: detail() });
    fakeRepoConfigHub();
    renderApp('/repos/host');
    await user.click(await screen.findByRole('link', { name: 'Repo config' }));
    expect(await screen.findByRole('heading', { name: 'Repo Config' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the repo' })).toHaveAttribute(
      'href',
      '/repos/host',
    );
  });

  describe('what it shows', () => {
    it('gives every setting its value, the platform value and where the value comes from, in words', async () => {
      fakeRepoConfigHub(
        repoConfig({
          settings: [{ ...gateMode, value: 'blocking', source: 'repo-file' }, failOn],
        }),
      );
      renderApp('/repos/host/config');
      const mode = await rowOf('Gate Mode');
      expect(mode.getByRole('combobox', { name: 'Gate Mode' })).toHaveValue('blocking');
      expect(mode.getByText('Repo file, from the tracked branch')).toBeInTheDocument();
      expect(mode.getAllByText('advisory').length).toBeGreaterThan(1);
      expect(mode.getByText('No override')).toBeInTheDocument();
      const list = await rowOf('Fail the Check On');
      expect(list.getByText('Default')).toBeInTheDocument();
      expect(list.getByRole('textbox', { name: 'Fail the Check On' })).toHaveValue(
        'breaks_now, inrepo_high',
      );
    });

    it.each([
      [null, /has not been read yet/],
      [{ state: 'absent', errors: [], ...FILE }, /There is no \.cross-repo-ai-review\.yml/],
      [{ state: 'valid', errors: [], ...FILE }, /The file is valid and its values are in use/],
    ] as const)('says what the repo file is (%#)', async (file, words) => {
      fakeRepoConfigHub(repoConfig({ file: file as never }));
      renderApp('/repos/host/config');
      expect(await screen.findByText(words)).toBeInTheDocument();
    });

    it('lists the errors and the warnings of a file with errors, and says it is not used', async () => {
      fakeRepoConfigHub(
        repoConfig({
          file: {
            state: 'invalid',
            ...FILE,
            errors: [{ path: 'gate.mode', message: 'Invalid option' }],
            warnings: [{ path: '', message: 'Unknown key: colour' }],
          },
        }),
      );
      renderApp('/repos/host/config');
      expect(await screen.findByText(/none of it is used/)).toBeInTheDocument();
      expect(screen.getByText('abcdef1')).toBeInTheDocument();
      expect(screen.getByText('Invalid option', { exact: false })).toBeInTheDocument();
      expect(screen.getByText('gate.mode')).toBeInTheDocument();
      expect(screen.getByText('Unknown key: colour')).toBeInTheDocument();
    });

    it('says an unknown repo could not be loaded', async () => {
      fakeRepoConfigHub();
      renderApp('/repos/nobody/config');
      expect(await screen.findByText('Could Not Load the Repo Config')).toBeInTheDocument();
      expect(screen.getByText(/No repo nobody is registered/)).toBeInTheDocument();
    });
  });

  describe('the hard limits', () => {
    const limitsTable = async () =>
      within(await screen.findByRole('table', { name: 'Hard limits' }));

    it('are listed apart from the review settings, in words, with where each was set', async () => {
      fakeRepoConfigHub();
      renderApp('/repos/host/config');
      expect(await screen.findByRole('heading', { name: 'Hard Limits' })).toBeInTheDocument();
      const table = await limitsTable();
      const rows = table.getAllByRole('row').slice(1);
      const text = (label: string) =>
        rows.find((r) => r.textContent?.startsWith(label))?.textContent ?? '';
      expect(text('Token Budget per Run')).toContain('250,000 tokens');
      expect(text('Token Budget per Run')).toContain('Set in Settings');
      expect(text('Allowed Models')).toContain('Any model');
      expect(text('Blocked Paths')).toContain('**/.env, **/*.pem');
      expect(text('Blocked Paths')).toContain('From the environment');
      // They are not review settings of the repo.
      const review = within(await screen.findByRole('table', { name: 'Review settings' }));
      expect(review.queryByText('Token Budget per Run')).not.toBeInTheDocument();
      expect(review.queryByText('Blocked Paths')).not.toBeInTheDocument();
    });

    it('say what a zero budget means', async () => {
      fakeRepoConfigHub(
        repoConfig({ settings: [gateMode, { ...tokenBudget, value: 0, platformValue: 0 }] }),
      );
      renderApp('/repos/host/config');
      expect((await limitsTable()).getByText('No limit')).toBeInTheDocument();
    });

    it('cannot be changed here by an admin: no input, and a way to Settings', async () => {
      fakeRepoConfigHub();
      renderApp('/repos/host/config');
      const table = await limitsTable();
      expect(table.queryByRole('textbox')).not.toBeInTheDocument();
      expect(table.queryByRole('combobox')).not.toBeInTheDocument();
      expect(table.queryByRole('button')).not.toBeInTheDocument();
      const section = within(
        (await screen.findByRole('heading', { name: 'Hard Limits' })).closest(
          'section',
        ) as HTMLElement,
      );
      expect(section.getByRole('link', { name: 'Settings' })).toHaveAttribute(
        'href',
        '/settings/platform',
      );
    });

    it('are shown to a viewer the same way', async () => {
      server.use(meAs('viewer'));
      fakeRepoConfigHub();
      renderApp('/repos/host/config');
      expect((await limitsTable()).getByText('250,000 tokens')).toBeInTheDocument();
    });

    it('are left out when the hub lists none, and nothing else changes', async () => {
      fakeRepoConfigHub(repoConfig({ settings: [gateMode] }));
      renderApp('/repos/host/config');
      await rowOf('Gate Mode');
      expect(screen.queryByRole('heading', { name: 'Hard Limits' })).not.toBeInTheDocument();
    });
  });

  describe('who may change', () => {
    it.each(['viewer', 'auditor'] as const)(
      'is read-only for a %s: the values as text, no inputs, no Save',
      async (role) => {
        server.use(meAs(role));
        fakeRepoConfigHub();
        renderApp('/repos/host/config');
        const mode = await rowOf('Gate Mode');
        expect(mode.getAllByText('advisory').length).toBeGreaterThan(0);
        expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
        expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Save Changes' })).not.toBeInTheDocument();
        expect(screen.getByText(/Only an admin can set a value/)).toBeInTheDocument();
      },
    );
  });

  describe('the override', () => {
    it("sends only what changed, with the CSRF token, and shows the hub's answer as an override", async () => {
      const user = userEvent.setup();
      const hub = fakeRepoConfigHub();
      renderApp('/repos/host/config');
      const mode = await rowOf('Gate Mode');
      expect(screen.getByRole('button', { name: 'Save Changes' })).toBeDisabled();
      await user.selectOptions(mode.getByRole('combobox', { name: 'Gate Mode' }), 'blocking');
      await user.click(screen.getByRole('button', { name: 'Save Changes' }));
      await waitFor(() => expect(hub.calls.changes).toEqual([{ 'gate.mode': 'blocking' }]));
      expect(hub.calls.csrf[0]).toBeTruthy();
      expect(await screen.findByText('Saved 1 setting for host.')).toBeInTheDocument();
      expect(
        (await rowOf('Gate Mode')).getByText('Repo override, set by an admin'),
      ).toBeInTheDocument();
      expect(screen.getByText(/Last override change by user:ada@example.com/)).toBeInTheDocument();
    });

    it('checks a text before sending it, and takes a list of words', async () => {
      const user = userEvent.setup();
      const hub = fakeRepoConfigHub();
      renderApp('/repos/host/config');
      const label = (await rowOf('Override Label')).getByRole('textbox', {
        name: 'Override Label',
      });
      await user.clear(label);
      await user.click(screen.getByRole('button', { name: 'Save Changes' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Enter a value.');
      expect(hub.calls.changes).toEqual([]);
      await user.type(label, 'ack');
      const list = (await rowOf('Fail the Check On')).getByRole('textbox', {
        name: 'Fail the Check On',
      });
      await user.clear(list);
      await user.type(list, 'breaks_now, at_risk');
      await user.click(screen.getByRole('button', { name: 'Save Changes' }));
      await waitFor(() =>
        expect(hub.calls.changes).toEqual([
          { 'gate.overrideLabel': 'ack', 'gate.failOn': ['breaks_now', 'at_risk'] },
        ]),
      );
    });

    describe('the wait for a verdict, a number', () => {
      it('shows the number and what it is in, and sends a number, not text', async () => {
        const user = userEvent.setup();
        const hub = fakeRepoConfigHub();
        renderApp('/repos/host/config');
        const row = await rowOf('Wait for a Verdict');
        const input = row.getByRole('textbox', { name: 'Wait for a Verdict' });
        expect(input).toHaveValue('15');
        expect(input).toHaveAttribute('inputmode', 'numeric');
        expect(row.getByText(/A whole number/)).toBeInTheDocument();
        await typeInto(user, 'Wait for a Verdict', '30');
        await user.click(screen.getByRole('button', { name: 'Save Changes' }));
        await waitFor(() => expect(hub.calls.changes).toEqual([{ 'gate.timeoutMinutes': 30 }]));
        expect(typeof hub.calls.changes[0]?.['gate.timeoutMinutes']).toBe('number');
        const after = await rowOf('Wait for a Verdict');
        expect(after.getByText('Repo override, set by an admin')).toBeInTheDocument();
        expect(after.getByRole('textbox', { name: 'Wait for a Verdict' })).toHaveValue('30');
      });

      it.each(['soon', '1.5', '-5', ''])('checks %j before sending it', async (text) => {
        const user = userEvent.setup();
        const hub = fakeRepoConfigHub();
        renderApp('/repos/host/config');
        await rowOf('Wait for a Verdict');
        await typeInto(user, 'Wait for a Verdict', text);
        await user.click(screen.getByRole('button', { name: 'Save Changes' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Enter a whole number.');
        expect(hub.calls.changes).toEqual([]);
      });

      it("shows the hub's reason when the number is outside its limits, and keeps what was typed", async () => {
        const user = userEvent.setup();
        fakeRepoConfigHub(repoConfig(), {
          refuse: error('VALIDATION_FAILED', 'Invalid request: gate.timeoutMinutes: Too big', 400),
        });
        renderApp('/repos/host/config');
        const input = (await rowOf('Wait for a Verdict')).getByRole('textbox', {
          name: 'Wait for a Verdict',
        });
        await user.clear(input);
        await user.type(input, '999');
        await user.click(screen.getByRole('button', { name: 'Save Changes' }));
        expect(await screen.findByText(/gate\.timeoutMinutes: Too big/)).toBeInTheDocument();
        expect(input).toHaveValue('999');
      });

      it('puts the platform number back when its override is removed', async () => {
        const user = userEvent.setup();
        const hub = fakeRepoConfigHub(
          repoConfig({
            settings: [{ ...timeoutMinutes, value: 45, source: 'repo-override' }, gateMode],
            override: { updatedAt: '2026-11-12T11:00:00.000Z', updatedBy: 'user:ada@example.com' },
          }),
        );
        renderApp('/repos/host/config');
        await user.click(
          await screen.findByRole('button', { name: /Remove Override, Wait for a Verdict/ }),
        );
        await waitFor(() => expect(hub.calls.changes).toEqual([{ 'gate.timeoutMinutes': null }]));
        const row = await rowOf('Wait for a Verdict');
        expect(row.getByRole('textbox', { name: 'Wait for a Verdict' })).toHaveValue('15');
      });

      it('lets open or closed be picked for what happens when it runs out', async () => {
        const user = userEvent.setup();
        const hub = fakeRepoConfigHub(
          repoConfig({ settings: [gateMode, timeoutMinutes, onTimeout] }),
        );
        renderApp('/repos/host/config');
        const select = (await rowOf('When No Verdict Arrives')).getByRole('combobox', {
          name: 'When No Verdict Arrives',
        });
        await user.selectOptions(select, 'closed');
        await user.click(screen.getByRole('button', { name: 'Save Changes' }));
        await waitFor(() => expect(hub.calls.changes).toEqual([{ 'gate.onTimeout': 'closed' }]));
      });

      it('shows the number as text to someone who cannot change it', async () => {
        server.use(meAs('viewer'));
        fakeRepoConfigHub(repoConfig({ settings: [{ ...timeoutMinutes, value: 45 }] }));
        renderApp('/repos/host/config');
        const row = await rowOf('Wait for a Verdict');
        expect(row.getAllByText('45').length).toBeGreaterThan(0);
        expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      });
    });

    it('removes an override from the row menu, and the value goes back to what the file or platform says', async () => {
      const user = userEvent.setup();
      const hub = fakeRepoConfigHub(
        repoConfig({
          settings: [{ ...gateMode, value: 'blocking', source: 'repo-override' }, failOn],
          override: { updatedAt: '2026-11-12T11:00:00.000Z', updatedBy: 'user:ada@example.com' },
        }),
      );
      renderApp('/repos/host/config');
      await user.click(await screen.findByRole('button', { name: /Remove Override, Gate Mode/ }));
      await waitFor(() => expect(hub.calls.changes).toEqual([{ 'gate.mode': null }]));
      expect(
        await screen.findByText('The override of Gate Mode is removed for host.'),
      ).toBeInTheDocument();
      expect((await rowOf('Gate Mode')).getByText('Default')).toBeInTheDocument();
    });

    it("shows the hub's reason as a failure toast when it refuses, and keeps what was picked", async () => {
      const user = userEvent.setup();
      fakeRepoConfigHub(repoConfig(), {
        refuse: error('VALIDATION_FAILED', 'Invalid request: gate.mode: Invalid option', 400),
      });
      renderApp('/repos/host/config');
      const select = (await rowOf('Gate Mode')).getByRole('combobox', { name: 'Gate Mode' });
      await user.selectOptions(select, 'blocking');
      await user.click(screen.getByRole('button', { name: 'Save Changes' }));
      expect(await screen.findByText(/gate\.mode: Invalid option/)).toBeInTheDocument();
      expect(select).toHaveValue('blocking');
    });
  });

  it('does not ask for the config of a repo until the page opens', async () => {
    let asked = 0;
    server.use(
      http.get('/api/v1/repos/:repoId/config', () => {
        asked += 1;
        return error('REPO_NOT_FOUND', 'x', 404);
      }),
    );
    fakeReposHub([repo({ repoId: 'host' })]);
    renderApp('/repos');
    await screen.findByRole('link', { name: 'host' });
    expect(asked).toBe(0);
  });
});

describe('the blocking reminder on the Repo Config screen', () => {
  const reminder = 'Mark the Check as Required';

  it('reminds an admin that the check must be required when the mode is blocking', async () => {
    fakeRepoConfigHub(
      repoConfig({ settings: [{ ...gateMode, value: 'blocking', source: 'repo-file' }, failOn] }),
    );
    renderApp('/repos/host/config');
    const note = await screen.findByRole('note');
    expect(within(note).getByText(reminder)).toBeInTheDocument();
    expect(within(note).getByText(/branch protection/)).toBeInTheDocument();
  });

  it('shows it for a viewer too, and not while the mode is advisory', async () => {
    meAs('viewer');
    fakeRepoConfigHub();
    renderApp('/repos/host/config');
    await rowOf('Gate Mode');
    expect(screen.queryByText(reminder)).not.toBeInTheDocument();
  });

  it('appears as soon as an admin picks blocking, before saving', async () => {
    const user = userEvent.setup();
    fakeRepoConfigHub();
    renderApp('/repos/host/config');
    const mode = await rowOf('Gate Mode');
    expect(screen.queryByText(reminder)).not.toBeInTheDocument();
    await user.selectOptions(mode.getByRole('combobox', { name: 'Gate Mode' }), 'blocking');
    expect(screen.getByText(reminder)).toBeInTheDocument();
  });
});
