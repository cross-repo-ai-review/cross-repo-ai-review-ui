import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { MoreIcon, SpinnerIcon } from './icons';

export interface ActionItem {
  id: string;
  label: string;
  onSelect: () => void;
  /** A hard-to-undo action, drawn in red. */
  danger?: boolean;
  /** Draws a line above it. */
  separatorBefore?: boolean;
}

const item =
  'flex min-h-11 w-full items-center rounded-md px-3 text-left hover:bg-surface-muted focus-visible:bg-surface-muted';

/**
 * Where the menu goes, from where its button is now: downward, unless it would run past the bottom
 * of the window and there is more room above, so the last row of a table never hides its own menu.
 * `inView` says whether the button is in the window at all.
 */
export function measureMenu(trigger: HTMLElement | null, menuHeight: number) {
  if (trigger === null) return undefined;
  const box = trigger.getBoundingClientRect();
  const inView =
    box.bottom > 0 && box.top < window.innerHeight && box.right > 0 && box.left < window.innerWidth;
  const right = window.innerWidth - box.right;
  const below = window.innerHeight - box.bottom - 4;
  const above = box.top - 4;
  const place =
    menuHeight > below && above > below
      ? { bottom: window.innerHeight - box.top + 4, right }
      : { top: box.bottom + 4, right };
  return { place, inView };
}

type Place = { top?: number; bottom?: number; right: number };
const samePlace = (a: Place | undefined, b: Place) =>
  a !== undefined && a.top === b.top && a.bottom === b.bottom && a.right === b.right;

/**
 * The "Actions" button of a table row and the menu it opens. A row with a single action shows that
 * action as a button instead. The menu is placed on the page (not in
 * the table), so the table's own scrolling never cuts it off. It follows its button when the page
 * or the table scrolls or the window is resized, and closes when the button has scrolled out of
 * view. (It must not close on every scroll: focusing a button of a table that scrolls sideways makes
 * the browser scroll it into view, and that scroll can arrive just after the menu opened.)
 * It opens downward, or upward when there is no room below, as for the last row of a page.
 * Arrow keys, Home and End move between items; Escape closes it and returns focus.
 */
export function ActionsMenu({
  label,
  items,
  busy = false,
}: {
  label: string;
  items: readonly ActionItem[];
  /** An action of this row is running: the button waits and shows a loader until it answers. */
  busy?: boolean;
}) {
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<
    { top?: number; bottom?: number; right: number } | undefined
  >();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const rows = () =>
    Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) trigger.current?.focus();
  };

  useLayoutEffect(() => {
    if (!open) return;
    const now = measureMenu(trigger.current, menu.current?.offsetHeight ?? 0);
    if (now !== undefined) setPlace(now.place);
  }, [open]);

  // The first item gets the focus once, when the menu is first placed. It must not depend on where
  // the menu is: following the button moves it, and that must not take the focus back from the
  // item a keyboard has moved to.
  const placed = place !== undefined;
  useEffect(() => {
    if (open && placed) rows()[0]?.focus();
  }, [open, placed]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) setOpen(false);
    };
    // The page, the table or the window moved: follow the button, or close if it is out of sight.
    const follow = () => {
      const now = measureMenu(trigger.current, menu.current?.offsetHeight ?? 0);
      if (now === undefined || !now.inView) setOpen(false);
      else setPlace((was) => (samePlace(was, now.place) ? was : now.place));
    };
    document.addEventListener('mousedown', onPointer);
    window.addEventListener('scroll', follow, true);
    window.addEventListener('resize', follow);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('scroll', follow, true);
      window.removeEventListener('resize', follow);
    };
  }, [open]);

  const onKeyDown = (event: KeyboardEvent) => {
    const all = rows();
    const at = all.indexOf(document.activeElement as HTMLElement);
    const go = (index: number) => {
      event.preventDefault();
      all[(index + all.length) % all.length]?.focus();
    };
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === 'ArrowDown') go(at + 1);
    else if (event.key === 'ArrowUp') go(at - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(all.length - 1);
    else if (event.key === 'Tab') close(false);
  };

  // One action needs no menu: show it as a button, so it is one press and not two.
  const only = items.length === 1 ? items[0] : undefined;
  if (only !== undefined) {
    return (
      <button
        type="button"
        aria-label={`${only.label}, ${label.replace(/^Actions for /, '')}`}
        aria-busy={busy}
        disabled={busy}
        onClick={only.onSelect}
        className={`inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-md border px-3 hover:bg-surface-muted disabled:opacity-60 ${
          only.danger === true ? 'border-danger text-danger' : 'border-border'
        }`}
      >
        {only.label}
        {busy && <SpinnerIcon />}
      </button>
    );
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        disabled={busy}
        aria-busy={busy}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          setPlace(undefined);
          setOpen(!open);
        }}
        className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-md border border-border px-3 hover:bg-surface-muted disabled:opacity-60"
      >
        Actions
        {busy ? <SpinnerIcon /> : <MoreIcon />}
      </button>
      {open &&
        createPortal(
          <div
            ref={menu}
            id={menuId}
            role="menu"
            aria-label={label}
            tabIndex={-1}
            onKeyDown={onKeyDown}
            style={
              place === undefined
                ? { visibility: 'hidden', top: 0, right: 0 }
                : { top: place.top, bottom: place.bottom, right: place.right }
            }
            className="fixed z-50 flex w-56 flex-col rounded-lg border border-border bg-surface p-1 shadow-xl"
          >
            {items.map((entry) => (
              <div key={entry.id} role="none">
                {entry.separatorBefore === true && <hr className="my-1 border-border" />}
                <button
                  type="button"
                  role="menuitem"
                  className={`${item} ${entry.danger === true ? 'text-danger' : ''}`}
                  onClick={() => {
                    close(false);
                    entry.onSelect();
                  }}
                >
                  {entry.label}
                </button>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
