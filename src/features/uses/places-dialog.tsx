import { useId, useState } from 'react';
import { Dialog, DialogActions } from '../../components/dialog';
import { buttonClass } from '../../components/form';
import { ChevronDownIcon } from '../../components/icons';
import { Pagination } from '../../components/pagination';
import type { Consumer } from './use-uses';

type Place = Consumer['usages'][number];

/** The first page size, and the list is only paged when it has more places than this. */
const FIRST_PAGE_SIZE = 10;

const secondary =
  'inline-flex min-h-11 items-center rounded-md border border-border px-4 disabled:opacity-60';

/**
 * The places in one repo that use a contract, as an accordion: each place is a file path, with who
 * found it on the right, and opens to its line number and the line of code. Every place starts open.
 * A long list is paged, ten at a time, and the page is left out when the list fits on one.
 */
export function PlacesDialog({ consumer, onClose }: { consumer: Consumer; onClose: () => void }) {
  const places = consumer.usages;
  /** The places the person closed, by their place in the whole list, so paging keeps them as they were. */
  const [closed, setClosed] = useState<ReadonlySet<number>>(new Set());
  const [pageSize, setPageSize] = useState(FIRST_PAGE_SIZE);
  const [page, setPage] = useState(1);
  const paged = places.length > FIRST_PAGE_SIZE;
  const first = paged ? (page - 1) * pageSize : 0;
  const shown = paged ? places.slice(first, first + pageSize) : places;

  const toggle = (index: number) => {
    setClosed((before) => {
      const next = new Set(before);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  return (
    <Dialog title="Places That Use It" variant="modal" size="wide" onClose={onClose}>
      <div className="flex flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <p>
            {consumer.repo}, package <code>{consumer.packagePath}</code>, {places.length}{' '}
            {places.length === 1 ? 'place' : 'places'}
          </p>
          {/* On the right, beside the summary or, when the window is narrow, below it: a wrapped row
              would put a lone group at the start. */}
          <div className="ml-auto flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className={secondary}
              disabled={closed.size === 0}
              onClick={() => {
                setClosed(new Set());
              }}
            >
              Expand all
            </button>
            <button
              type="button"
              className={secondary}
              disabled={closed.size === places.length}
              onClick={() => {
                setClosed(new Set(places.keys()));
              }}
            >
              Collapse all
            </button>
          </div>
        </div>

        <ul className="flex flex-col gap-3">
          {shown.map((place, offset) => (
            <PlaceItem
              key={first + offset}
              place={place}
              open={!closed.has(first + offset)}
              onToggle={() => {
                toggle(first + offset);
              }}
            />
          ))}
        </ul>

        {paged && (
          <Pagination
            from={first + 1}
            to={first + shown.length}
            total={places.length}
            pageSize={pageSize}
            hasPrevious={page > 1}
            hasNext={first + shown.length < places.length}
            busy={false}
            onPrevious={() => {
              setPage((p) => p - 1);
            }}
            onNext={() => {
              setPage((p) => p + 1);
            }}
            onPageSize={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        )}

        <DialogActions>
          <button type="button" className={buttonClass} onClick={onClose}>
            Close
          </button>
        </DialogActions>
      </div>
    </Dialog>
  );
}

/**
 * One place. The header is the file path alone, with who found it on the right: when the path is so
 * long that both do not fit on a line, who found it drops to the next line and stays on the right.
 * Opened, it shows the line number and then the line of code.
 */
function PlaceItem({
  place,
  open,
  onToggle,
}: {
  place: Place;
  open: boolean;
  onToggle: () => void;
}) {
  const id = useId();
  return (
    <li className="rounded-md border border-border">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={onToggle}
          className="flex min-h-11 w-full items-start gap-2 rounded-md p-3 text-left hover:bg-surface-muted"
        >
          <span aria-hidden="true" className={`mt-0.5 shrink-0 ${open ? '' : '-rotate-90'}`}>
            <ChevronDownIcon />
          </span>
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-end gap-x-4 gap-y-1">
            <code className="min-w-0 max-w-full break-all text-left font-medium">{place.path}</code>
            <span className="ml-auto text-sm text-fg-muted">
              Found by {place.foundBy.join(', ')}
            </span>
          </span>
        </button>
      </h3>
      {open && (
        <div id={id} className="flex flex-col gap-2 border-t border-border px-3 py-3">
          <p>
            Line <span className="font-medium">{place.line}</span>
          </p>
          {place.snippet === undefined ? (
            <p className="text-sm text-fg-muted">No line of code was kept for this place.</p>
          ) : (
            <code className="block overflow-x-auto rounded-md bg-surface-muted px-3 py-2 text-sm">
              {place.snippet}
            </code>
          )}
        </div>
      )}
    </li>
  );
}
