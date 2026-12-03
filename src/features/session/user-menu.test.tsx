import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { meAs } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { renderApp } from '../../test/render-app';

afterEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

const open = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: 'Ada Admin' }));
  return screen.getByRole('menu', { name: 'Account' });
};

describe('the user menu', () => {
  it('shows the name of the person logged in, top right, and nothing else until it is opened', async () => {
    renderApp('/');
    const trigger = await screen.findByRole('button', { name: 'Ada Admin' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Ada Admin' })).toBe(
      trigger,
    );
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('lists Role, a line, Theme, Change password, a line, then Logout, in that order', async () => {
    const user = userEvent.setup();
    renderApp('/');
    const menu = await open(user);
    const order = Array.from(menu.children).map((el) => {
      if (el.tagName === 'HR') return '---';
      if (el.textContent?.startsWith('Role')) return 'Role';
      if (el.getAttribute('role') === 'group') return 'Theme';
      return el.textContent;
    });
    expect(order).toEqual(['Role', '---', 'Theme', 'Change password', '---', 'Logout']);
    expect(within(menu).getByText('Admin')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ada Admin' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it.each(['viewer', 'auditor'] as const)('shows the role of a %s', async (role) => {
    const user = userEvent.setup();
    server.use(meAs(role));
    renderApp('/');
    const menu = await open(user);
    expect(within(menu).getByText(role === 'viewer' ? 'Viewer' : 'Auditor')).toBeInTheDocument();
  });

  it('opens Change password', async () => {
    const user = userEvent.setup();
    renderApp('/');
    const menu = await open(user);
    await user.click(within(menu).getByRole('menuitem', { name: 'Change password' }));
    expect(await screen.findByRole('heading', { name: /password/i })).toBeInTheDocument();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  describe('theme', () => {
    it("starts on the device's theme, marks the choice, and switches and remembers it", async () => {
      const user = userEvent.setup();
      const first = renderApp('/');
      let menu = await open(user);
      // jsdom has no dark setting, so a first visit starts on Light.
      expect(within(menu).getByRole('menuitemradio', { name: 'Light' })).toBeChecked();
      expect(within(menu).queryByRole('menuitemradio', { name: 'System' })).not.toBeInTheDocument();
      expect(document.documentElement).toHaveAttribute('data-theme', 'light');

      await user.click(within(menu).getByRole('menuitemradio', { name: 'Dark' }));
      expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();

      menu = await open(user);
      expect(within(menu).getByRole('menuitemradio', { name: 'Dark' })).toBeChecked();
      await user.click(within(menu).getByRole('menuitemradio', { name: 'Light' }));
      expect(document.documentElement).toHaveAttribute('data-theme', 'light');
      first.unmount();

      renderApp('/');
      menu = await open(user);
      expect(within(menu).getByRole('menuitemradio', { name: 'Light' })).toBeChecked();
    });
  });

  describe('keyboard and pointer', () => {
    it('puts focus on the first item, moves with the arrow keys and wraps', async () => {
      const user = userEvent.setup();
      renderApp('/');
      const menu = await open(user);
      const items = [
        ...within(menu).getAllByRole('menuitem'),
        ...within(menu).getAllByRole('menuitemradio'),
      ].sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      expect(items[0]).toHaveFocus();
      await user.keyboard('{ArrowDown}');
      expect(items[1]).toHaveFocus();
      await user.keyboard('{End}');
      expect(items.at(-1)).toHaveFocus();
      await user.keyboard('{ArrowDown}');
      expect(items[0]).toHaveFocus();
      await user.keyboard('{ArrowUp}');
      expect(items.at(-1)).toHaveFocus();
      await user.keyboard('{Home}');
      expect(items[0]).toHaveFocus();
    });

    it('closes with Escape and gives focus back to the name', async () => {
      const user = userEvent.setup();
      renderApp('/');
      await open(user);
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Ada Admin' })).toHaveFocus();
    });

    it('closes when the name is pressed again, and on a click elsewhere', async () => {
      const user = userEvent.setup();
      renderApp('/');
      await open(user);
      await user.click(screen.getByRole('button', { name: 'Ada Admin' }));
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      await open(user);
      await user.click(screen.getByRole('main'));
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });
  });
});
