import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActionsMenu, type ActionItem } from './actions-menu';

const make = (over: Partial<Record<string, () => void>> = {}): ActionItem[] => [
  { id: 'edit', label: 'Edit', onSelect: over['edit'] ?? (() => undefined) },
  { id: 'disable', label: 'Disable', onSelect: over['disable'] ?? (() => undefined) },
  {
    id: 'delete',
    label: 'Delete',
    danger: true,
    separatorBefore: true,
    onSelect: over['delete'] ?? (() => undefined),
  },
];
const open = async (user: ReturnType<typeof userEvent.setup>, items = make()) => {
  render(<ActionsMenu label="Actions for Grace" items={items} />);
  await user.click(screen.getByRole('button', { name: 'Actions for Grace' }));
  return screen.getByRole('menu', { name: 'Actions for Grace' });
};

describe('ActionsMenu', () => {
  describe('where it opens', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    const place = async (triggerTop: number) => {
      vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600);
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(200);
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        top: triggerTop,
        bottom: triggerTop + 44,
        left: 0,
        right: 100,
        width: 100,
        height: 44,
        x: 0,
        y: triggerTop,
        toJSON: () => ({}),
      });
      const user = userEvent.setup();
      return open(user);
    };

    it('opens downward when there is room below', async () => {
      const menu = await place(100);
      expect(menu.style.top).toBe('148px');
      expect(menu.style.bottom).toBe('');
    });

    it('opens upward when it would run past the bottom of the window', async () => {
      const menu = await place(500);
      expect(menu.style.bottom).toBe('104px');
      expect(menu.style.top).toBe('');
    });
  });

  it('is a button that says Actions, and shows nothing else until it is opened', () => {
    render(<ActionsMenu label="Actions for Grace" items={make()} />);
    const trigger = screen.getByRole('button', { name: 'Actions for Grace' });
    expect(trigger).toHaveTextContent('Actions');
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('lists the items in order, with a line above the one that asks for it, and the dangerous one in red', async () => {
    const user = userEvent.setup();
    const menu = await open(user);
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((i) => i.textContent),
    ).toEqual(['Edit', 'Disable', 'Delete']);
    expect(menu.querySelectorAll('hr')).toHaveLength(1);
    expect(within(menu).getByRole('menuitem', { name: 'Delete' })).toHaveClass('text-danger');
    expect(within(menu).getByRole('menuitem', { name: 'Edit' })).not.toHaveClass('text-danger');
    expect(screen.getByRole('button', { name: 'Actions for Grace' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('is placed on the page, not inside the table, so a scrolling table cannot cut it off', async () => {
    const user = userEvent.setup();
    const menu = await open(user);
    expect(menu.parentElement).toBe(document.body);
    expect(menu).toHaveClass('fixed');
  });

  it('runs the chosen item once, and closes', async () => {
    const user = userEvent.setup();
    const edit = vi.fn();
    const menu = await open(user, make({ edit }));
    await user.click(within(menu).getByRole('menuitem', { name: 'Edit' }));
    expect(edit).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('puts focus on the first item and moves with the arrow keys, wrapping', async () => {
    const user = userEvent.setup();
    const menu = await open(user);
    const items = within(menu).getAllByRole('menuitem');
    expect(items[0]).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(items[1]).toHaveFocus();
    await user.keyboard('{End}');
    expect(items[2]).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(items[0]).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(items[2]).toHaveFocus();
    await user.keyboard('{Home}');
    expect(items[0]).toHaveFocus();
  });

  it('closes with Escape and gives focus back to the button', async () => {
    const user = userEvent.setup();
    await open(user);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Actions for Grace' })).toHaveFocus();
  });

  it('closes on a click elsewhere, and a second press of the button', async () => {
    const user = userEvent.setup();
    await open(user);
    await user.click(document.body);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Actions for Grace' }));
    await user.click(screen.getByRole('button', { name: 'Actions for Grace' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  describe('when the page scrolls or the window is resized', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });
    /** Puts the button at `top` in a 1024 by 768 window. */
    const buttonAt = (top: number) =>
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        top,
        bottom: top + 44,
        left: 400,
        right: 500,
        width: 100,
        height: 44,
        x: 400,
        y: top,
        toJSON: () => ({}),
      });

    it('stays open and follows the button while it is in view', async () => {
      // The flake: focusing a button of a table that scrolls sideways makes the browser scroll it
      // into view, and that scroll event can arrive just after the menu opened.
      const user = userEvent.setup();
      buttonAt(100);
      const menu = await open(user);
      expect(menu).toHaveStyle({ top: '148px' });
      buttonAt(300);
      window.dispatchEvent(new Event('scroll'));
      await vi.waitFor(() => {
        expect(menu).toHaveStyle({ top: '348px' });
      });
      expect(screen.getByRole('menu')).toBeInTheDocument();
      window.dispatchEvent(new Event('resize'));
      expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    it('does not take the focus back from the item a keyboard moved to', async () => {
      const user = userEvent.setup();
      buttonAt(100);
      const menu = await open(user);
      await user.keyboard('{End}');
      expect(within(menu).getByRole('menuitem', { name: 'Delete' })).toHaveFocus();
      buttonAt(300);
      window.dispatchEvent(new Event('scroll'));
      await vi.waitFor(() => {
        expect(menu).toHaveStyle({ top: '348px' });
      });
      expect(within(menu).getByRole('menuitem', { name: 'Delete' })).toHaveFocus();
    });

    it.each([
      ['above the window', -80],
      ['below the window', 900],
    ])('closes once the button has scrolled out of view, %s', async (_where, top) => {
      const user = userEvent.setup();
      buttonAt(100);
      await open(user);
      buttonAt(top);
      window.dispatchEvent(new Event('scroll'));
      await vi.waitFor(() => {
        expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      });
    });
  });

  describe('a single action', () => {
    it('is a button in the row, with the name of the action and of the row, and no menu', async () => {
      const user = userEvent.setup();
      const onSelect = vi.fn();
      render(
        <ActionsMenu
          label="Actions for Grace"
          items={[{ id: 'view', label: 'View Details', onSelect }]}
        />,
      );
      expect(screen.queryByRole('button', { name: /^Actions/ })).not.toBeInTheDocument();
      const button = screen.getByRole('button', { name: 'View Details, Grace' });
      expect(button).toHaveTextContent('View Details');
      expect(button).not.toHaveAttribute('aria-haspopup');
      await user.click(button);
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('is red when the action is a destructive one', () => {
      render(
        <ActionsMenu
          label="Actions for Grace"
          items={[{ id: 'delete', label: 'Delete', danger: true, onSelect: () => undefined }]}
        />,
      );
      expect(screen.getByRole('button', { name: 'Delete, Grace' }).className).toContain(
        'text-danger',
      );
    });

    it('is still a menu as soon as there are two actions', async () => {
      const user = userEvent.setup();
      await open(user, make().slice(0, 2));
      expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual([
        'Edit',
        'Disable',
      ]);
    });
  });
});
