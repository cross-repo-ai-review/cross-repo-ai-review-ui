import { useSyncExternalStore } from 'react';

/**
 * How many dialogs (drawers and modals) are open. The toasts live above every screen, so they
 * need to know: while a dialog is open they must not sit on its buttons, which on a phone, where a
 * dialog fills the screen, they would cover.
 */
let open = 0;
const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of listeners) listener();
};

/** Called by a dialog when it opens. Returns what to call when it closes. */
export function dialogOpened(): () => void {
  open += 1;
  tell();
  return () => {
    open -= 1;
    tell();
  };
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useDialogOpen = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => open > 0,
    () => false,
  );
