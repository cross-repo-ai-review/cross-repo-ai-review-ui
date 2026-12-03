import { useState } from 'react';

export type SortOrder = 'asc' | 'desc';

/**
 * What a table asks the hub for: the search, the sort, the page size and the cursor of the page.
 * The hub does all of it. Changing the search, sort or page size starts again at the first page,
 * because a cursor only fits the search and sort it came with; "Previous" goes back along the
 * cursors already visited, so no page is ever worked out by the UI.
 */
export function useTableState<Sort extends string>(initial: {
  sort: Sort;
  order?: SortOrder;
  /** A search to start with, for a page reached from a link. */
  q?: string;
}) {
  const [q, setQ] = useState(initial.q ?? '');
  const [sort, setSort] = useState<Sort>(initial.sort);
  const [order, setOrder] = useState<SortOrder>(initial.order ?? 'asc');
  const [limit, setLimit] = useState(20);
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const first = () => {
    setCursors([undefined]);
  };

  return {
    params: {
      limit,
      sort,
      order,
      ...(q !== '' && { q }),
      ...(cursors.at(-1) !== undefined && { cursor: cursors.at(-1) as string }),
    },
    q,
    sort,
    order,
    limit,
    /** 1 for the first page. */
    page: cursors.length,
    search: (text: string) => {
      setQ(text);
      first();
    },
    /** The same column again flips the direction; another column starts ascending. */
    sortBy: (key: Sort) => {
      if (key === sort) setOrder(order === 'asc' ? 'desc' : 'asc');
      else {
        setSort(key);
        setOrder('asc');
      }
      first();
    },
    /** For a filter that is not a search, such as a status: a cursor only fits the filters it came with. */
    firstPage: first,
    setLimit: (size: number) => {
      setLimit(size);
      first();
    },
    next: (cursor: string) => {
      setCursors([...cursors, cursor]);
    },
    previous: () => {
      setCursors(cursors.length > 1 ? cursors.slice(0, -1) : cursors);
    },
  };
}
