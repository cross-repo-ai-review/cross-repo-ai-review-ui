import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { error, meAs, signedInAdmin } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { renderApp } from '../../test/render-app';
import { fakeScansHub, scan } from '../../test/scans-hub';

const table = async () => screen.findByRole('table', { name: 'Scans' });
/** The row of one scan, found by the repo it is of and (when a repo has several) its commit. */
const rowOf = async (repo: string, sha = '') => {
  const rows = within(await table())
    .getAllByRole('row')
    .slice(1);
  const found = rows.find((r) => {
    const cells = within(r).getAllByRole('cell');
    return (
      cells[0]?.textContent === repo && (cells[1]?.textContent ?? '').startsWith(sha.slice(0, 7))
    );
  });
  if (found === undefined) throw new Error(`No row for ${repo} ${sha}`);
  return within(found);
};
const repos = async () =>
  within(await table())
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell')[0]?.textContent ?? '');

const SHA_A = 'aaaaaaa1234567890aaaaaaa1234567890aaaaaaa';
const SHA_B = 'bbbbbbb1234567890bbbbbbb1234567890bbbbbbb';
const ok = scan({ repoId: 'host', sha: SHA_A, updatedAt: '2026-11-10T12:00:00.000Z' });
const dead = scan({
  repoId: 'cart',
  sha: SHA_B,
  status: 'dead',
  attempts: 3,
  type: 'incremental',
  error: { code: 'GIT_REPO_TOO_LARGE', message: 'The repo is bigger than the limit' },
  updatedAt: '2026-11-10T11:00:00.000Z',
});
const running = scan({
  repoId: 'catalog',
  status: 'running',
  updatedAt: '2026-11-10T10:00:00.000Z',
});

