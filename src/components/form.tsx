import { titleCase } from '../lib/title-case';
import { SpinnerIcon } from './icons';
import {
  useId,
  type ComponentProps,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';

export const buttonClass =
  'inline-flex min-h-11 items-center justify-center rounded-md bg-accent px-4 font-medium text-accent-fg disabled:opacity-60';

/**
 * A button for an action that waits for the hub: while `busy` it is disabled, so it cannot be
 * pressed twice, and it shows a loader until the action succeeds or fails.
 */
export function Button({
  busy = false,
  className = buttonClass,
  disabled,
  children,
  ...button
}: ComponentProps<'button'> & { busy?: boolean }) {
  return (
    <button
      {...button}
      disabled={busy || disabled === true}
      aria-busy={busy}
      className={`${className} gap-2`}
    >
      {busy && <SpinnerIcon />}
      {children}
    </button>
  );
}

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string;
  /** Shown under the field, and read out with it. */
  hint?: ReactNode;
  /** When set, the field is marked invalid and the message is read out with it. */
  error?: string | undefined;
}

// 16px text so a phone does not zoom in on focus, and a 44px tap target (CLAUDE.md, section 4).
export function TextField({ label, hint, error, className, ...input }: TextFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint === undefined ? '' : hintId, error === undefined ? '' : errorId]
    .filter((v) => v !== '')
    .join(' ');
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium">
        {titleCase(label)}
      </label>
      <input
        {...input}
        id={id}
        aria-invalid={error === undefined ? undefined : true}
        aria-describedby={describedBy === '' ? undefined : describedBy}
        className={`min-h-11 rounded-md border border-border bg-surface px-3 text-base ${className ?? ''}`}
      />
      {hint !== undefined && (
        <p id={hintId} className="text-sm text-fg-muted">
          {hint}
        </p>
      )}
      {error !== undefined && (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

interface SelectFieldProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> {
  label: string;
  hint?: ReactNode;
  options: readonly { value: string; label: string }[];
}

export function SelectField({ label, hint, options, className, ...select }: SelectFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium">
        {titleCase(label)}
      </label>
      <select
        {...select}
        id={id}
        aria-describedby={hint === undefined ? undefined : hintId}
        className={`min-h-11 rounded-md border border-border bg-surface px-3 text-base ${className ?? ''}`}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint !== undefined && (
        <p id={hintId} className="text-sm text-fg-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
