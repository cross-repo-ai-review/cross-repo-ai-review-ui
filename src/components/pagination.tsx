import { useId } from 'react';
import { titleCase } from '../lib/title-case';

export const PAGE_SIZES = [10, 20, 50] as const;

const button =
  'inline-flex min-h-11 items-center rounded-md border border-border px-4 disabled:opacity-60';

/** Where the table is in the list, and the way to the page before and after. The hub does the paging. */
export function Pagination({
  from,
  to,
  total,
  pageSize,
  hasPrevious,
  hasNext,
  busy,
  onPrevious,
  onNext,
  onPageSize,
}: {
  from: number;
  to: number;
  total: number;
  pageSize: number;
  hasPrevious: boolean;
  hasNext: boolean;
  busy: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onPageSize: (size: number) => void;
}) {
  const id = useId();
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3">
      <p aria-live="polite">
        {total === 0 ? 'No rows' : `Showing ${String(from)}–${String(to)} of ${String(total)}`}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor={id} className="flex items-center gap-2 text-sm">
          {titleCase('Rows per page')}
          <select
            id={id}
            value={pageSize}
            onChange={(e) => {
              onPageSize(Number(e.target.value));
            }}
            className="min-h-11 rounded-md border border-border bg-surface px-2 text-base"
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={!hasPrevious || busy}
          onClick={onPrevious}
          className={button}
        >
          Previous
        </button>
        <button type="button" disabled={!hasNext || busy} onClick={onNext} className={button}>
          Next
        </button>
      </div>
    </nav>
  );
}