describe('the Scans screen', () => {
  it.each(['viewer', 'auditor', 'admin'] as const)(
    'is in the navigation for a %s, and opens the screen',
    async (role) => {
      const user = userEvent.setup();
      server.use(meAs(role));
      fakeScansHub([ok]);
      renderApp('/');
      const nav = await screen.findByRole('navigation', { name: 'Main' });
      await user.click(within(nav).getByRole('link', { name: 'Scans' }));
      expect(await screen.findByRole('heading', { name: 'Scans' })).toBeInTheDocument();
      expect(await rowOf('host')).toBeDefined();
    },
  );

  describe('the table', () => {
    it('shows each scan with its commit, type, state in words, attempts, error and update time', async () => {
      fakeScansHub([ok, dead, running]);
      renderApp('/scans');
      expect(
        within(await table())
          .getAllByRole('columnheader')
          .map((h) => h.textContent),
      ).toEqual(['Repo', 'Commit', 'Type', 'Status', 'Attempts', 'Error', 'Updated', 'Actions']);
      const d = await rowOf('cart');
      expect(d.getByText('bbbbbbb')).toHaveAttribute('title', SHA_B);
      expect(d.getByText('Incremental')).toBeInTheDocument();
      expect(d.getByText('Failed, needs attention')).toBeInTheDocument();
      expect(d.getByText('3')).toBeInTheDocument();
      expect(d.getByText('GIT_REPO_TOO_LARGE')).toBeInTheDocument();
      expect(d.getByText('The repo is bigger than the limit')).toBeInTheDocument();
      const h = await rowOf('host');
      expect(h.getByText('Succeeded')).toBeInTheDocument();
      expect(h.getByText('Full')).toBeInTheDocument();
      expect(h.getByText('None')).toBeInTheDocument();
      expect((await rowOf('catalog')).getByText('Running')).toBeInTheDocument();
    });

    it('links each repo to its page', async () => {
      fakeScansHub([ok]);
      renderApp('/scans');
      expect((await rowOf('host')).getByRole('link', { name: 'host' })).toHaveAttribute(
        'href',
        '/repos/host',
      );
    });

    it('says so when there are no scans, and when none matches', async () => {
      const user = userEvent.setup();
      fakeScansHub([]);
      renderApp('/scans');
      expect(await screen.findByRole('heading', { name: 'No Scans Yet' })).toBeInTheDocument();
      await user.type(screen.getByRole('searchbox'), 'zzz');
      expect(await screen.findByRole('heading', { name: 'No Scans Match' })).toBeInTheDocument();
    });

    it('says so when the hub cannot be read, and tries again', async () => {
      const user = userEvent.setup();
      server.use(http.get('/api/v1/scans', () => error('INTERNAL', 'Database is down', 500)));
      renderApp('/scans');
      expect(await screen.findByText('Database is down')).toBeInTheDocument();
      fakeScansHub([ok]);
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await rowOf('host')).toBeDefined();
    });
  });

  describe('searching, filtering, sorting and paging are done by the hub', () => {
    it('asks for the newest change first, 20 a page, and says where it is', async () => {
      const hub = fakeScansHub([ok, dead, running]);
      renderApp('/scans');
      await table();
      expect(hub.calls.list[0]).toEqual({ limit: '20', sort: 'updatedAt', order: 'desc' });
      expect(screen.getByRole('columnheader', { name: 'Updated' })).toHaveAttribute(
        'aria-sort',
        'descending',
      );
      expect(screen.getByText('Showing 1–3 of 3')).toBeInTheDocument();
      expect(await repos()).toEqual(['host', 'cart', 'catalog']);
    });

    it('searches by repo or commit', async () => {
      const user = userEvent.setup();
      const hub = fakeScansHub([ok, dead, running]);
      renderApp('/scans');
      await table();
      await user.type(screen.getByRole('searchbox', { name: 'Search Scans' }), ' bbbb ');
      expect(await screen.findByText('Showing 1–1 of 1')).toBeInTheDocument();
      expect(hub.calls.list.at(-1)).toMatchObject({ q: 'bbbb' });
      expect(await repos()).toEqual(['cart']);
    });

    it('starts with the search from the address, when reached from a repo page', async () => {
      const hub = fakeScansHub([ok, dead, running]);
      renderApp('/scans?q=cart');
      await screen.findByText('Showing 1–1 of 1');
      expect(hub.calls.list[0]).toMatchObject({ q: 'cart' });
      expect(screen.getByRole('searchbox')).toHaveValue('cart');
    });

    it('filters by status, with the states in words, and starts again at the first page', async () => {
      const user = userEvent.setup();
      const hub = fakeScansHub([ok, dead, running]);
      renderApp('/scans');
      await table();
      expect(
        within(screen.getByLabelText('Status'))
          .getAllByRole('option')
          .map((o) => o.textContent),
      ).toEqual(['All', 'Queued', 'Running', 'Succeeded', 'Failed, needs attention']);
      await user.selectOptions(screen.getByLabelText('Status'), 'dead');
      expect(await screen.findByText('Showing 1–1 of 1')).toBeInTheDocument();
      expect(hub.calls.list.at(-1)).toMatchObject({ status: 'dead' });
      expect(await repos()).toEqual(['cart']);
      await user.selectOptions(screen.getByLabelText('Status'), '');
      expect(await screen.findByText('Showing 1–3 of 3')).toBeInTheDocument();
      // The unfiltered first page was already read, so it comes from the cache.
      expect(await repos()).toEqual(['host', 'cart', 'catalog']);
    });

    it('sorts by a column and flips on a second press', async () => {
      const user = userEvent.setup();
      const hub = fakeScansHub([ok, dead, running]);
      renderApp('/scans');
      await table();
      await user.click(screen.getByRole('button', { name: 'Repo' }));
      await waitFor(() => {
        expect(screen.getByRole('columnheader', { name: 'Repo' })).toHaveAttribute(
          'aria-sort',
          'ascending',
        );
      });
      expect(hub.calls.list.at(-1)).toMatchObject({ sort: 'repoId', order: 'asc' });
      await waitFor(async () => {
        expect(await repos()).toEqual(['cart', 'catalog', 'host']);
      });
      await user.click(screen.getByRole('button', { name: 'Repo' }));
      await waitFor(() => {
        expect(hub.calls.list.at(-1)).toMatchObject({ sort: 'repoId', order: 'desc' });
      });
      expect(screen.queryByRole('button', { name: 'Commit' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Error' })).not.toBeInTheDocument();
    });

    it('goes to the next page with the cursor the hub gave, and back', async () => {
      const user = userEvent.setup();
      const many = Array.from({ length: 12 }, (_, n) =>
        scan({
          repoId: `r${String(n + 1).padStart(2, '0')}`,
          updatedAt: `2026-11-10T10:${String(59 - n).padStart(2, '0')}:00.000Z`,
        }),
      );
      const hub = fakeScansHub(many);
      renderApp('/scans');
      await table();
      await user.selectOptions(screen.getByLabelText('Rows per Page'), '10');
      expect(await screen.findByText('Showing 1–10 of 12')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Next' }));
      expect(await screen.findByText('Showing 11–12 of 12')).toBeInTheDocument();
      expect(hub.calls.list.at(-1)).toMatchObject({ limit: '10', cursor: '10' });
      await user.click(screen.getByRole('button', { name: 'Previous' }));
      expect(await screen.findByText('Showing 1–10 of 12')).toBeInTheDocument();
    });
  });

  describe('live updates', () => {
    const SCAN_MS = 3_000;

    it('shows a loader next to Running, and updates the row by itself when the scan finishes', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const scans = [scan({ repoId: 'host', sha: SHA_A, status: 'running' })];
        const hub = fakeScansHub(scans);
        renderApp('/scans');
        const row = await rowOf('host');
        expect(row.getByText('Running')).toBeInTheDocument();
        expect(row.getByTestId('spinner')).toBeInTheDocument();
        const before = hub.calls.list.length;
        scans[0] = scan({ repoId: 'host', sha: SHA_A, status: 'succeeded' });
        await vi.advanceTimersByTimeAsync(SCAN_MS + 500);
        await waitFor(async () => {
          const done = await rowOf('host');
          expect(done.getByText('Succeeded')).toBeInTheDocument();
          expect(done.queryByTestId('spinner')).not.toBeInTheDocument();
        });
        expect(hub.calls.list.length).toBeGreaterThan(before);
      } finally {
        vi.useRealTimers();
      }
    });

    it('keeps asking while a scan waits in the queue, with no loader until it runs', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const scans = [scan({ repoId: 'host', sha: SHA_A, status: 'queued' })];
        const hub = fakeScansHub(scans);
        renderApp('/scans');
        const row = await rowOf('host');
        expect(row.getByText('Queued')).toBeInTheDocument();
        expect(row.queryByTestId('spinner')).not.toBeInTheDocument();
        const before = hub.calls.list.length;
        scans[0] = scan({ repoId: 'host', sha: SHA_A, status: 'running' });
        await vi.advanceTimersByTimeAsync(SCAN_MS + 500);
        await waitFor(async () => {
          expect((await rowOf('host')).getByTestId('spinner')).toBeInTheDocument();
        });
        expect(hub.calls.list.length).toBeGreaterThan(before);
      } finally {
        vi.useRealTimers();
      }
    });

    it('stops asking when no scan on the page is waiting or running', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const hub = fakeScansHub([ok, dead]);
        renderApp('/scans');
        await table();
        const before = hub.calls.list.length;
        await vi.advanceTimersByTimeAsync(SCAN_MS * 4);
        expect(hub.calls.list.length).toBe(before);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('the Actions menu', () => {
    const menuOf = async (user: ReturnType<typeof userEvent.setup>, repo: string, sha: string) => {
      const row = await rowOf(repo, sha);
      await user.click(
        row.getByRole('button', { name: `Actions for the scan of ${repo} at ${sha.slice(0, 7)}` }),
      );
      return within(screen.getByRole('menu'));
    };

    it('offers Retry for a failed scan and View repo, to an admin', async () => {
      const user = userEvent.setup();
      fakeScansHub([ok, dead]);
      renderApp('/scans');
      const menu = await menuOf(user, 'cart', SHA_B);
      expect(menu.getAllByRole('menuitem').map((i) => i.textContent)).toEqual([
        'Retry',
        'View repo',
      ]);
    });

    it('offers Scan again for a scan that succeeded, and only View repo for one still running', async () => {
      const user = userEvent.setup();
      fakeScansHub([ok, running]);
      renderApp('/scans');
      expect(
        (await menuOf(user, 'host', SHA_A)).getAllByRole('menuitem').map((i) => i.textContent),
      ).toEqual(['Scan again', 'View repo']);
      await user.keyboard('{Escape}');
      // A single action is a button in the row, not a menu with one item.
      const catalog = await rowOf('catalog');
      expect(catalog.queryByRole('button', { name: /Actions/ })).not.toBeInTheDocument();
      expect(catalog.getByRole('button', { name: /View repo, the scan of catalog/ })).toBeVisible();
    });

    it.each(['viewer', 'auditor'] as const)(
      'offers a %s only View repo, as a button in the row and not a menu',
      async (role) => {
        const user = userEvent.setup();
        server.use(meAs(role));
        fakeScansHub([dead]);
        renderApp('/scans');
        const row = await rowOf('cart', SHA_B);
        expect(row.queryByRole('button', { name: /Actions/ })).not.toBeInTheDocument();
        await user.click(row.getByRole('button', { name: /View repo, the scan of cart/ }));
        expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      },
    );

    it('retries the same commit and type with force, with the CSRF token, and says so in a toast', async () => {
      const user = userEvent.setup();
      const hub = fakeScansHub([ok, dead]);
      renderApp('/scans');
      await user.click(
        await (await menuOf(user, 'cart', SHA_B)).findByRole('menuitem', { name: 'Retry' }),
      );
      expect(await screen.findByText('Scan of cart at bbbbbbb queued again.')).toBeInTheDocument();
      expect(hub.calls.retry).toEqual([
        { repoId: 'cart', body: { sha: SHA_B, type: 'incremental', force: true } },
      ]);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
    });

    it('disables the row Actions button and shows a loader until the retry is answered', async () => {
      const user = userEvent.setup();
      fakeScansHub([ok, dead]);
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      server.use(
        http.post('/api/v1/repos/:repoId/scans', async () => {
          await gate;
          return HttpResponse.json({ accepted: true, scan: dead }, { status: 202 });
        }),
      );
      renderApp('/scans');
      await user.click(
        await (await menuOf(user, 'cart', SHA_B)).findByRole('menuitem', { name: 'Retry' }),
      );
      const trigger = await screen.findByRole('button', { name: /Actions for the scan of cart/ });
      await waitFor(() => {
        expect(trigger).toBeDisabled();
      });
      expect(trigger.querySelector('[data-testid="spinner"]')).not.toBeNull();
      release();
      expect(await screen.findByText('Scan of cart at bbbbbbb queued again.')).toBeInTheDocument();
      await waitFor(() => {
        expect(trigger).toBeEnabled();
      });
    });

    it("shows the hub's reason as a failure toast when a retry is refused", async () => {
      const user = userEvent.setup();
      fakeScansHub([dead], { retry: () => error('REPO_DISABLED', 'The repo is disabled', 409) });
      renderApp('/scans');
      await user.click(
        await (await menuOf(user, 'cart', SHA_B)).findByRole('menuitem', { name: 'Retry' }),
      );
      const toast = await screen.findByRole('alert');
      expect(toast).toHaveTextContent('The repo is disabled');
      expect(toast).toHaveAttribute('data-kind', 'error');
    });

    it('opens the repo page from View repo', async () => {
      const user = userEvent.setup();
      fakeScansHub([dead], { repo: null });
      renderApp('/scans');
      await user.click(
        await (await menuOf(user, 'cart', SHA_B)).findByRole('menuitem', { name: 'View repo' }),
      );
      expect(await screen.findByRole('heading', { name: 'Brain Status' })).toBeInTheDocument();
    });
  });
});
