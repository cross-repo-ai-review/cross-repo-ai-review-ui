import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from './dialog';
import { ToastProvider, useToast } from './toast';

function Buttons({ onAction }: { onAction?: () => void }) {
  const toast = useToast();
  return (
    <>
      <button
        type="button"
        onClick={() => {
          toast.success('Saved Ada.');
        }}
      >
        ok
      </button>
      <button
        type="button"
        onClick={() => {
          toast.error('The hub said no.');
        }}
      >
        fail
      </button>
      <button
        type="button"
        onClick={() => {
          toast.info('Already running.');
        }}
      >
        note
      </button>
      <button
        type="button"
        onClick={() => {
          toast.error('Email is not set up.', { label: 'Set up email', to: '/settings/email' });
        }}
      >
        link
      </button>
      <button
        type="button"
        onClick={() => {
          toast.info('Already scanned.', {
            label: 'Scan again',
            onClick: onAction ?? (() => undefined),
          });
        }}
      >
        act
      </button>
    </>
  );
}
const setup = (onAction?: () => void) =>
  render(
    <MemoryRouter>
      <ToastProvider>
        <Buttons {...(onAction !== undefined && { onAction })} />
      </ToastProvider>
    </MemoryRouter>,
  );

describe('toasts', () => {
  it('show success in green, read out politely, in the bottom left corner', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'ok' }));
    const toast = screen.getByRole('status');
    expect(toast).toHaveTextContent('Saved Ada.');
    expect(toast).toHaveAttribute('data-kind', 'success');
    expect(toast).toHaveClass('bg-gradient-to-r', 'from-green-800', 'to-emerald-700', 'text-white');
    const corner = toast.parentElement as HTMLElement;
    expect(corner).toHaveClass('fixed', 'bottom-4', 'left-4');
    expect(corner).not.toHaveClass('right-4');
  });

  it('sit above the buttons of a dialog while one is open, and drop back when it closes', async () => {
    const user = userEvent.setup();
    const Screen = () => {
      const [open, setOpen] = useState(true);
      return (
        <>
          <Buttons />
          {open && (
            <Dialog
              title="A Dialog"
              onClose={() => {
                setOpen(false);
              }}
            >
              <p>Inside</p>
            </Dialog>
          )}
        </>
      );
    };
    render(
      <MemoryRouter>
        <ToastProvider>
          <Screen />
        </ToastProvider>
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: 'ok' }));
    const corner = screen.getByRole('status').parentElement as HTMLElement;
    expect(corner).toHaveClass('bottom-28', 'left-4');
    expect(corner).not.toHaveClass('bottom-4');
    await user.click(screen.getByRole('button', { name: /^Close/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(corner).toHaveClass('bottom-4');
    expect(corner).not.toHaveClass('bottom-28');
  });

  it('show a failure in red, announced at once', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'fail' }));
    const toast = screen.getByRole('alert');
    expect(toast).toHaveTextContent('The hub said no.');
    expect(toast).toHaveAttribute('data-kind', 'error');
    expect(toast).toHaveClass('from-red-800', 'to-rose-700');
  });

  it('show a note in blue', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'note' }));
    expect(screen.getByRole('status')).toHaveClass('from-blue-800', 'to-sky-700');
  });

  it('stack, oldest first, and keep only the newest four', async () => {
    const user = userEvent.setup();
    setup();
    for (let n = 0; n < 6; n += 1) await user.click(screen.getByRole('button', { name: 'ok' }));
    expect(screen.getAllByRole('status')).toHaveLength(4);
  });

  it('close with the button', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'fail' }));
    await user.click(screen.getByRole('button', { name: 'Dismiss message' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('can offer a link to a page, and close when it is followed', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'link' }));
    const link = screen.getByRole('link', { name: 'Set up email' });
    expect(link).toHaveAttribute('href', '/settings/email');
    await user.click(link);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('can offer an action, run it once, and close', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    setup(onAction);
    await user.click(screen.getByRole('button', { name: 'act' }));
    await user.click(screen.getByRole('button', { name: 'Scan again' }));
    expect(onAction).toHaveBeenCalledOnce();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  describe('go away by themselves', () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('a success after 5 seconds, a failure after 8, one with an action after 12', async () => {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      setup();
      await user.click(screen.getByRole('button', { name: 'ok' }));
      await user.click(screen.getByRole('button', { name: 'fail' }));
      await user.click(screen.getByRole('button', { name: 'act' }));
      act(() => {
        vi.advanceTimersByTime(4_900);
      });
      expect(screen.getAllByRole('status')).toHaveLength(2);
      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(screen.getAllByRole('status')).toHaveLength(1);
      expect(screen.getByRole('alert')).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(3_000);
      });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(4_000);
      });
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });
  });
});

describe('useToast', () => {
  it('says what is missing when there is no provider', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Buttons />)).toThrow('useToast needs a ToastProvider');
    spy.mockRestore();
  });
});
