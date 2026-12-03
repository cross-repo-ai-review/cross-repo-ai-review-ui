import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { error, meAs } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { fakeReposHub, repo } from '../../test/repos-hub';
import { renderApp } from '../../test/render-app';

const table = async () => screen.findByRole('table', { name: 'Repos' });
/** The table row of one repo, found by what its first cell starts with. */
const rowOf = async (name: string) => {
  const rows = within(await table())
    .getAllByRole('row')
    .slice(1);
  const found = rows.find((r) => within(r).getAllByRole('cell')[0]?.textContent?.startsWith(name));
  if (found === undefined) throw new Error(`No row for ${name}`);
  return within(found);
};
const ids = async () =>
  within(await table())
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell')[0]?.querySelector('a')?.textContent ?? '');

describe('the Repos screen', () => {
  it.each(['viewer', 'auditor', 'admin'] as const)(
    'is in the navigation for a %s, and opens the screen',
    async (role) => {
      const user = userEvent.setup();
      server.use(meAs(role));
      fakeReposHub([repo({ repoId: 'host' })]);
      renderApp('/');
      const nav = await screen.findByRole('navigation', { name: 'Main' });
      await user.click(within(nav).getByRole('link', { name: 'Repos' }));
      expect(await screen.findByRole('heading', { name: 'Repos' })).toBeInTheDocument();
      expect(await rowOf('host')).toBeDefined();
    },
  );

  describe('the table', () => {
    it('shows each repo with its branch, scan state, prompt and local-only rule in words', async () => {
      fakeReposHub([
        repo({ repoId: 'host', reviewPromptUrl: 'https://example.com/prompt.md' }),
        repo({ repoId: 'cart', localOnly: true }),
        repo({ repoId: 'old', enabled: false }),
      ]);
      renderApp('/repos');
      expect(
        within(await table())
          .getAllByRole('columnheader')
          .map((h) => h.textContent),
      ).toEqual(['Repo', 'Branch', 'Brain', 'Review prompt', 'Status', 'Actions']);
      const host = await rowOf('host');
      expect(host.getByText('https://github.com/acme/host.git')).toBeInTheDocument();
      expect(host.getByText('main')).toBeInTheDocument();
      expect(host.getByText('Up to date at version 3')).toBeInTheDocument();
      expect(host.getByText(/commit abcdef1/)).toBeInTheDocument();
      expect(host.getByText('https://example.com/prompt.md')).toBeInTheDocument();
      expect(host.getByText('Enabled')).toBeInTheDocument();
      const cart = await rowOf('cart');
      expect(cart.getByText(/None: the repo review is skipped/)).toBeInTheDocument();
      expect(cart.getByText(/Local only/)).toBeInTheDocument();
      expect((await rowOf('old')).getByText('Disabled')).toBeInTheDocument();
    });

    it.each([
      ['unscanned', null, 'Not scanned yet'],
      ['updating', 2, 'Updating now'],
      ['stale', 2, 'The last update failed, version 2 is still in use'],
      ['stale', null, 'The last update failed'],
    ] as const)('says a %s brain at version %s in words', async (state, version, words) => {
      fakeReposHub([
        repo({ repoId: 'r', brain: { state, version, commitSha: null, updatedAt: null } }),
      ]);
      renderApp('/repos');
      expect((await rowOf('r')).getByText(words)).toBeInTheDocument();
    });

    it.each(['viewer', 'auditor'] as const)(
      'gives a %s no buttons and no Actions column',
      async (role) => {
        server.use(meAs(role));
        fakeReposHub([repo({ repoId: 'host' })]);
        renderApp('/repos');
        await table();
        expect(screen.queryByRole('columnheader', { name: 'Actions' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Add repo' })).not.toBeInTheDocument();
        expect(
          within(await table()).queryByRole('button', { name: /Edit|Scan|Switch/ }),
        ).toBeNull();
      },
    );

    it('says so when no repo is registered', async () => {
      fakeReposHub([]);
      renderApp('/repos');
      expect(await screen.findByRole('heading', { name: 'No Repos Yet' })).toBeInTheDocument();
    });

    it('says so when the hub cannot be read, and tries again', async () => {
      const user = userEvent.setup();
      server.use(http.get('/api/v1/repos', () => error('INTERNAL', 'Database is down', 500)));
      renderApp('/repos');
      expect(await screen.findByText('Database is down')).toBeInTheDocument();
      fakeReposHub([repo({ repoId: 'host' })]);
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await rowOf('host')).toBeDefined();
    });
  });

  describe('searching, sorting and paging are done by the hub', () => {
    const many = Array.from({ length: 12 }, (_, n) =>
      repo({ repoId: `r${String(n + 1).padStart(2, '0')}` }),
    );

    it('asks for 20 a page sorted by repo id, and shows where it is', async () => {
      const hub = fakeReposHub([repo({ repoId: 'a' }), repo({ repoId: 'b' })]);
      renderApp('/repos');
      await table();
      expect(hub.calls.list[0]).toEqual({ limit: '20', sort: 'repoId', order: 'asc' });
      expect(screen.getByText('Showing 1–2 of 2')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    });

    it('goes to the next page with the cursor the hub gave, and back', async () => {
      const user = userEvent.setup();
      const hub = fakeReposHub(many);
      renderApp('/repos');
      await table();
      await user.selectOptions(screen.getByLabelText('Rows per Page'), '10');
      expect(await screen.findByText('Showing 1–10 of 12')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Next' }));
      expect(await screen.findByText('Showing 11–12 of 12')).toBeInTheDocument();
      expect(hub.calls.list.at(-1)).toMatchObject({ limit: '10', cursor: '10' });
      expect(await ids()).toEqual(['r11', 'r12']);
      await user.click(screen.getByRole('button', { name: 'Previous' }));
      expect(await screen.findByText('Showing 1–10 of 12')).toBeInTheDocument();
    });

    it('searches by id or clone URL, and says when nothing matches', async () => {
      const user = userEvent.setup();
      const hub = fakeReposHub([repo({ repoId: 'host' }), repo({ repoId: 'cart' })]);
      renderApp('/repos');
      await table();
      const box = screen.getByRole('searchbox', { name: 'Search Repos' });
      await user.type(box, ' car ');
      expect(await screen.findByText('Showing 1–1 of 1')).toBeInTheDocument();
      expect(hub.calls.list.at(-1)).toMatchObject({ q: 'car' });
      expect(await ids()).toEqual(['cart']);
      await user.clear(box);
      await user.type(box, 'zzz');
      expect(await screen.findByRole('heading', { name: 'No Repos Match' })).toBeInTheDocument();
    });

    it('sorts by a column, flips on a second press, and says so for assistive technology', async () => {
      const user = userEvent.setup();
      const hub = fakeReposHub([
        repo({ repoId: 'a', trackedBranch: 'zeta' }),
        repo({ repoId: 'b', trackedBranch: 'alpha' }),
      ]);
      renderApp('/repos');
      await table();
      const header = (name: string) => screen.getByRole('columnheader', { name });
      expect(header('Repo')).toHaveAttribute('aria-sort', 'ascending');
      await user.click(screen.getByRole('button', { name: 'Branch' }));
      await waitFor(() => {
        expect(header('Branch')).toHaveAttribute('aria-sort', 'ascending');
      });
      expect(hub.calls.list.at(-1)).toMatchObject({ sort: 'trackedBranch', order: 'asc' });
      await waitFor(async () => {
        expect(await ids()).toEqual(['b', 'a']);
      });
      await user.click(screen.getByRole('button', { name: 'Branch' }));
      await waitFor(() => {
        expect(header('Branch')).toHaveAttribute('aria-sort', 'descending');
      });
      expect(hub.calls.list.at(-1)).toMatchObject({ order: 'desc' });
    });

    it('offers no sort on the Brain column, which the hub cannot sort by yet', async () => {
      fakeReposHub([repo({ repoId: 'a' })]);
      renderApp('/repos');
      await table();
      expect(screen.queryByRole('button', { name: 'Brain' })).not.toBeInTheDocument();
    });
  });
});
