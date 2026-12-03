import type { ReactNode } from 'react';
import { Button } from './form';
import { AlertIcon, InboxIcon, SpinnerIcon } from './icons';

const box = 'flex flex-col items-start gap-3 rounded-lg border border-border bg-surface-muted p-4';
export const actionClass =
  'inline-flex min-h-11 items-center rounded-md bg-accent px-4 font-medium text-accent-fg';

// The three states every data view has (CLAUDE.md, section 4): loading, empty and error.
export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className={`${box} !flex-row !items-center`}>
      <SpinnerIcon />
      {label}
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className={box}>
      <InboxIcon />
      <h2 className="text-lg font-semibold">{title}</h2>
      {children && <p className="text-fg-muted">{children}</p>}
      {action}
    </section>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  requestId,
  onRetry,
  busy = false,
}: {
  title?: string;
  message: string;
  requestId?: string;
  onRetry?: () => void;
  /** The retry is running: the button waits and shows a loader until it answers. */
  busy?: boolean;
}) {
  return (
    <section role="alert" className={`${box} border-danger`}>
      <div className="flex items-center gap-2 text-danger">
        <AlertIcon />
        <h2 className="text-lg font-semibold">{title}</h2>
      </div>
      <p>{message}</p>
      {requestId && <p className="text-sm text-fg-muted">Request id: {requestId}</p>}
      {onRetry && (
        <Button type="button" onClick={onRetry} busy={busy} className={actionClass}>
          Try again
        </Button>
      )}
    </section>
  );
}
