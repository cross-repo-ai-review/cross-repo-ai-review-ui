import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog, Dialog, DialogActions } from './dialog';

function Opener({ variant }: { variant?: 'drawer' | 'modal' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Open it
      </button>
      {open && (
        <Dialog
          title="Add person"
          variant={variant ?? 'drawer'}
          onClose={() => {
            setOpen(false);
          }}
        >
          <label>
            Email
            <input />
          </label>
          <button type="button">Save</button>
        </Dialog>
      )}
    </>
  );
}

describe('Dialog', () => {
  it('is a modal dialog named by its title, with focus on the first field', async () => {
    const user = userEvent.setup();
    render(<Opener />);
    await user.click(screen.getByRole('button', { name: 'Open it' }));
    const dialog = screen.getByRole('dialog', { name: 'Add person' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByLabelText('Email')).toHaveFocus();
  });

  it('slides in from the right as a drawer', async () => {
    const user = userEvent.setup();
    render(<Opener />);
    await user.click(screen.getByRole('button', { name: 'Open it' }));
    expect(screen.getByRole('dialog')).toHaveClass('right-0', 'inset-y-0');
  });

  it('keeps Tab inside, wrapping from the last control to the first and back', async () => {
    const user = userEvent.setup();
    render(<Opener />);
    await user.click(screen.getByRole('button', { name: 'Open it' }));
    const email = screen.getByLabelText('Email');
    const close = screen.getByRole('button', { name: 'Close Add person' });
    const save = screen.getByRole('button', { name: 'Save' });
    // Close, Email, Save are the controls, in that order.
    close.focus();
    await user.tab({ shift: true });
    expect(save).toHaveFocus();
    await user.tab();
    expect(close).toHaveFocus();
    await user.tab();
    expect(email).toHaveFocus();
  });

  it.each([
    ['Escape', async (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
    [
      'the close button',
      async (user: ReturnType<typeof userEvent.setup>) =>
        user.click(screen.getByRole('button', { name: 'Close Add person' })),
    ],
    [
      'a click on the backdrop',
      async (user: ReturnType<typeof userEvent.setup>) =>
        user.click(screen.getByTestId('dialog-backdrop')),
    ],
  ])('closes with %s and gives focus back to what opened it', async (_label, close) => {
    const user = userEvent.setup();
    render(<Opener />);
    const opener = screen.getByRole('button', { name: 'Open it' });
    await user.click(opener);
    await close(user);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});

describe('ConfirmDialog', () => {
  it('asks, and answers through its two buttons', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        title="Switch off Grace"
        confirmLabel="Yes, switch off"
        onConfirm={onConfirm}
        onCancel={onCancel}
      >
        They are logged out at once.
      </ConfirmDialog>,
    );
    expect(screen.getByRole('alertdialog', { name: 'Switch off Grace' })).toHaveTextContent(
      'logged out at once',
    );
    await user.click(screen.getByRole('button', { name: 'Yes, switch off' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('cannot be confirmed twice while busy, and Escape cancels', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        title="Q"
        confirmLabel="Do it"
        busy
        onConfirm={() => undefined}
        onCancel={onCancel}
      >
        Sure?
      </ConfirmDialog>,
    );
    expect(screen.getByRole('button', { name: 'Do it' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledOnce();
  });
});

describe('the scrolling body of a dialog', () => {
  it('reaches the panel edges and pads itself, so a focus ring and the button line are not clipped', () => {
    render(
      <Dialog title="Add person" variant="drawer" onClose={() => undefined}>
        <input aria-label="Email" />
      </Dialog>,
    );
    const body = screen.getByTestId('dialog-body');
    // It scrolls (so it clips), and the clipping box is as wide as the panel with 1rem inside.
    expect(body).toHaveClass('overflow-y-auto', '-mx-4', 'px-4', '-mb-4', 'pb-4');
    expect(body).toContainElement(screen.getByLabelText('Email'));
    expect(screen.getByRole('dialog')).toHaveClass('p-4');
  });
});

describe('ConfirmDialog buttons', () => {
  it('are at the bottom right of the modal, Cancel to the left of the main action', () => {
    render(
      <ConfirmDialog
        title="Q"
        confirmLabel="Yes, do it"
        onConfirm={() => undefined}
        onCancel={() => undefined}
      >
        Sure?
      </ConfirmDialog>,
    );
    const actions = screen.getByRole('button', { name: 'Yes, do it' }).parentElement as HTMLElement;
    expect(actions).toHaveClass('sticky', 'bottom-0', 'mt-auto', 'flex', 'justify-end', 'border-t');
    expect(Array.from(actions.children).map((b) => b.textContent)).toEqual([
      'Cancel',
      'Yes, do it',
    ]);
  });
});

describe('DialogActions', () => {
  it('pins the buttons to the bottom right of the drawer, under a line', () => {
    render(
      <Dialog title="Add person" variant="drawer" onClose={() => undefined}>
        <form className="flex flex-1 flex-col">
          <DialogActions>
            <button type="button">Cancel</button>
            <button type="submit">Add</button>
          </DialogActions>
        </form>
      </Dialog>,
    );
    const actions = screen.getByRole('button', { name: 'Add' }).parentElement as HTMLElement;
    expect(actions).toHaveClass('sticky', 'bottom-0', 'mt-auto', 'flex', 'justify-end', 'border-t');
    expect(Array.from(actions.children).map((b) => b.textContent)).toEqual(['Cancel', 'Add']);
    // The drawer fills the height of the screen, so "the bottom" is the bottom of the screen.
    expect(screen.getByRole('dialog')).toHaveClass('inset-y-0');
  });
});
