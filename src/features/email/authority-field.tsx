import { useId } from 'react';
import { titleCase } from '../../lib/title-case';

/** The company's own certificate authority, in PEM form. It adds trust and never skips the check. */
export function AuthorityField({
  value,
  error,
  onChange,
}: {
  value: string;
  error: string | undefined;
  onChange: (text: string) => void;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium">
        {titleCase('Company certificate authority')}
      </label>
      <textarea
        id={id}
        name="caCertificate"
        rows={6}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        aria-invalid={error === undefined ? undefined : true}
        aria-describedby={error === undefined ? hintId : `${hintId} ${errorId}`}
        placeholder="-----BEGIN CERTIFICATE-----"
        className="rounded-md border border-border bg-surface px-3 py-2 font-mono text-base"
      />
      <p id={hintId} className="text-sm text-fg-muted">
        Optional. Paste your own authority's certificate if the mail server's certificate comes from
        it. It is trusted besides the usual authorities, and the server's certificate and name are
        still checked.
      </p>
      {error !== undefined && (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
