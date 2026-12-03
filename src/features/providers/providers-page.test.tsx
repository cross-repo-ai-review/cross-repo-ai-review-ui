import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { error, meAs, signedInAdmin } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { renderApp } from '../../test/render-app';
import { external, fakeProvidersHub, provider } from '../../test/providers-hub';

type User = ReturnType<typeof userEvent.setup>;

const ollama = provider({ name: 'local-ollama', updatedAt: '2026-11-10T12:00:00.000Z' });
const claude = external('claude');
const gateway = provider({
  name: 'gateway',
  model: 'llama3',
  enabled: false,
  type: 'agent-cli',
  command: 'claude',
});

const table = async () => screen.findByRole('table', { name: 'Providers' });
const rowOf = async (name: string) => {
  const rows = within(await table())
    .getAllByRole('row')
    .slice(1);
  const found = rows.find((r) => within(r).getAllByRole('cell')[0]?.textContent === name);
  if (found === undefined) throw new Error(`No row for ${name}`);
  return within(found);
};
const names = async () =>
  within(await table())
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell')[0]?.textContent ?? '');
const pick = async (user: User, name: string, item: string) => {
  await user.click((await rowOf(name)).getByRole('button', { name: `Actions for ${name}` }));
  await user.click(screen.getByRole('menuitem', { name: item }));
};

