import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { error, signedInAdmin } from '../../mocks/handlers';
import { fakeReposHub, notQueued, repo } from '../../test/repos-hub';
import { renderApp } from '../../test/render-app';

const host = repo({ repoId: 'host', reviewPromptUrl: 'https://example.com/prompt.md' });
const rowOf = async (name: string) => {
  const table = await screen.findByRole('table', { name: 'Repos' });
  const rows = within(table).getAllByRole('row').slice(1);
  const found = rows.find((r) => within(r).getAllByRole('cell')[0]?.textContent?.startsWith(name));
  if (found === undefined) throw new Error(`No row for ${name}`);
  return within(found);
};
type User = ReturnType<typeof userEvent.setup>;
/** Opens the Actions menu of the host row and chooses an item. */
const pick = async (user: User, item: string) => {
  const row = await rowOf('host');
  await user.click(row.getByRole('button', { name: 'Actions for host' }));
  await user.click(screen.getByRole('menuitem', { name: item }));
};
const editDrawer = () => within(screen.getByRole('dialog', { name: 'Edit host' }));

describe('changing a repo from the table', () => {
  describe('editing, in a drawer', () => {
    it('opens a drawer with the repo, sends only what changed, closes and says so', async () => {
      const user = userEvent.setup();
      const hub = fakeReposHub([host]);
      renderApp('/repos');
      await pick(user, 'Edit');
      const drawer = editDrawer();
      expect(screen.getByRole('dialog', { name: 'Edit host' })).toHaveClass('right-0');
      const branch = drawer.getByLabelText('Tracked Branch');
      await user.clear(branch);
      await user.type(branch, ' develop ');
      await user.click(drawer.getByRole('checkbox', { name: /Local Only/ }));
      await user.click(drawer.getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByText('Saved host.')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(hub.calls.change).toEqual([
        { repoId: 'host', body: { trackedBranch: 'develop', localOnly: true } },
      ]);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
      const row = await rowOf('host');
      expect(await row.findByText('develop')).toBeInTheDocument();
      expect(row.getByText(/Local only/)).toBeInTheDocument();
    });

    it('says nothing has changed, and sends nothing', async () => {
      const user = userEvent.setup();
      const hub = fakeReposHub([host]);
      renderApp('/repos');
      await pick(user, 'Edit');
      await user.click(editDrawer().getByRole('button', { name: 'Save changes' }));
      expect(await editDrawer().findByText('Nothing has changed.')).toBeInTheDocument();
      expect(hub.calls.change).toHaveLength(0);
    });

    it('removes the review prompt by sending null when the answer becomes No', async () => {
      const user = userEvent.setup();
      const hub = fakeReposHub([host]);
      renderApp('/repos');
      await pick(user, 'Edit');
      await user.click(editDrawer().getByRole('radio', { name: 'No, skip the repo review' }));
      await user.click(editDrawer().getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByText('Saved host.')).toBeInTheDocument();
      expect(hub.calls.change[0]?.body).toEqual({ reviewPromptUrl: null });
      expect(
        await (await rowOf('host')).findByText(/None: the repo review is skipped/),
      ).toBeInTheDocument();
    });

    it('checks the fields before it sends anything', async () => {
      const user = userEvent.setup();
      const hub = fakeReposHub([host]);
      renderApp('/repos');
      await pick(user, 'Edit');
      const url = editDrawer().getByLabelText('Review Prompt Address');
      await user.clear(url);
      await user.type(url, 'http://example.com/p.md');
      await user.click(editDrawer().getByRole('button', { name: 'Save changes' }));
      expect(await editDrawer().findByText(/Enter an https address/)).toBeInTheDocument();
      expect(hub.calls.change).toHaveLength(0);
    });

    it("keeps the drawer open with the hub's reason when it refuses", async () => {
      const user = userEvent.setup();
      fakeReposHub([host], 50, {
        refuseChange: error('GIT_URL_REJECTED', 'That host is not allowed', 400),
      });
      renderApp('/repos');
      await pick(user, 'Edit');
      const url = editDrawer().getByLabelText('Clone URL');
      await user.clear(url);
      await user.type(url, 'https://example.org/a/b.git');
      await user.click(editDrawer().getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('That host is not allowed');
      expect(editDrawer().getByLabelText('Clone URL')).toHaveValue('https://example.org/a/b.git');
    });

    it('has Cancel and Save changes pinned at the bottom right, and Cancel closes it sending nothing', async () => {
      const user = userEvent.setup();
      const hub = fakeReposHub([host]);
      renderApp('/repos');
      await pick(user, 'Edit');
      const actions = editDrawer().getByRole('button', { name: 'Save changes' })
        .parentElement as HTMLElement;
      expect(actions).toHaveClass('sticky', 'bottom-0', 'justify-end');
      expect(Array.from(actions.children).map((b) => b.textContent)).toEqual([
        'Cancel',
        'Save changes',
      ]);
      await user.clear(editDrawer().getByLabelText('Tracked Branch'));
      await user.click(editDrawer().getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(hub.calls.change).toHaveLength(0);
    });

    it('closes with Escape and sends nothing', async () => {
      const user = userEvent.setup();
      const hub = fakeReposHub([host]);
      renderApp('/repos');
      await pick(user, 'Edit');
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(hub.calls.change).toHaveLength(0);
    });
  });

  describe('the Actions menu, disabling and enabling', () => {
    const items = async (user: User) => {
      const row = await rowOf('host');
      await user.click(row.getByRole('button', { name: 'Actions for host' }));
      const menu = within(screen.getByRole('menu', { name: 'Actions for host' }));
      const names = menu.getAllByRole('menuitem').map((i) => i.textContent);
      await user.keyboard('{Escape}');
      return names;
    };

    it('replaces the row buttons with one Actions button holding Edit, Scan now and Disable', async () => {
      const user = userEvent.setup();
      fakeReposHub([host]);
      renderApp('/repos');
      const row = await rowOf('host');
      expect(row.getAllByRole('button')).toHaveLength(1);
      expect(await items(user)).toEqual(['Edit', 'Scan now', 'Disable', 'Delete']);
    });

    it('asks first, and Cancel sends nothing', async () => {
      const user = userEvent.setup();
      const hub = fakeReposHub([host]);
      renderApp('/repos');
      await pick(user, 'Disable');
      const question = screen.getByRole('alertdialog', { name: 'Disable host' });
      expect(question).toHaveTextContent('Its brain is kept');
      await user.click(within(question).getByRole('button', { name: 'Cancel' }));
      expect(hub.calls.change).toHaveLength(0);
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });

    it('disables after the question, with a toast, then enables without one', async () => {
      const user = userEvent.setup();
      const hub = fakeReposHub([host]);
      renderApp('/repos');
      await pick(user, 'Disable');
      await user.click(screen.getByRole('button', { name: 'Yes, disable' }));
      expect(await screen.findByText('host disabled. Its brain is kept.')).toBeInTheDocument();
      expect(await (await rowOf('host')).findByText('Disabled')).toBeInTheDocument();
      // A disabled repo cannot be scanned, so the menu no longer offers it.
      expect(await items(user)).toEqual(['Edit', 'Enable', 'Delete']);
      await pick(user, 'Enable');
      expect(await screen.findByText('host enabled.')).toBeInTheDocument();
      expect(await (await rowOf('host')).findByText('Enabled')).toBeInTheDocument();
      expect(hub.calls.change.map((c) => c.body)).toEqual([{ enabled: false }, { enabled: true }]);
    });
  });

  describe('scanning', () => {
    it('queues a scan of the tracked branch', async () => {
      const user = userEvent.setup();
      const hub = fakeReposHub([host]);
      renderApp('/repos');
      await pick(user, 'Scan now');
      expect(await screen.findByText(/Scan of host queued/)).toBeInTheDocument();
      expect(hub.calls.scan).toEqual([
        { repoId: 'host', body: { type: 'incremental', force: false } },
      ]);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
    });

    it('says a scan of that commit is already running, and offers no second try', async () => {
      const user = userEvent.setup();
      fakeReposHub([host], 50, { scan: notQueued('running') });
      renderApp('/repos');
      await pick(user, 'Scan now');
      expect(await screen.findByText(/already running/)).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Scan it again anyway' }),
      ).not.toBeInTheDocument();
    });

    it('offers to scan again anyway when that commit already succeeded, and then forces it', async () => {
      const user = userEvent.setup();
      const hub = fakeReposHub([host], 50, { scan: notQueued('succeeded') });
      renderApp('/repos');
      await pick(user, 'Scan now');
      expect(
        await screen.findByText(/already scanned and was not scanned again/),
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Scan it again anyway' }));
      await screen.findByText(/already scanned/);
      expect(hub.calls.scan.map((c) => c.body['force'])).toEqual([false, true]);
    });

    it('says a failed scan was not run again', async () => {
      const user = userEvent.setup();
      fakeReposHub([host], 50, { scan: notQueued('dead') });
      renderApp('/repos');
      await pick(user, 'Scan now');
      expect(await screen.findByText(/failed before and was not run again/)).toBeInTheDocument();
    });

    it("shows the hub's reason when the git host cannot be asked", async () => {
      const user = userEvent.setup();
      fakeReposHub([host], 50, {
        scan: () => error('GITHUB_API_UNAVAILABLE', 'The GitHub API is not available', 502),
      });
      renderApp('/repos');
      await pick(user, 'Scan now');
      expect(await screen.findByRole('alert')).toHaveTextContent('The GitHub API is not available');
      expect(screen.queryByText(/queued/)).not.toBeInTheDocument();
    });
  });
});
