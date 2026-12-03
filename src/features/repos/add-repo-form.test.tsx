import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { error, meAs, signedInAdmin } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { fakeReposHub, repo } from '../../test/repos-hub';
import { renderApp } from '../../test/render-app';

type User = ReturnType<typeof userEvent.setup>;

/** Opens the drawer from the page's Add repo button and returns queries inside it. */
const openDrawer = async (user: User) => {
  await screen.findByRole('table', { name: 'Repos' }).catch(() => undefined);
  await user.click(await screen.findByRole('button', { name: 'Add repo' }));
  return within(screen.getByRole('dialog', { name: 'Add Repo' }));
};
const fillRequired = async (user: User, drawer: ReturnType<typeof within>) => {
  await user.type(drawer.getByLabelText('Repo ID'), 'checkout');
  await user.type(drawer.getByLabelText('Clone URL'), ' https://github.com/acme/checkout.git ');
};

describe('adding a repo, in a drawer', () => {
  it.each(['viewer', 'auditor'] as const)('is not offered to a %s', async (role) => {
    server.use(meAs(role));
    fakeReposHub([repo({ repoId: 'host' })]);
    renderApp('/repos');
    await screen.findByRole('table', { name: 'Repos' });
    expect(screen.queryByRole('button', { name: 'Add repo' })).not.toBeInTheDocument();
  });

  it('puts the Add repo button to the right of the search field, above the table', async () => {
    fakeReposHub([repo({ repoId: 'host' })]);
    renderApp('/repos');
    const toolbar = await screen.findByTestId('table-toolbar');
    const search = within(toolbar).getByRole('searchbox', { name: 'Search Repos' });
    const add = within(toolbar).getByRole('button', { name: 'Add repo' });
    expect(toolbar).toHaveClass('flex', 'justify-between', 'items-end');
    expect(search.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const table = await screen.findByRole('table', { name: 'Repos' });
    expect(toolbar.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      within(
        screen.getByRole('heading', { name: 'Repos' }).parentElement as HTMLElement,
      ).queryByRole('button'),
    ).toBeNull();
  });

  it('shows no form until Add repo is pressed, then a drawer from the right with the form', async () => {
    const user = userEvent.setup();
    fakeReposHub([repo({ repoId: 'host' })]);
    renderApp('/repos');
    await screen.findByRole('table', { name: 'Repos' });
    expect(screen.queryByLabelText('Repo ID')).not.toBeInTheDocument();
    const drawer = await openDrawer(user);
    expect(screen.getByRole('dialog', { name: 'Add Repo' })).toHaveClass('right-0');
    expect(drawer.getByLabelText('Repo ID')).toHaveFocus();
  });

  it('has Cancel and Add repo pinned at the bottom right, and Cancel closes it sending nothing', async () => {
    const user = userEvent.setup();
    const hub = fakeReposHub([]);
    renderApp('/repos');
    const drawer = await openDrawer(user);
    const actions = drawer.getByRole('button', { name: 'Add repo' }).parentElement as HTMLElement;
    expect(actions).toHaveClass('sticky', 'bottom-0', 'justify-end');
    expect(Array.from(actions.children).map((b) => b.textContent)).toEqual(['Cancel', 'Add repo']);
    await fillRequired(user, drawer);
    await user.click(drawer.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(hub.calls.add).toHaveLength(0);
  });

  it('closes with its close button and with Escape, sending nothing', async () => {
    const user = userEvent.setup();
    const hub = fakeReposHub([]);
    renderApp('/repos');
    await openDrawer(user);
    await user.click(screen.getByRole('button', { name: 'Close Add Repo' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await openDrawer(user);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(hub.calls.add).toHaveLength(0);
  });

  it('asks for the missing pieces before it sends anything', async () => {
    const user = userEvent.setup();
    const hub = fakeReposHub([]);
    renderApp('/repos');
    const drawer = await openDrawer(user);
    await user.click(drawer.getByRole('button', { name: 'Add repo' }));
    expect(await drawer.findByText(/Use 1 to 100 letters/)).toBeInTheDocument();
    expect(drawer.getByText('Enter the clone URL of the repo.')).toBeInTheDocument();
    expect(hub.calls.add).toHaveLength(0);
  });

  it.each([
    ['an id with a space', 'bad id'],
    ['an id with a slash', 'a/b'],
  ])('refuses %s', async (_label, id) => {
    const user = userEvent.setup();
    const hub = fakeReposHub([]);
    renderApp('/repos');
    const drawer = await openDrawer(user);
    await user.type(drawer.getByLabelText('Repo ID'), id);
    await user.type(drawer.getByLabelText('Clone URL'), 'https://github.com/a/b.git');
    await user.click(drawer.getByRole('button', { name: 'Add repo' }));
    expect(await drawer.findByText(/Use 1 to 100 letters/)).toBeInTheDocument();
    expect(hub.calls.add).toHaveLength(0);
  });

  it('adds a repo with no review prompt, closes, says so, and shows it in the table', async () => {
    const user = userEvent.setup();
    const hub = fakeReposHub([repo({ repoId: 'host' })]);
    renderApp('/repos');
    const drawer = await openDrawer(user);
    await fillRequired(user, drawer);
    expect(drawer.getByText(/Without a prompt the repo review is skipped/)).toBeInTheDocument();
    await user.click(drawer.getByRole('button', { name: 'Add repo' }));
    expect(await screen.findByText(/Added checkout\./)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(hub.calls.add).toEqual([
      { repoId: 'checkout', gitUrl: 'https://github.com/acme/checkout.git', trackedBranch: 'main' },
    ]);
    expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
    expect(await screen.findByText('Not scanned yet')).toBeInTheDocument();
  });

  it('asks for the prompt address when the repo has a review prompt, and sends it', async () => {
    const user = userEvent.setup();
    const hub = fakeReposHub([]);
    renderApp('/repos');
    const drawer = await openDrawer(user);
    await fillRequired(user, drawer);
    await user.clear(drawer.getByLabelText('Tracked Branch'));
    await user.type(drawer.getByLabelText('Tracked Branch'), 'develop');
    await user.click(drawer.getByRole('radio', { name: 'Yes, it has a review prompt' }));
    await user.click(drawer.getByRole('button', { name: 'Add repo' }));
    expect(await drawer.findByText(/Enter an https address/)).toBeInTheDocument();
    expect(hub.calls.add).toHaveLength(0);

    await user.type(drawer.getByLabelText('Review Prompt Address'), 'https://example.com/p.md');
    await user.click(drawer.getByRole('button', { name: 'Add repo' }));
    expect(await screen.findByText(/Added checkout\./)).toBeInTheDocument();
    expect(hub.calls.add[0]).toMatchObject({
      trackedBranch: 'develop',
      reviewPromptUrl: 'https://example.com/p.md',
    });
  });

  it('does not send a prompt address that was typed and then switched to No', async () => {
    const user = userEvent.setup();
    const hub = fakeReposHub([]);
    renderApp('/repos');
    const drawer = await openDrawer(user);
    await fillRequired(user, drawer);
    await user.click(drawer.getByRole('radio', { name: 'Yes, it has a review prompt' }));
    await user.type(drawer.getByLabelText('Review Prompt Address'), 'https://example.com/p.md');
    await user.click(drawer.getByRole('radio', { name: 'No, skip the repo review for now' }));
    await user.click(drawer.getByRole('button', { name: 'Add repo' }));
    expect(await screen.findByText(/Added checkout\./)).toBeInTheDocument();
    expect(hub.calls.add[0]).not.toHaveProperty('reviewPromptUrl');
  });

  it.each([
    ['REPO_EXISTS', 'A repo with this id is already registered', 409],
    ['GIT_URL_REJECTED', 'That host is not allowed', 400],
    ['PROMPT_URL_REJECTED', 'The prompt address is not public', 400],
  ])(
    "keeps the drawer open with the hub's reason, as a failure toast, for %s, and what was typed",
    async (code, message, status) => {
      const user = userEvent.setup();
      fakeReposHub([], 50, { refuse: error(code, message, status) });
      renderApp('/repos');
      const drawer = await openDrawer(user);
      await fillRequired(user, drawer);
      await user.click(drawer.getByRole('button', { name: 'Add repo' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(message);
      expect(screen.queryByText(/^Added \w+\./)).not.toBeInTheDocument();
      expect(drawer.getByLabelText('Repo ID')).toHaveValue('checkout');
    },
  );
});
