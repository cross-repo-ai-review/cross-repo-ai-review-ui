import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '../../mocks/server';
import { error } from '../../mocks/handlers';
import { fakeReposHub, repo } from '../../test/repos-hub';
import { renderApp } from '../../test/render-app';

const host = repo({ repoId: 'host' });
const cart = repo({ repoId: 'cart' });
const waiting = repo({
  repoId: 'old',
  deletedAt: '2026-11-12T10:00:00.000Z',
  purgeAt: '2026-11-27T10:00:00.000Z',
});

const chooseDelete = async (user: ReturnType<typeof userEvent.setup>) => {
  const table = await screen.findByRole('table', { name: 'Repos' });
  const row = within(table)
    .getAllByRole('row')
    .find((r) => within(r).queryByText('host') !== null);
  if (row === undefined) throw new Error('No row for host');
  await user.click(within(row).getByRole('button', { name: 'Actions for host' }));
  const item = screen.getByRole('menuitem', { name: 'Delete' });
  expect(item).toHaveClass('text-danger');
  await user.click(item);
};

describe('deleting a repo', () => {
  it('shows what depends on the repo, deletes it and says where to find it', async () => {
    const user = userEvent.setup();
    const hub = fakeReposHub([host, cart], 50, {
      preview: {
        usedBy: [{ repoId: 'cart', contracts: 2 }],
        openReviews: 1,
        runningScans: 1,
      },
    });
    renderApp('/repos');
    await chooseDelete(user);

    const dialog = within(await screen.findByRole('alertdialog', { name: 'Delete host' }));
    expect(await dialog.findByText(/1 repo uses what host provides/)).toBeInTheDocument();
    expect(dialog.getByText(/cart \(2 contracts\)/)).toBeInTheDocument();
    expect(dialog.getByText(/1 open review stops/)).toBeInTheDocument();
    expect(dialog.getByText(/1 scan is running/)).toBeInTheDocument();
    expect(dialog.getByText(/kept for 15 days/)).toBeInTheDocument();

    await user.click(dialog.getByRole('button', { name: 'Yes, delete' }));
    expect(
      await screen.findByText('host was deleted. You can restore it from Deleted Repos.'),
    ).toBeInTheDocument();
    expect(hub.calls.lifecycle).toEqual([{ step: 'delete', repoId: 'host' }]);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Repos' });
    expect(within(table).queryByText('host')).not.toBeInTheDocument();
    expect(within(table).getByText('cart')).toBeInTheDocument();
  });

  it('says so when nothing depends on the repo', async () => {
    const user = userEvent.setup();
    fakeReposHub([host]);
    renderApp('/repos');
    await chooseDelete(user);
    expect(await screen.findByText('Nothing depends on host.')).toBeInTheDocument();
  });

  it('cannot be confirmed before the hub has said what depends on the repo', async () => {
    const user = userEvent.setup();
    fakeReposHub([host]);
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get('/api/v1/repos/:repoId/deletion-preview', async () => {
        await held;
        return HttpResponse.json({
          repoId: 'host',
          usedBy: [],
          uses: [],
          openReviews: 0,
          queuedScans: 0,
          runningScans: 0,
          keepDays: 15,
        });
      }),
    );
    renderApp('/repos');
    await chooseDelete(user);
    const dialog = within(await screen.findByRole('alertdialog', { name: 'Delete host' }));
    expect(dialog.getByRole('button', { name: 'Yes, delete' })).toBeDisabled();
    release();
    await dialog.findByText('Nothing depends on host.');
    expect(dialog.getByRole('button', { name: 'Yes, delete' })).toBeEnabled();
  });

  it('keeps the repo and shows the hub refusal', async () => {
    const user = userEvent.setup();
    fakeReposHub([host], 50, {
      refuseLifecycle: error('REPO_NOT_FOUND', 'No such repo', 404),
    });
    renderApp('/repos');
    await chooseDelete(user);
    await user.click(await screen.findByRole('button', { name: 'Yes, delete' }));
    expect(await screen.findByText('No such repo')).toBeInTheDocument();
  });

  it('can be cancelled without deleting anything', async () => {
    const user = userEvent.setup();
    const hub = fakeReposHub([host]);
    renderApp('/repos');
    await chooseDelete(user);
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(hub.calls.lifecycle).toEqual([]);
  });
});

describe('deleted repos', () => {
  const openDeleted = async (user: ReturnType<typeof userEvent.setup>) => {
    renderApp('/repos');
    await user.click(await screen.findByRole('button', { name: 'Deleted Repos' }));
    return screen.findByRole('table', { name: 'Deleted repos' });
  };

  it('lists the repos that wait, with when they go', async () => {
    const user = userEvent.setup();
    fakeReposHub([host, waiting]);
    const table = await openDeleted(user);
    expect(within(table).getByText('old')).toBeInTheDocument();
    expect(within(table).queryByText('host')).not.toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Removed for good' })).toBeVisible();
  });

  it('says there are none', async () => {
    const user = userEvent.setup();
    fakeReposHub([host]);
    await openDeleted(user).catch(() => undefined);
    expect(await screen.findByText('No Deleted Repos')).toBeInTheDocument();
  });

  it('restores a repo and says so', async () => {
    const user = userEvent.setup();
    const hub = fakeReposHub([host, waiting]);
    const table = await openDeleted(user);
    await user.click(within(table).getByRole('button', { name: 'Actions for old' }));
    await user.click(screen.getByRole('menuitem', { name: 'Restore' }));
    expect(await screen.findByText(/old is back, with its brain/)).toBeInTheDocument();
    expect(hub.calls.lifecycle).toEqual([{ step: 'restore', repoId: 'old' }]);
    expect(await screen.findByText('No Deleted Repos')).toBeInTheDocument();
  });

  it('removes a repo for good only after a confirmation', async () => {
    const user = userEvent.setup();
    const hub = fakeReposHub([waiting]);
    const table = await openDeleted(user);
    await user.click(within(table).getByRole('button', { name: 'Actions for old' }));
    const item = screen.getByRole('menuitem', { name: 'Remove now' });
    expect(item).toHaveClass('text-danger');
    await user.click(item);
    expect(hub.calls.lifecycle).toEqual([]);
    const dialog = within(screen.getByRole('alertdialog', { name: 'Remove old for Good' }));
    expect(dialog.getByText(/This cannot be undone/)).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Yes, remove it' }));
    expect(await screen.findByText('old was removed for good.')).toBeInTheDocument();
    expect(hub.calls.lifecycle).toEqual([{ step: 'purge', repoId: 'old' }]);
  });

  it('shows the hub refusal, for example a scan that still runs', async () => {
    const user = userEvent.setup();
    fakeReposHub([waiting], 50, {
      refuseLifecycle: error('REPO_BUSY', 'A scan of old is running', 409),
    });
    const table = await openDeleted(user);
    await user.click(within(table).getByRole('button', { name: 'Actions for old' }));
    await user.click(screen.getByRole('menuitem', { name: 'Remove now' }));
    await user.click(await screen.findByRole('button', { name: 'Yes, remove it' }));
    expect(await screen.findByText('A scan of old is running')).toBeInTheDocument();
  });
});
