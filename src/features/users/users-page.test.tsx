import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { error, meAs, signedInAdmin } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { openFromSettings } from '../../test/settings-nav';
import { renderApp } from '../../test/render-app';
import { ada, fakeUsersHub, user } from '../../test/users-hub';

const grace = user({ username: 'grace@example.com', name: 'Grace Hopper', role: 'auditor' });
const sam = user({
  username: 'sam@example.com',
  mustChangePassword: true,
  tempPasswordExpiresAt: '2026-11-13T10:00:00.000Z',
});
const off = user({ username: 'off@example.com', enabled: false });
const defaultAdmin = user({ username: 'admin', role: 'admin' });

const table = async () => screen.findByRole('table', { name: 'People' });
/** The table row of one person, found by what their Name or Email cell starts with. */
const rowOf = async (name: string) => {
  const rows = within(await table())
    .getAllByRole('row')
    .slice(1);
  const found = rows.find((r) =>
    within(r)
      .getAllByRole('cell')
      .slice(0, 2)
      .some((cell) => cell.textContent?.startsWith(name)),
  );
  if (found === undefined) throw new Error(`No row for ${name}`);
  return within(found);
};
const names = async () =>
  within(await table())
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell')[1]?.textContent ?? '');

describe('the People screen', () => {
  describe('who sees it', () => {
    it('is in the navigation for an admin, and opens the screen', async () => {
      const user_ = userEvent.setup();
      fakeUsersHub();
      renderApp('/');
      await openFromSettings(user_, 'People');
      expect(await screen.findByRole('heading', { name: 'People' })).toBeInTheDocument();
    });

    it.each(['viewer', 'auditor'] as const)(
      'is not offered to a %s, nor opened by address',
      async (role) => {
        server.use(meAs(role));
        renderApp('/users');
        expect(
          await screen.findByRole('heading', { name: 'You Do Not Have Access to This Page' }),
        ).toBeInTheDocument();
        expect(
          within(screen.getByRole('navigation', { name: 'Main' })).queryByRole('link', {
            name: 'People',
          }),
        ).not.toBeInTheDocument();
      },
    );
  });

  describe('the table', () => {
    it('lists each account with its role, state in words, last login and date added', async () => {
      fakeUsersHub([ada, grace, sam, off]);
      renderApp('/users');
      expect(
        within(await table())
          .getAllByRole('columnheader')
          .map((h) => h.textContent),
      ).toEqual(['Name', 'Email', 'Status', 'Role', 'Last login', 'Added', 'Actions']);
      const g = await rowOf('Grace Hopper');
      expect(g.getByText('Active')).toBeInTheDocument();
      expect(g.getByText('grace@example.com')).toBeInTheDocument();
      expect(g.getByText('Never')).toBeInTheDocument();
      expect(
        (await rowOf('sam@example.com')).getByText(
          `Temporary Password expires ${new Date('2026-11-13T10:00:00.000Z').toLocaleString()}`,
        ),
      ).toBeInTheDocument();
      expect(
        (await rowOf('off@example.com')).getByText(/Disabled: cannot log in/),
      ).toBeInTheDocument();
      const added = (await rowOf('Ada Admin')).getAllByRole('cell')[5]?.querySelector('time');
      expect(added).toHaveAttribute('datetime', '2026-11-01T10:00:00.000Z');
    });

    it('puts the name and the email in their own columns, and says when there is no name', async () => {
      const noEmail = { ...defaultAdmin };
      delete noEmail.email;
      fakeUsersHub([ada, grace, sam, noEmail]);
      renderApp('/users');
      const g = (await rowOf('Grace Hopper')).getAllByRole('cell');
      expect([g[0]?.textContent, g[1]?.textContent]).toEqual(['Grace Hopper', 'grace@example.com']);
      const s = (await rowOf('sam@example.com')).getAllByRole('cell');
      expect([s[0]?.textContent, s[1]?.textContent]).toEqual(['No name', 'sam@example.com']);
      // The default admin has no address, so its login name takes the Email column.
      const a = (await rowOf('admin')).getAllByRole('cell');
      expect([a[0]?.textContent, a[1]?.textContent]).toEqual(['No name', 'admin']);
    });

    it('sorts by name from the Name column and by address from the Email column', async () => {
      const user_ = userEvent.setup();
      const hub = fakeUsersHub([ada, grace]);
      renderApp('/users');
      await table();
      await user_.click(screen.getByRole('button', { name: 'Name' }));
      await waitFor(() => {
        expect(hub.calls.list.at(-1)).toMatchObject({ sort: 'name', order: 'asc' });
      });
      // The first page sorted by address was already read, so it comes from the cache.
      await user_.click(screen.getByRole('button', { name: 'Email' }));
      await waitFor(() => {
        expect(screen.getByRole('columnheader', { name: 'Email' })).toHaveAttribute(
          'aria-sort',
          'ascending',
        );
      });
      expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute(
        'aria-sort',
        'none',
      );
    });

    it('marks your own account and offers no change to it', async () => {
      fakeUsersHub([ada, grace]);
      renderApp('/users');
      const own = await rowOf('Ada Admin');
      expect(own.getByText('(you)')).toBeInTheDocument();
      expect(own.queryByRole('button')).not.toBeInTheDocument();
      expect(own.queryByRole('combobox')).not.toBeInTheDocument();
    });

    it('says so when the hub cannot be read, and tries again', async () => {
      const user_ = userEvent.setup();
      fakeUsersHub([ada]);
      server.use(http.get('/api/v1/users', () => error('INTERNAL', 'Database is down', 500)));
      renderApp('/users');
      expect(await screen.findByText('Database is down')).toBeInTheDocument();
      fakeUsersHub([ada, grace]);
      await user_.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await table()).toBeInTheDocument();
    });
  });

  describe('searching, sorting and paging are done by the hub', () => {
    const many = Array.from({ length: 12 }, (_, n) =>
      user({ username: `u${String(n + 1).padStart(2, '0')}@example.com` }),
    );
    const everyone = [ada, ...many];

    it('asks for 20 a page, sorted by person, and shows where it is', async () => {
      const hub = fakeUsersHub([ada, grace, sam]);
      renderApp('/users');
      await table();
      expect(hub.calls.list[0]).toEqual({ limit: '20', sort: 'username', order: 'asc' });
      expect(screen.getByText('Showing 1–3 of 3')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    });

    it('goes to the next page with the cursor the hub gave, and back along it', async () => {
      const user_ = userEvent.setup();
      const hub = fakeUsersHub(everyone);
      renderApp('/users');
      await table();
      await user_.selectOptions(screen.getByLabelText('Rows per Page'), '10');
      expect(await screen.findByText('Showing 1–10 of 13')).toBeInTheDocument();
      expect(hub.calls.list.at(-1)).toMatchObject({ limit: '10' });
      expect(hub.calls.list.at(-1)).not.toHaveProperty('cursor');

      await user_.click(screen.getByRole('button', { name: 'Next' }));
      expect(await screen.findByText('Showing 11–13 of 13')).toBeInTheDocument();
      expect(hub.calls.list.at(-1)).toMatchObject({ limit: '10', cursor: '10' });
      expect(await names()).toHaveLength(3);
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();

      await user_.click(screen.getByRole('button', { name: 'Previous' }));
      expect(await screen.findByText('Showing 1–10 of 13')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    });

    it('searches by what is typed, and shows how many match', async () => {
      const user_ = userEvent.setup();
      const hub = fakeUsersHub([ada, grace, sam]);
      renderApp('/users');
      await table();
      await user_.type(screen.getByRole('searchbox', { name: 'Search People' }), ' gra ');
      expect(await screen.findByText('Showing 1–1 of 1')).toBeInTheDocument();
      expect(hub.calls.list.at(-1)).toMatchObject({ q: 'gra' });
      expect(await names()).toEqual(['grace@example.com']);
    });

    it('says nobody matches, and comes back when the search is cleared', async () => {
      const user_ = userEvent.setup();
      fakeUsersHub([ada, grace]);
      renderApp('/users');
      await table();
      const box = screen.getByRole('searchbox');
      await user_.type(box, 'zzz');
      expect(await screen.findByRole('heading', { name: 'Nobody Matches' })).toBeInTheDocument();
      expect(screen.getByText(/“zzz”/)).toBeInTheDocument();
      await user_.clear(box);
      expect(await table()).toBeInTheDocument();
    });

    it('starts again at the first page when the search changes', async () => {
      const user_ = userEvent.setup();
      const hub = fakeUsersHub(everyone);
      renderApp('/users');
      await table();
      await user_.selectOptions(screen.getByLabelText('Rows per Page'), '10');
      await user_.click(await screen.findByRole('button', { name: 'Next' }));
      await screen.findByText('Showing 11–13 of 13');
      await user_.type(screen.getByRole('searchbox'), 'u0');
      expect(await screen.findByText('Showing 1–9 of 9')).toBeInTheDocument();
      expect(hub.calls.list.at(-1)).toMatchObject({ q: 'u0' });
      expect(hub.calls.list.at(-1)).not.toHaveProperty('cursor');
    });

    it('sorts by a column, flips on a second press, and says so for assistive technology', async () => {
      const user_ = userEvent.setup();
      const hub = fakeUsersHub([ada, grace, sam]);
      renderApp('/users');
      await table();
      const header = (name: string) => screen.getByRole('columnheader', { name });
      expect(header('Email')).toHaveAttribute('aria-sort', 'ascending');
      expect(header('Role')).toHaveAttribute('aria-sort', 'none');

      await user_.click(screen.getByRole('button', { name: 'Role' }));
      await waitFor(() => {
        expect(header('Role')).toHaveAttribute('aria-sort', 'ascending');
      });
      expect(hub.calls.list.at(-1)).toMatchObject({ sort: 'role', order: 'asc' });
      expect(header('Email')).toHaveAttribute('aria-sort', 'none');
      expect(await names()).toEqual(['ada@example.com', 'grace@example.com', 'sam@example.com']);

      await user_.click(screen.getByRole('button', { name: 'Role' }));
      await waitFor(() => {
        expect(header('Role')).toHaveAttribute('aria-sort', 'descending');
      });
      expect(hub.calls.list.at(-1)).toMatchObject({ sort: 'role', order: 'desc' });
      expect((await names())[0]).toBe('sam@example.com');
    });

    it('offers no sort on the Actions column', async () => {
      fakeUsersHub([ada]);
      renderApp('/users');
      await table();
      expect(screen.queryByRole('button', { name: 'Actions' })).not.toBeInTheDocument();
    });
  });

  describe('adding a person, in a drawer', () => {
    it('puts the Add person button to the right of the search field, above the table', async () => {
      fakeUsersHub();
      renderApp('/users');
      const toolbar = await screen.findByTestId('table-toolbar');
      const search = within(toolbar).getByRole('searchbox', { name: 'Search People' });
      const add = within(toolbar).getByRole('button', { name: 'Add person' });
      expect(toolbar).toHaveClass('flex', 'justify-between', 'items-end');
      expect(search.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(
        toolbar.compareDocumentPosition(await table()) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      // Not in the heading block any more.
      expect(
        within(
          screen.getByRole('heading', { name: 'People' }).parentElement as HTMLElement,
        ).queryByRole('button'),
      ).toBeNull();
    });

    const openDrawer = async (user_: ReturnType<typeof userEvent.setup>) => {
      const add = await screen.findByRole('button', { name: 'Add person' });
      await waitFor(() => expect(add).toBeEnabled());
      await user_.click(add);
      return screen.getByRole('dialog', { name: 'Add Person' });
    };

    it('shows no form until Add person is pressed, then a drawer with the form', async () => {
      const user_ = userEvent.setup();
      fakeUsersHub();
      renderApp('/users');
      await table();
      expect(screen.queryByLabelText('Email Address')).not.toBeInTheDocument();
      const drawer = await openDrawer(user_);
      expect(drawer).toHaveClass('right-0');
      expect(within(drawer).getByLabelText('Email Address')).toHaveFocus();
    });

    it('has Cancel and Add person pinned at the bottom right, and Cancel closes it sending nothing', async () => {
      const user_ = userEvent.setup();
      const hub = fakeUsersHub();
      renderApp('/users');
      await table();
      const drawer = within(await openDrawer(user_));
      const actions = drawer.getByRole('button', { name: 'Add person' })
        .parentElement as HTMLElement;
      expect(actions).toHaveClass('sticky', 'bottom-0', 'justify-end');
      expect(Array.from(actions.children).map((b) => b.textContent)).toEqual([
        'Cancel',
        'Add person',
      ]);
      await user_.type(drawer.getByLabelText('Email Address'), 'a@example.com');
      await user_.click(drawer.getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(hub.calls.add).toHaveLength(0);
    });

    it('closes with its close button and with Escape, sending nothing', async () => {
      const user_ = userEvent.setup();
      const hub = fakeUsersHub();
      renderApp('/users');
      await table();
      await openDrawer(user_);
      await user_.click(screen.getByRole('button', { name: 'Close Add Person' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await openDrawer(user_);
      await user_.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(hub.calls.add).toHaveLength(0);
    });

    it('asks for an email address before it sends anything', async () => {
      const user_ = userEvent.setup();
      const hub = fakeUsersHub();
      renderApp('/users');
      await table();
      const drawer = within(await openDrawer(user_));
      await user_.click(drawer.getByRole('button', { name: 'Add person' }));
      expect(
        await screen.findByText('Enter the email address of the person to add.'),
      ).toBeInTheDocument();
      expect(hub.calls.add).toHaveLength(0);
    });

    it('adds them with the chosen role, closes, says so, and shows them in the table', async () => {
      const user_ = userEvent.setup();
      const hub = fakeUsersHub();
      renderApp('/users');
      await table();
      const drawer = within(await openDrawer(user_));
      await user_.type(drawer.getByLabelText('Email Address'), ' new@example.com ');
      await user_.type(drawer.getByLabelText('Name'), 'Nia New');
      await user_.selectOptions(drawer.getByLabelText('Role'), 'auditor');
      await user_.click(drawer.getByRole('button', { name: 'Add person' }));
      expect(await screen.findByText(/Added new@example.com/)).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(hub.calls.add).toEqual([
        { email: 'new@example.com', role: 'auditor', name: 'Nia New' },
      ]);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
      expect(await screen.findByText('Nia New')).toBeInTheDocument();
    });

    it('points to the Email page, from the failure toast, when email is not set up', async () => {
      const user_ = userEvent.setup();
      fakeUsersHub([ada], {
        refuse: { add: error('EMAIL_NOT_CONFIGURED', 'Set up email before adding people', 409) },
      });
      renderApp('/users');
      await table();
      const drawer = within(await openDrawer(user_));
      await user_.type(drawer.getByLabelText('Email Address'), 'a@example.com');
      await user_.click(drawer.getByRole('button', { name: 'Add person' }));
      expect(await screen.findByText(/Set up email before adding people/)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Set up email' })).toHaveAttribute(
        'href',
        '/settings/email',
      );
    });

    it("keeps the drawer open with the hub's reason when the address already has an account", async () => {
      const user_ = userEvent.setup();
      fakeUsersHub([ada], {
        refuse: { add: error('USER_EXISTS', 'That address already has an account', 409) },
      });
      renderApp('/users');
      await table();
      const drawer = within(await openDrawer(user_));
      await user_.type(drawer.getByLabelText('Email Address'), 'a@example.com');
      await user_.click(drawer.getByRole('button', { name: 'Add person' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'That address already has an account',
      );
      expect(screen.getByRole('dialog', { name: 'Add Person' })).toBeInTheDocument();
      expect(screen.queryByText(/^Added \S+@/)).not.toBeInTheDocument();
    });
  });

  describe('the Actions menu', () => {
    const menuOf = async (user_: ReturnType<typeof userEvent.setup>, who: string, label = who) => {
      const row = await rowOf(who);
      await user_.click(row.getByRole('button', { name: `Actions for ${label}` }));
      return within(screen.getByRole('menu', { name: `Actions for ${label}` }));
    };

    it('replaces the buttons and the role menu in the row with one Actions button', async () => {
      fakeUsersHub([ada, grace]);
      renderApp('/users');
      const row = await rowOf('Grace Hopper');
      expect(row.getByRole('button', { name: 'Actions for Grace Hopper' })).toHaveTextContent(
        'Actions',
      );
      expect(row.queryByRole('combobox')).not.toBeInTheDocument();
      expect(row.getAllByRole('button')).toHaveLength(1);
      expect(row.getByText('Auditor')).toBeInTheDocument();
    });

    it('offers Edit, Reset password, Disable and, below a line, Delete for an active person', async () => {
      const user_ = userEvent.setup();
      fakeUsersHub([ada, grace]);
      renderApp('/users');
      const menu = await menuOf(user_, 'Grace Hopper');
      expect(menu.getAllByRole('menuitem').map((i) => i.textContent)).toEqual([
        'Edit',
        'Reset password',
        'Disable',
        'Delete',
      ]);
      expect(menu.getByRole('menuitem', { name: 'Delete' })).toHaveClass('text-danger');
    });

    it('offers Edit, Enable and Delete for a disabled person, with no Reset password', async () => {
      const user_ = userEvent.setup();
      fakeUsersHub([ada, off]);
      renderApp('/users');
      const menu = await menuOf(user_, 'off@example.com');
      expect(menu.getAllByRole('menuitem').map((i) => i.textContent)).toEqual([
        'Edit',
        'Enable',
        'Delete',
      ]);
    });

    it('offers no Reset password to an account with no email address', async () => {
      const user_ = userEvent.setup();
      const noEmail = { ...defaultAdmin };
      delete noEmail.email;
      fakeUsersHub([ada, noEmail]);
      renderApp('/users');
      const menu = await menuOf(user_, 'admin');
      expect(menu.queryByRole('menuitem', { name: 'Reset password' })).not.toBeInTheDocument();
    });
  });

  describe('editing a person, in a drawer', () => {
    const openEdit = async (user_: ReturnType<typeof userEvent.setup>) => {
      const row = await rowOf('Grace Hopper');
      await user_.click(row.getByRole('button', { name: 'Actions for Grace Hopper' }));
      await user_.click(screen.getByRole('menuitem', { name: 'Edit' }));
      return within(screen.getByRole('dialog', { name: 'Edit Person' }));
    };

    it('opens a drawer with the person and their role, and a Submit button at the bottom right', async () => {
      const user_ = userEvent.setup();
      fakeUsersHub([ada, grace]);
      renderApp('/users');
      const drawer = await openEdit(user_);
      expect(screen.getByRole('dialog', { name: 'Edit Person' })).toHaveClass('right-0');
      expect(drawer.getByText('Grace Hopper')).toBeInTheDocument();
      expect(drawer.getByLabelText('Role')).toHaveValue('auditor');
      const actions = drawer.getByRole('button', { name: 'Submit' }).parentElement as HTMLElement;
      expect(actions).toHaveClass('sticky', 'bottom-0', 'justify-end');
      expect(Array.from(actions.children).map((b) => b.textContent)).toEqual(['Cancel', 'Submit']);
    });

    it('changes nothing until Submit, then applies the role, closes and says so', async () => {
      const user_ = userEvent.setup();
      const hub = fakeUsersHub([ada, grace]);
      renderApp('/users');
      const drawer = await openEdit(user_);
      await user_.selectOptions(drawer.getByLabelText('Role'), 'admin');
      expect(hub.calls.change).toHaveLength(0);
      await user_.click(drawer.getByRole('button', { name: 'Submit' }));
      expect(
        await screen.findByText('Role of Grace Hopper changed. Their sessions ended.'),
      ).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(hub.calls.change).toEqual([{ id: grace.id, body: { role: 'admin' } }]);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
      expect((await rowOf('Grace Hopper')).getByText('Admin')).toBeInTheDocument();
    });

    it('asks for a different role when it is the same, and sends nothing', async () => {
      const user_ = userEvent.setup();
      const hub = fakeUsersHub([ada, grace]);
      renderApp('/users');
      const drawer = await openEdit(user_);
      await user_.click(drawer.getByRole('button', { name: 'Submit' }));
      expect(await drawer.findByText(/already their role/)).toBeInTheDocument();
      expect(hub.calls.change).toHaveLength(0);
    });

    it('closes with Cancel and sends nothing', async () => {
      const user_ = userEvent.setup();
      const hub = fakeUsersHub([ada, grace]);
      renderApp('/users');
      const drawer = await openEdit(user_);
      await user_.selectOptions(drawer.getByLabelText('Role'), 'viewer');
      await user_.click(drawer.getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(hub.calls.change).toHaveLength(0);
    });

    it('keeps the drawer open and shows the hub refusing to remove the last admin as a failure toast', async () => {
      const user_ = userEvent.setup();
      fakeUsersHub([ada, defaultAdmin], {
        refuse: { change: error('LAST_ADMIN', 'The hub needs at least one enabled admin', 409) },
      });
      renderApp('/users');
      const row = await rowOf('admin');
      await user_.click(row.getByRole('button', { name: 'Actions for admin' }));
      await user_.click(screen.getByRole('menuitem', { name: 'Edit' }));
      const drawer = within(screen.getByRole('dialog', { name: 'Edit Person' }));
      await user_.selectOptions(drawer.getByLabelText('Role'), 'viewer');
      await user_.click(drawer.getByRole('button', { name: 'Submit' }));
      const toast = await screen.findByRole('alert');
      expect(toast).toHaveTextContent('at least one enabled admin');
      expect(toast).toHaveClass('from-red-800');
      expect(screen.getByRole('dialog', { name: 'Edit Person' })).toBeInTheDocument();
      expect((await rowOf('admin')).getByText('Admin')).toBeInTheDocument();
    });
  });

  describe('disabling and enabling', () => {
    const choose = async (user_: ReturnType<typeof userEvent.setup>, who: string, item: string) => {
      const row = await rowOf(who);
      await user_.click(row.getByRole('button', { name: `Actions for ${who}` }));
      await user_.click(screen.getByRole('menuitem', { name: item }));
    };

    it('asks before disabling a person, and Cancel sends nothing', async () => {
      const user_ = userEvent.setup();
      const hub = fakeUsersHub([ada, grace]);
      renderApp('/users');
      await choose(user_, 'Grace Hopper', 'Disable');
      const question = screen.getByRole('alertdialog', { name: 'Disable Grace Hopper' });
      expect(question).toHaveTextContent('logged out at once');
      await user_.click(within(question).getByRole('button', { name: 'Cancel' }));
      expect(hub.calls.change).toHaveLength(0);
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });

    it('disables after the question, with a success toast, then enables without one', async () => {
      const user_ = userEvent.setup();
      const hub = fakeUsersHub([ada, grace]);
      renderApp('/users');
      await choose(user_, 'Grace Hopper', 'Disable');
      await user_.click(screen.getByRole('button', { name: 'Yes, disable' }));
      const toast = await screen.findByText('Grace Hopper disabled.');
      expect(toast.closest('[data-kind]')).toHaveAttribute('data-kind', 'success');
      expect(
        await (await rowOf('Grace Hopper')).findByText(/Disabled: cannot log in/),
      ).toBeInTheDocument();
      await choose(user_, 'Grace Hopper', 'Enable');
      expect(await screen.findByText('Grace Hopper enabled.')).toBeInTheDocument();
      expect(await (await rowOf('Grace Hopper')).findByText('Active')).toBeInTheDocument();
      expect(hub.calls.change.map((c) => c.body)).toEqual([{ enabled: false }, { enabled: true }]);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken, signedInAdmin.csrfToken]);
    });
  });

  describe('deleting', () => {
    const openDelete = async (user_: ReturnType<typeof userEvent.setup>, who = 'Grace Hopper') => {
      const row = await rowOf(who);
      await user_.click(row.getByRole('button', { name: `Actions for ${who}` }));
      await user_.click(screen.getByRole('menuitem', { name: 'Delete' }));
      return screen.getByRole('alertdialog', { name: `Delete ${who}` });
    };

    it('asks first, says it cannot be undone and how to keep the account, and Cancel sends nothing', async () => {
      const user_ = userEvent.setup();
      const hub = fakeUsersHub([ada, grace]);
      renderApp('/users');
      const question = await openDelete(user_);
      expect(question).toHaveTextContent('deleted for good');
      expect(question).toHaveTextContent('audit log');
      expect(question).toHaveTextContent('disable it instead');
      await user_.click(within(question).getByRole('button', { name: 'Cancel' }));
      expect(hub.calls.remove).toHaveLength(0);
      expect(screen.getByText('Grace Hopper')).toBeInTheDocument();
    });

    it('deletes after the question, with the CSRF token, says so and drops the row', async () => {
      const user_ = userEvent.setup();
      const hub = fakeUsersHub([ada, grace, sam]);
      renderApp('/users');
      await openDelete(user_);
      await user_.click(screen.getByRole('button', { name: 'Yes, delete' }));
      expect(await screen.findByText('Grace Hopper deleted.')).toBeInTheDocument();
      expect(hub.calls.remove).toEqual([grace.id]);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
      expect(await screen.findByText('Showing 1–2 of 2')).toBeInTheDocument();
      expect(within(await table()).queryByText('Grace Hopper')).not.toBeInTheDocument();
    });

    it("shows the hub's reason as a failure toast, and keeps the row", async () => {
      const user_ = userEvent.setup();
      fakeUsersHub([ada, defaultAdmin], {
        refuse: { remove: error('LAST_ADMIN', 'The hub needs at least one enabled admin', 409) },
      });
      renderApp('/users');
      await openDelete(user_, 'admin');
      await user_.click(screen.getByRole('button', { name: 'Yes, delete' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('at least one enabled admin');
      expect(await rowOf('admin')).toBeDefined();
    });
  });

  describe('resetting a password', () => {
    const reset = async (user_: ReturnType<typeof userEvent.setup>) => {
      const row = await rowOf('Grace Hopper');
      await user_.click(row.getByRole('button', { name: 'Actions for Grace Hopper' }));
      await user_.click(screen.getByRole('menuitem', { name: 'Reset password' }));
    };

    it('sends a new password and says so in a toast', async () => {
      const user_ = userEvent.setup();
      const hub = fakeUsersHub([ada, grace]);
      renderApp('/users');
      await reset(user_);
      expect(
        await screen.findByText('A new password was emailed to grace@example.com.'),
      ).toBeInTheDocument();
      expect(hub.calls.reset).toEqual([grace.id]);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
    });

    it('shows when the email could not be sent, as a failure toast', async () => {
      const user_ = userEvent.setup();
      fakeUsersHub([ada, grace], {
        refuse: { reset: error('EMAIL_SEND_FAILED', 'The mail server refused the message', 502) },
      });
      renderApp('/users');
      await reset(user_);
      const toast = await screen.findByRole('alert');
      expect(toast).toHaveTextContent('The mail server refused the message');
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });
  });
});

describe('adding people needs email that works', () => {
  const addButton = () => screen.findByRole('button', { name: 'Add person' });

  it('keeps Add person off, with no warning, while it finds out', async () => {
    fakeUsersHub();
    renderApp('/users');
    expect(await addButton()).toBeDisabled();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('turns Add person on, with no warning, when email is set up and its test passed', async () => {
    fakeUsersHub();
    renderApp('/users');
    const add = await addButton();
    await waitFor(() => expect(add).toBeEnabled());
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('warns that email is not set up, keeps Add person off, and links to Email Settings in the same tab', async () => {
    const user_ = userEvent.setup();
    fakeUsersHub([ada], { email: 'none' });
    renderApp('/users');
    const warning = await screen.findByRole('note');
    expect(warning).toHaveTextContent('Email is not set up.');
    expect(warning).toHaveTextContent('Add person stays off until email is set up');
    const add = await addButton();
    expect(add).toBeDisabled();
    expect(add).toHaveAttribute('aria-describedby', warning.id);
    const link = within(warning).getByRole('link', { name: 'Email Settings' });
    expect(link).toHaveAttribute('href', '/settings/email');
    expect(link).not.toHaveAttribute('target');
    await user_.click(add);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('warns that email has not been tested when it is set up but never tested', async () => {
    fakeUsersHub([ada], { email: 'untested' });
    renderApp('/users');
    const warning = await screen.findByRole('note');
    expect(warning).toHaveTextContent('Email has not been tested.');
    expect(warning).toHaveTextContent('Send one from Email Settings');
    expect(await addButton()).toBeDisabled();
  });

  it('warns with the reason when the last test failed', async () => {
    fakeUsersHub([ada], { email: 'failed' });
    renderApp('/users');
    const warning = await screen.findByRole('note');
    expect(warning).toHaveTextContent('The last test email failed.');
    expect(warning).toHaveTextContent('The mail server refused the username or password');
    expect(await addButton()).toBeDisabled();
  });

  it('keeps Add person off when the settings cannot be read, and recovers with Try again', async () => {
    const user_ = userEvent.setup();
    fakeUsersHub([ada], { email: 'error' });
    renderApp('/users');
    const warning = await screen.findByRole('note');
    expect(warning).toHaveTextContent('Could not check the email settings.');
    expect(warning).toHaveTextContent('Boom');
    expect(await addButton()).toBeDisabled();
    fakeUsersHub([ada], { email: 'ready' });
    await user_.click(within(warning).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('note')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add person' })).toBeEnabled());
  });

  it('still lists the people while Add person is off', async () => {
    fakeUsersHub([ada, grace], { email: 'none' });
    renderApp('/users');
    expect(await names()).toEqual(['ada@example.com', 'grace@example.com']);
  });
});
