import type { ReactNode } from 'react';
import { ChevronDownIcon, ChevronUpIcon } from './icons';

export type SortOrder = 'asc' | 'desc';

export interface Column<Row, Sort extends string> {
  id: string;
  header: string;
  /** Present when the hub can sort by this column; the header becomes a button. */
  sortKey?: Sort;
  render: (row: Row) => ReactNode;
}

/**
 * A table whose rows, order and pages all come from the hub. A sortable header is a button that
 * says which way it sorts (`aria-sort`). On a narrow screen the table scrolls inside its own box.
 */
export function DataTable<Row, Sort extends string>({
  caption,
  columns,
  rows,
  rowKey,
  sort,
  order,
  onSort,
  busy,
}: {
  caption: string;
  columns: readonly Column<Row, Sort>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  /** Leave out `sort`, `order` and `onSort` for a table whose order is fixed. */
  sort?: Sort;
  order?: SortOrder;
  onSort?: (key: Sort) => void;
  /** True while the next page or order is being read: the rows shown are still the old ones. */
  busy: boolean;
}) {
  return (
    // A table that scrolls sideways on a small screen must be reachable by keyboard, so the scrolling
    // box is a focusable region named for the table (axe: scrollable-region-focusable).
    <div
      role="region"
      aria-label={caption}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      className="overflow-x-auto rounded-lg border border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      aria-busy={busy}
    >
      <table className={`w-full border-collapse text-left ${busy ? 'opacity-60' : ''}`}>
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-surface-muted">
          <tr>
            {columns.map((column) => {
              const sortable = column.sortKey !== undefined && onSort !== undefined;
              const sorted = sortable && column.sortKey === sort;
              return (
                <th
                  key={column.id}
                  scope="col"
                  className="whitespace-nowrap px-3 py-2 font-medium"
                  {...(sortable && {
                    'aria-sort': sorted ? (order === 'asc' ? 'ascending' : 'descending') : 'none',
                  })}
                >
                  {!sortable ? (
                    column.header
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (column.sortKey !== undefined) onSort?.(column.sortKey);
                      }}
                      className="inline-flex min-h-11 items-center gap-1 rounded-md hover:underline"
                    >
                      {column.header}
                      {sorted && (order === 'asc' ? <ChevronUpIcon /> : <ChevronDownIcon />)}
                    </button>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className="border-t border-border align-top">
              {columns.map((column) => (
                <td key={column.id} className="px-3 py-3">
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