describe('the Providers screen', () => {
  describe('who sees it', () => {
    it.each(['viewer', 'auditor', 'admin'] as const)(
      'is in the navigation for a %s, and opens',
      async (role) => {
        const user = userEvent.setup();
        server.use(meAs(role));
        fakeProvidersHub([ollama]);
        renderApp('/');
        const nav = await screen.findByRole('navigation', { name: 'Main' });
        await user.click(within(nav).getByRole('link', { name: 'AI Providers' }));
        expect(await screen.findByRole('heading', { name: 'AI Providers' })).toBeInTheDocument();
        expect(await rowOf('local-ollama')).toBeDefined();
      },
    );

    it.each(['viewer', 'auditor'] as const)(
      'gives a %s no Add button, no Actions and no Edit roles',
      async (role) => {
        server.use(meAs(role));
        fakeProvidersHub([ollama]);
        renderApp('/providers');
        await table();
        expect(screen.queryByRole('button', { name: 'Add provider' })).not.toBeInTheDocument();
        expect(screen.queryByRole('columnheader', { name: 'Actions' })).not.toBeInTheDocument();
        await screen.findByRole('table', { name: 'Role mapping' });
        expect(screen.queryByRole('button', { name: 'Edit roles' })).not.toBeInTheDocument();
      },
    );
  });

  describe('the table', () => {
    it('shows each provider with its type, model, where the data goes, state and key in words', async () => {
      fakeProvidersHub([ollama, claude, gateway]);
      renderApp('/providers');
      expect(
        within(await table())
          .getAllByRole('columnheader')
          .map((h) => h.textContent),
      ).toEqual(['Name', 'Type', 'Model', 'Data', 'Status', 'Key', 'Updated', 'Actions']);
      const o = await rowOf('local-ollama');
      expect(o.getByText('OpenAI-compatible')).toBeInTheDocument();
      expect(o.getByText('qwen2.5-coder')).toBeInTheDocument();
      expect(o.getByText('Local, stays on your network')).toBeInTheDocument();
      expect(o.getByText('Enabled')).toBeInTheDocument();
      expect(o.getByText('None')).toBeInTheDocument();
      const c = await rowOf('claude');
      expect(c.getByText('Anthropic')).toBeInTheDocument();
      expect(c.getByText('External, code may leave your network')).toBeInTheDocument();
      expect(c.getByText(/Agreed by user:ada@example.com on/)).toBeInTheDocument();
      expect(c.getByText('Saved')).toBeInTheDocument();
      const g = await rowOf('gateway');
      expect(g.getByText('Agent CLI')).toBeInTheDocument();
      expect(g.getByText('Disabled')).toBeInTheDocument();
    });

    it('never shows a key', async () => {
      fakeProvidersHub([claude]);
      renderApp('/providers');
      await table();
      expect(document.body.textContent).not.toMatch(/sk-/);
    });

    it('says so when there is none, and when none matches', async () => {
      const user = userEvent.setup();
      fakeProvidersHub([]);
      renderApp('/providers');
      expect(await screen.findByRole('heading', { name: 'No Providers Yet' })).toBeInTheDocument();
      await user.type(screen.getByRole('searchbox'), 'zzz');
      expect(
        await screen.findByRole('heading', { name: 'No Providers Match' }),
      ).toBeInTheDocument();
    });

    it('says so when the hub cannot be read, and tries again', async () => {
      const user = userEvent.setup();
      server.use(http.get('/api/v1/providers', () => error('INTERNAL', 'Database is down', 500)));
      server.use(
        http.get('/api/v1/provider-roles', () => error('INTERNAL', 'Database is down', 500)),
      );
      renderApp('/providers');
      expect(
        await screen.findByRole('heading', { name: 'Could Not Load the Providers' }),
      ).toBeInTheDocument();
      fakeProvidersHub([ollama]);
      await user.click(screen.getAllByRole('button', { name: 'Try again' })[0] as HTMLElement);
      expect(await rowOf('local-ollama')).toBeDefined();
    });
  });

  describe('searching, sorting and paging are done by the hub', () => {
    it('asks for 20 a page, by name, and shows where it is', async () => {
      const hub = fakeProvidersHub([ollama, claude, gateway]);
      renderApp('/providers');
      await table();
      // The role menus also read every provider (up to 200), so look for the table's own request.
      expect(hub.calls.list.find((c) => c.limit === '20')).toEqual({
        limit: '20',
        sort: 'name',
        order: 'asc',
      });
      expect(screen.getByText('Showing 1–3 of 3')).toBeInTheDocument();
      expect(await names()).toEqual(['claude', 'gateway', 'local-ollama']);
    });

    it('searches by name or model', async () => {
      const user = userEvent.setup();
      const hub = fakeProvidersHub([ollama, claude, gateway]);
      renderApp('/providers');
      await table();
      await user.type(screen.getByRole('searchbox', { name: 'Search Providers' }), ' llama3 ');
      expect(await screen.findByText('Showing 1–1 of 1')).toBeInTheDocument();
      expect(hub.calls.list.at(-1)).toMatchObject({ q: 'llama3' });
      expect(await names()).toEqual(['gateway']);
    });

    it('sorts by a column, flips on a second press, and offers no sort on Key or Actions', async () => {
      const user = userEvent.setup();
      const hub = fakeProvidersHub([ollama, claude, gateway]);
      renderApp('/providers');
      await table();
      await user.click(screen.getByRole('button', { name: 'Status' }));
      await waitFor(() => {
        expect(screen.getByRole('columnheader', { name: 'Status' })).toHaveAttribute(
          'aria-sort',
          'ascending',
        );
      });
      expect(hub.calls.list.at(-1)).toMatchObject({ sort: 'status', order: 'asc' });
      expect((await names())[0]).toBe('gateway');
      await user.click(screen.getByRole('button', { name: 'Status' }));
      await waitFor(() => {
        expect(hub.calls.list.at(-1)).toMatchObject({ sort: 'status', order: 'desc' });
      });
      expect(screen.queryByRole('button', { name: 'Key' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Actions' })).not.toBeInTheDocument();
    });

    it('goes to the next page with the cursor the hub gave, and back', async () => {
      const user = userEvent.setup();
      const many = Array.from({ length: 12 }, (_, n) =>
        provider({ name: `p${String(n + 1).padStart(2, '0')}` }),
      );
      const hub = fakeProvidersHub(many);
      renderApp('/providers');
      await table();
      await user.selectOptions(screen.getAllByLabelText('Rows per Page')[0] as HTMLElement, '10');
      expect(await screen.findByText('Showing 1–10 of 12')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Next' }));
      expect(await screen.findByText('Showing 11–12 of 12')).toBeInTheDocument();
      expect(hub.calls.list.at(-1)).toMatchObject({ limit: '10', cursor: '10' });
      await user.click(screen.getByRole('button', { name: 'Previous' }));
      expect(await screen.findByText('Showing 1–10 of 12')).toBeInTheDocument();
    });
  });

  describe('adding a provider, in a drawer', () => {
    const open = async (user: User) => {
      await user.click(await screen.findByRole('button', { name: 'Add provider' }));
      return within(screen.getByRole('dialog', { name: 'Add Provider' }));
    };

    it('puts the button right of the search, opens a drawer from the right, Cancel and Add at the bottom right', async () => {
      const user = userEvent.setup();
      fakeProvidersHub([ollama]);
      renderApp('/providers');
      await table();
      const toolbar = screen.getByTestId('table-toolbar');
      expect(
        within(toolbar)
          .getByRole('searchbox')
          .compareDocumentPosition(within(toolbar).getByRole('button', { name: 'Add provider' })) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      const drawer = await open(user);
      expect(screen.getByRole('dialog')).toHaveClass('right-0');
      const actions = drawer.getByRole('button', { name: 'Add provider' })
        .parentElement as HTMLElement;
      expect(actions).toHaveClass('sticky', 'bottom-0', 'justify-end');
      expect(Array.from(actions.children).map((b) => b.textContent)).toEqual([
        'Cancel',
        'Add provider',
      ]);
      expect(drawer.getByLabelText('Name')).toHaveFocus();
    });

    it('shows the fields of the type chosen', async () => {
      const user = userEvent.setup();
      fakeProvidersHub([ollama]);
      renderApp('/providers');
      const drawer = await open(user);
      expect(drawer.getByLabelText('Base URL')).toBeInTheDocument();
      expect(drawer.getByLabelText('API Key')).toBeInTheDocument();
      expect(drawer.queryByLabelText('API Version')).not.toBeInTheDocument();
      expect(drawer.queryByLabelText('Command')).not.toBeInTheDocument();

      await user.selectOptions(drawer.getByLabelText('Type'), 'anthropic');
      expect(drawer.getByLabelText('API Version')).toBeInTheDocument();
      expect(drawer.getByLabelText('Base URL')).not.toBeRequired();

      await user.selectOptions(drawer.getByLabelText('Type'), 'agent-cli');
      expect(drawer.getByLabelText('Command')).toBeInTheDocument();
      expect(drawer.queryByLabelText('Base URL')).not.toBeInTheDocument();
      expect(drawer.queryByLabelText('API Key')).not.toBeInTheDocument();
    });

    it('checks the fields before it sends anything', async () => {
      const user = userEvent.setup();
      const hub = fakeProvidersHub([]);
      renderApp('/providers');
      const drawer = await open(user);
      await user.click(drawer.getByRole('button', { name: 'Add provider' }));
      expect(await drawer.findByText(/Start with a letter/)).toBeInTheDocument();
      expect(drawer.getByText('Enter the name of the model.')).toBeInTheDocument();
      expect(drawer.getByText(/Enter the address of the server/)).toBeInTheDocument();
      expect(hub.calls.add).toHaveLength(0);
    });

    it('asks the person to agree before an external provider can be added', async () => {
      const user = userEvent.setup();
      const hub = fakeProvidersHub([]);
      renderApp('/providers');
      const drawer = await open(user);
      await user.type(drawer.getByLabelText('Name'), 'cloud');
      await user.type(drawer.getByLabelText('Model'), 'big');
      await user.type(drawer.getByLabelText('Base URL'), 'https://api.example.com/v1');
      await user.click(drawer.getByRole('radio', { name: /External/ }));
      await user.click(drawer.getByRole('button', { name: 'Add provider' }));
      expect(
        await drawer.findByText('Tick the box to agree that code may leave the network.'),
      ).toBeInTheDocument();
      expect(hub.calls.add).toHaveLength(0);
      await user.click(drawer.getByRole('checkbox', { name: /I agree that code/ }));
      await user.click(drawer.getByRole('button', { name: 'Add provider' }));
      expect(
        await screen.findByText('Provider cloud added. Test the connection to check it.'),
      ).toBeInTheDocument();
      expect(hub.calls.add[0]).toMatchObject({
        dataLocation: 'external',
        acknowledgeExternal: true,
      });
    });

    it('adds a local OpenAI-compatible provider with the defaults, the CSRF token, closes and shows it', async () => {
      const user = userEvent.setup();
      const hub = fakeProvidersHub([]);
      renderApp('/providers');
      const drawer = await open(user);
      await user.type(drawer.getByLabelText('Name'), ' local-ollama ');
      await user.type(drawer.getByLabelText('Model'), 'qwen');
      await user.type(drawer.getByLabelText('Base URL'), 'http://gpu-box:11434/v1');
      await user.click(drawer.getByRole('button', { name: 'Add provider' }));
      expect(await screen.findByText(/Provider local-ollama added/)).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(hub.calls.add).toEqual([
        {
          name: 'local-ollama',
          type: 'openai-compatible',
          model: 'qwen',
          baseUrl: 'http://gpu-box:11434/v1',
          contextWindow: 32000,
          maxOutputTokens: 4096,
          supportsJsonOutput: true,
          temperature: 0,
          timeoutMs: 120000,
          maxConcurrency: 1,
          dataLocation: 'local',
        },
      ]);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
      expect(await rowOf('local-ollama')).toBeDefined();
    });

    it('sends the key only when one is typed, and an Anthropic provider without a base URL', async () => {
      const user = userEvent.setup();
      const hub = fakeProvidersHub([]);
      renderApp('/providers');
      const drawer = await open(user);
      await user.type(drawer.getByLabelText('Name'), 'claude');
      await user.selectOptions(drawer.getByLabelText('Type'), 'anthropic');
      await user.type(drawer.getByLabelText('Model'), 'claude-test');
      await user.type(drawer.getByLabelText('API Key'), 'sk-ant-key');
      await user.click(drawer.getByRole('radio', { name: /External/ }));
      await user.click(drawer.getByRole('checkbox', { name: /I agree that code/ }));
      await user.click(drawer.getByRole('button', { name: 'Add provider' }));
      expect(await screen.findByText(/Provider claude added/)).toBeInTheDocument();
      expect(hub.calls.add[0]).toMatchObject({ type: 'anthropic', credential: 'sk-ant-key' });
      expect(hub.calls.add[0]).not.toHaveProperty('baseUrl');
      expect(document.body.textContent).not.toContain('sk-ant-key');
    });

    it('adds an agent CLI provider with its command and no base URL or key', async () => {
      const user = userEvent.setup();
      const hub = fakeProvidersHub([]);
      renderApp('/providers');
      const drawer = await open(user);
      await user.type(drawer.getByLabelText('Name'), 'cli');
      await user.selectOptions(drawer.getByLabelText('Type'), 'agent-cli');
      await user.type(drawer.getByLabelText('Model'), 'sonnet');
      await user.type(drawer.getByLabelText('Command'), 'claude');
      await user.click(drawer.getByRole('button', { name: 'Add provider' }));
      expect(await screen.findByText(/Provider cli added/)).toBeInTheDocument();
      expect(hub.calls.add[0]).toMatchObject({ type: 'agent-cli', command: 'claude' });
      expect(hub.calls.add[0]).not.toHaveProperty('baseUrl');
      expect(hub.calls.add[0]).not.toHaveProperty('credential');
    });

    it('keeps the drawer open and what was typed when the hub refuses, with its reason as a toast', async () => {
      const user = userEvent.setup();
      fakeProvidersHub([], {
        refuse: { add: error('PROVIDER_EXISTS', 'A provider with this name exists', 409) },
      });
      renderApp('/providers');
      const drawer = await open(user);
      await user.type(drawer.getByLabelText('Name'), 'local-ollama');
      await user.type(drawer.getByLabelText('Model'), 'qwen');
      await user.type(drawer.getByLabelText('Base URL'), 'http://gpu-box:11434/v1');
      await user.click(drawer.getByRole('button', { name: 'Add provider' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'A provider with this name exists',
      );
      expect(drawer.getByLabelText('Name')).toHaveValue('local-ollama');
    });

    it('closes with Cancel and sends nothing', async () => {
      const user = userEvent.setup();
      const hub = fakeProvidersHub([]);
      renderApp('/providers');
      const drawer = await open(user);
      await user.click(drawer.getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(hub.calls.add).toHaveLength(0);
    });
  });

  describe('the Actions menu', () => {
    it('offers Test connection, Disable and, below a line, Delete for an enabled provider', async () => {
      const user = userEvent.setup();
      fakeProvidersHub([ollama]);
      renderApp('/providers');
      await user.click(
        (await rowOf('local-ollama')).getByRole('button', { name: 'Actions for local-ollama' }),
      );
      const menu = within(screen.getByRole('menu'));
      expect(menu.getAllByRole('menuitem').map((i) => i.textContent)).toEqual([
        'Test connection',
        'Disable',
        'Delete',
      ]);
    });

    it('offers Enable for a disabled one, and has no Edit because settings cannot change', async () => {
      const user = userEvent.setup();
      fakeProvidersHub([gateway]);
      renderApp('/providers');
      await user.click(
        (await rowOf('gateway')).getByRole('button', { name: 'Actions for gateway' }),
      );
      const items = within(screen.getByRole('menu'))
        .getAllByRole('menuitem')
        .map((i) => i.textContent);
      expect(items).toEqual(['Test connection', 'Enable', 'Delete']);
      expect(items).not.toContain('Edit');
    });

    it('tests the connection, shows each check and the speed, and says so in a toast', async () => {
      const user = userEvent.setup();
      const hub = fakeProvidersHub([ollama]);
      renderApp('/providers');
      await pick(user, 'local-ollama', 'Test connection');
      const dialog = within(await screen.findByRole('dialog', { name: 'Connection Test' }));
      expect(dialog.getByText(/every check passed/)).toBeInTheDocument();
      expect(dialog.getByText('qwen2.5-coder found')).toBeInTheDocument();
      expect(dialog.getByText('Speed: 42 tokens a second.')).toBeInTheDocument();
      expect(await screen.findByText('local-ollama passed its checks.')).toBeInTheDocument();
      expect(hub.calls.test).toEqual(['local-ollama']);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
      const footer = dialog.getByRole('button', { name: 'Close' }).parentElement as HTMLElement;
      expect(footer).toHaveClass('sticky', 'bottom-0', 'justify-end');
    });

    it('shows a failed check as a failure, with the detail', async () => {
      const user = userEvent.setup();
      fakeProvidersHub([ollama], {
        report: { ok: false, checks: [{ name: 'auth', ok: false, detail: 'The key was refused' }] },
      });
      renderApp('/providers');
      await pick(user, 'local-ollama', 'Test connection');
      const dialog = within(await screen.findByRole('dialog', { name: 'Connection Test' }));
      expect(dialog.getByText(/a check failed/)).toBeInTheDocument();
      expect(dialog.getByText('The key was refused')).toBeInTheDocument();
      expect(await screen.findByRole('alert')).toHaveTextContent('local-ollama failed a check');
    });

    it("shows the hub's message when the test cannot run", async () => {
      const user = userEvent.setup();
      fakeProvidersHub([ollama], {
        refuse: { test: error('SECRETS_KEY_MISSING', 'The hub has no encryption key', 503) },
      });
      renderApp('/providers');
      await pick(user, 'local-ollama', 'Test connection');
      expect(await screen.findByRole('alert')).toHaveTextContent('The hub has no encryption key');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('asks before disabling, and Cancel sends nothing', async () => {
      const user = userEvent.setup();
      const hub = fakeProvidersHub([ollama]);
      renderApp('/providers');
      await pick(user, 'local-ollama', 'Disable');
      const question = screen.getByRole('alertdialog', { name: 'Disable local-ollama' });
      await user.click(within(question).getByRole('button', { name: 'Cancel' }));
      expect(hub.calls.enable).toHaveLength(0);
    });

    it('disables after the question, then enables without one', async () => {
      const user = userEvent.setup();
      const hub = fakeProvidersHub([ollama]);
      renderApp('/providers');
      await pick(user, 'local-ollama', 'Disable');
      await user.click(screen.getByRole('button', { name: 'Yes, disable' }));
      expect(await screen.findByText('local-ollama disabled.')).toBeInTheDocument();
      expect(await (await rowOf('local-ollama')).findByText('Disabled')).toBeInTheDocument();
      await pick(user, 'local-ollama', 'Enable');
      expect(await screen.findByText('local-ollama enabled.')).toBeInTheDocument();
      expect(hub.calls.enable.map((c) => c.body)).toEqual([{ enabled: false }, { enabled: true }]);
    });

    it('asks before deleting, says a role must be moved first, and deletes with the CSRF token', async () => {
      const user = userEvent.setup();
      const hub = fakeProvidersHub([ollama, claude]);
      renderApp('/providers');
      await pick(user, 'claude', 'Delete');
      const question = screen.getByRole('alertdialog', { name: 'Delete claude' });
      expect(question).toHaveTextContent('deleted for good');
      expect(question).toHaveTextContent('map that role to another provider first');
      await user.click(screen.getByRole('button', { name: 'Yes, delete' }));
      expect(await screen.findByText('claude deleted.')).toBeInTheDocument();
      expect(hub.calls.remove).toEqual(['claude']);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
      await waitFor(() => {
        expect(
          within(screen.getByRole('table', { name: 'Providers' })).queryByText('claude'),
        ).not.toBeInTheDocument();
      });
    });

    it('shows the hub refusing to delete a provider a role uses, as a failure toast', async () => {
      const user = userEvent.setup();
      fakeProvidersHub([ollama], {
        refuse: { remove: error('PROVIDER_IN_USE', 'The reasoning role uses this provider', 409) },
      });
      renderApp('/providers');
      await pick(user, 'local-ollama', 'Delete');
      await user.click(screen.getByRole('button', { name: 'Yes, delete' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The reasoning role uses this provider',
      );
      expect(await rowOf('local-ollama')).toBeDefined();
    });
  });

  describe('the role mapping', () => {
    const rolesTable = async () => screen.findByRole('table', { name: 'Role mapping' });

    it('shows each role, what it does and which provider serves it, with where the data goes', async () => {
      fakeProvidersHub([ollama, claude, gateway], {
        roles: {
          reasoning: 'claude',
          summary: 'local-ollama',
          extraction: null,
          fallback: 'gateway',
        },
      });
      renderApp('/providers');
      const rows = within(await rolesTable())
        .getAllByRole('row')
        .slice(1);
      expect(rows.map((r) => within(r).getAllByRole('cell')[0]?.textContent)).toEqual([
        'Reasoning',
        'Summary',
        'Extraction',
        'Fallback',
      ]);
      await waitFor(() => {
        expect(within(rows[0] as HTMLElement).getByText(/claude/)).toHaveTextContent(
          'claude (external)',
        );
      });
      expect(within(rows[1] as HTMLElement).getByText(/local-ollama/)).toHaveTextContent(
        'local-ollama (local)',
      );
      expect(within(rows[2] as HTMLElement).getByText('Not set')).toBeInTheDocument();
      await waitFor(() => {
        expect(within(rows[3] as HTMLElement).getByText(/gateway/)).toHaveTextContent(
          'gateway (local, disabled)',
        );
      });
    });

    it('opens a drawer with the four roles filled in, and applies them with Submit, Not set sent as null', async () => {
      const user = userEvent.setup();
      const hub = fakeProvidersHub([ollama, claude], {
        roles: { reasoning: 'claude', summary: null, extraction: null, fallback: null },
      });
      renderApp('/providers');
      await user.click(await screen.findByRole('button', { name: 'Edit roles' }));
      const drawer = within(screen.getByRole('dialog', { name: 'Edit Roles' }));
      await waitFor(() => {
        expect(drawer.getByLabelText('Reasoning')).toHaveValue('claude');
      });
      expect(drawer.getByLabelText('Summary')).toHaveValue('');
      expect(
        within(drawer.getByLabelText('Summary'))
          .getAllByRole('option')
          .map((o) => o.textContent),
      ).toEqual(['Not set', 'claude (external)', 'local-ollama (local)']);
      await user.selectOptions(drawer.getByLabelText('Summary'), 'local-ollama');
      await user.selectOptions(drawer.getByLabelText('Reasoning'), '');
      await user.click(drawer.getByRole('button', { name: 'Submit' }));
      expect(await screen.findByText('Role mapping saved.')).toBeInTheDocument();
      expect(hub.calls.roles).toEqual([
        { reasoning: null, summary: 'local-ollama', extraction: null, fallback: null },
      ]);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it("keeps the drawer open and shows the hub's reason when it refuses a role", async () => {
      const user = userEvent.setup();
      fakeProvidersHub([ollama, claude], {
        refuse: {
          roles: error('PROVIDER_DISABLED', 'A disabled provider cannot serve a role', 409),
        },
      });
      renderApp('/providers');
      await user.click(await screen.findByRole('button', { name: 'Edit roles' }));
      const drawer = within(screen.getByRole('dialog', { name: 'Edit Roles' }));
      await user.selectOptions(drawer.getByLabelText('Reasoning'), 'claude');
      await user.click(drawer.getByRole('button', { name: 'Submit' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'A disabled provider cannot serve a role',
      );
      expect(screen.getByRole('dialog', { name: 'Edit Roles' })).toBeInTheDocument();
    });

    it('closes with Cancel and sends nothing', async () => {
      const user = userEvent.setup();
      const hub = fakeProvidersHub([ollama]);
      renderApp('/providers');
      await user.click(await screen.findByRole('button', { name: 'Edit roles' }));
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(hub.calls.roles).toHaveLength(0);
    });
  });
});
