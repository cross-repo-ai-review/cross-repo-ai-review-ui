import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { CheckIcon, ChevronDownIcon, SpinnerIcon } from '../../components/icons';
import { themeChoices, useTheme } from '../../app/theme';
import { useSession, useSignOut } from './session';

const item =
  'flex min-h-11 w-full items-center justify-between gap-3 rounded-md px-3 text-left hover:bg-surface-muted focus-visible:bg-surface-muted';
const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * The person's name in the top right corner. It opens a menu with their role, the theme, Change
 * password and Logout. Arrow keys move between the items, Escape closes it and returns focus.
 */
export function UserMenu() {
  const session = useSession();
  const logout = useSignOut();
  const { preference, setPreference } = useTheme();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  const items = () =>
    Array.from(root.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []);
  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) trigger.current?.focus();
  };

  // The first item takes focus when the menu opens.
  useEffect(() => {
    if (open) items()[0]?.focus();
  }, [open]);

  // A click anywhere else closes it.
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    return () => document.removeEventListener('mousedown', onPointer);
  }, [open]);

  if (session.status !== 'signed-in') return null;

  const onKeyDown = (event: KeyboardEvent) => {
    const all = items();
    const at = all.indexOf(document.activeElement as HTMLElement);
    const go = (index: number) => {
      event.preventDefault();
      all[(index + all.length) % all.length]?.focus();
    };
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    } else if (event.key === 'ArrowDown') go(at + 1);
    else if (event.key === 'ArrowUp') go(at - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(all.length - 1);
    else if (event.key === 'Tab') close(false);
  };

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setError(null);
          setOpen(!open);
        }}
        className="inline-flex min-h-11 max-w-[14rem] items-center gap-2 rounded-md border border-border px-3 hover:bg-surface-muted"
      >
        <span className="truncate">{session.name}</span>
        <ChevronDownIcon />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Account"
          tabIndex={-1}
          onKeyDown={onKeyDown}
          className="absolute right-0 z-50 mt-1 flex w-64 flex-col rounded-lg border border-border bg-surface p-1 shadow-xl"
        >
          <p role="presentation" className="px-3 py-2">
            <span className="block text-sm text-fg-muted">Role</span>
            <span className="font-medium">{capitalised(session.role)}</span>
          </p>
          <hr className="my-1 border-border" />

          <div role="group" aria-label="Theme">
            <p role="presentation" className="px-3 pt-1 text-sm text-fg-muted">
              Theme
            </p>
            {themeChoices.map((choice) => (
              <button
                key={choice.value}
                type="button"
                role="menuitemradio"
                aria-checked={preference === choice.value}
                className={item}
                onClick={() => {
                  setPreference(choice.value);
                  close(true);
                }}
              >
                {choice.label}
                {preference === choice.value && <CheckIcon />}
              </button>
            ))}
          </div>

          <Link
            role="menuitem"
            to="/change-password"
            className={item}
            onClick={() => {
              close(false);
            }}
          >
            Change password
          </Link>
          <hr className="my-1 border-border" />
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            aria-busy={busy}
            className={`${item} gap-2`}
            onClick={async () => {
              setBusy(true);
              const failure = await logout();
              setBusy(false);
              setError(failure);
            }}
          >
            {busy && <SpinnerIcon />}
            Logout
          </button>
          {error !== null && (
            <p role="alert" className="px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
