import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './form';
import { dialogOpened } from './dialog-open';
import { CloseIcon } from './icons';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface DialogProps {
  title: string;
  onClose: () => void;
  /** `drawer` slides in from the right edge; `modal` is a box in the middle. */
  variant?: 'drawer' | 'modal';
  /** `wide` gives a `modal` room for a long list; it makes no difference to a `drawer`. */
  size?: 'normal' | 'wide';
  /** `alertdialog` for a question that needs an answer before anything else. */
  role?: 'dialog' | 'alertdialog';
  children: ReactNode;
}

/**
 * A dialog over the page: focus moves into it, Tab stays inside, Escape and the backdrop close it,
 * and focus returns to what opened it. The page behind is out of reach for a screen reader
 * (`aria-modal`), though not made `inert`, so it stays where a test or a browser extension expects it.
 */
export function Dialog({
  title,
  onClose,
  variant = 'modal',
  size = 'normal',
  role = 'dialog',
  children,
}: DialogProps) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);

  // Tells the toasts a dialog is open, so they stay clear of its buttons.
  useEffect(() => dialogOpened(), []);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    // The first field if there is one, else the first button, so typing can start at once.
    const first =
      panel.current?.querySelector<HTMLElement>('input, select, textarea') ??
      panel.current?.querySelector<HTMLElement>('button');
    first?.focus();
    return () => {
      opener?.focus();
    };
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const all = Array.from(panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    const [first] = all;
    const last = all.at(-1);
    if (first === undefined || last === undefined) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const placement =
    variant === 'drawer'
      ? 'inset-y-0 right-0 w-full max-w-md'
      : `left-1/2 top-1/2 w-[calc(100%-2rem)] ${size === 'wide' ? 'max-h-[calc(100%-2rem)] max-w-5xl' : 'max-w-md'} -translate-x-1/2 -translate-y-1/2 rounded-lg`;

  return createPortal(
    <div className="fixed inset-0 z-50">
      {/* A button for a pointer only: keyboard users have the close button and Escape. */}
      <button
        type="button"
        data-testid="dialog-backdrop"
        aria-hidden="true"
        tabIndex={-1}
        className="absolute inset-0 bg-black/50"
        onClick={onClose}
      />
      <div
        ref={panel}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className={`absolute flex max-h-full flex-col gap-4 overflow-hidden border border-border bg-surface p-4 shadow-xl ${placement}`}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md hover:bg-surface-muted"
          >
            <CloseIcon />
          </button>
        </div>
        {/* Scrolling clips whatever sticks out of the box sideways, so the box reaches the edges of the
            panel and has its own padding: the focus ring of a field and the line above the buttons
            are not cut off. */}
        <div
          data-testid="dialog-body"
          className="-mx-4 -mb-4 flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-4"
        >
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** A question with two answers, for an action that is hard to undo or changes who can do what. */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog title={title} onClose={onCancel} role="alertdialog">
      <div className="flex flex-1 flex-col gap-4">
        <div>{children}</div>
        <DialogActions>
          <button type="button" onClick={onCancel} className={cancelButtonClass}>
            Cancel
          </button>
          <Button
            type="button"
            busy={busy}
            onClick={onConfirm}
            className="inline-flex min-h-11 items-center rounded-md bg-danger px-4 font-medium text-surface disabled:opacity-60"
          >
            {confirmLabel}
          </Button>
        </DialogActions>
      </div>
    </Dialog>
  );
}

/**
 * The buttons of a drawer or a modal: always at the bottom right, Cancel on the left of the main
 * action. In a drawer they are pinned, so they stay in reach however long the form is. The form
 * must fill the drawer (`flex-1`) for them to sit at the bottom.
 */
export function DialogActions({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 -mx-4 -mb-4 mt-auto flex justify-end gap-2 border-t border-border bg-surface p-4">
      {children}
    </div>
  );
}

export const cancelButtonClass =
  'inline-flex min-h-11 items-center rounded-md border border-border px-4';
