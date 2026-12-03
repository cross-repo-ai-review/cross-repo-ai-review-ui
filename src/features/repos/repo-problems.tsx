import { DataTable, type Column } from '../../components/data-table';
import { Pagination } from '../../components/pagination';
import { SearchBox } from '../../components/search-box';
import { EmptyState, ErrorState, LoadingState } from '../../components/states';
import { useQueryView } from '../../lib/use-query-view';
import { useTableState } from '../../lib/use-table-state';
import { technologyOf, useProblems, type ProblemSort, type RepoProblem } from './use-repo-problems';

/** What was detected in the repo and is not scanned, because no extractor reads it yet. */
export function UnsupportedParts({ unsupported }: { unsupported: readonly string[] }) {
  return (
    <section aria-labelledby="unsupported" className="flex flex-col gap-3">
      <h2 id="unsupported" className="text-lg font-semibold">
        Parts Not Scanned
      </h2>
      {unsupported.length === 0 ? (
        <p className="text-fg-muted">Everything detected in this repo is read by an extractor.</p>
      ) : (
        <>
          <p className="text-fg-muted">
            These were detected in the repo but no extractor reads them yet. Nothing in them is in
            the brain, so links between them and other repos are not seen. This is not a failure of
            the scan.
          </p>
          <ul className="flex flex-col gap-2">
            {unsupported.map((id) => {
              const t = technologyOf(id);
              return (
                <li key={id} className="rounded-lg border border-border p-3">
                  <span className="font-medium">{t.name}</span>
                  {t.what !== undefined && <span className="text-fg-muted"> {t.what}</span>}
                  {t.name !== id && (
                    <>
                      {' '}
                      <code className="text-sm text-fg-muted">{id}</code>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

/** The files the latest scan could not read, with why, when there are any. */
export function ProblemFiles({ repoId, count }: { repoId: string; count: number }) {
  const table = useTableState<ProblemSort>({ sort: 'path', order: 'asc' });
  const query = useProblems(repoId, table.params, count > 0);
  const view = useQueryView(query);
  const page = query.data;
  const offset = (table.page - 1) * table.limit;

  const columns: Column<RepoProblem, ProblemSort>[] = [
    {
      id: 'path',
      header: 'File',
      sortKey: 'path',
      render: (p) => <code className="break-all">{p.path}</code>,
    },
    { id: 'message', header: 'Why', sortKey: 'message', render: (p) => p.message },
  ];

  return (
    <section aria-labelledby="problems" className="flex flex-col gap-3">
      <h2 id="problems" className="text-lg font-semibold">
        Files That Could Not Be Read
      </h2>
      {count === 0 ? (
        <p className="text-fg-muted">The latest scan read every file it was given.</p>
      ) : (
        <>
          <p className="text-fg-muted">
            A file with a syntax error or syntax no extractor knows counts as not fully read. The
            scan went on without it, so what is in it is missing from the brain.
          </p>
          <div
            className="flex flex-wrap items-end justify-between gap-3"
            data-testid="table-toolbar"
          >
            <SearchBox label="Search problems" onSearch={table.search} />
          </div>
          {page === undefined && view.pending && <LoadingState label="Loading the problems…" />}
          {view.failure !== undefined && (
            <ErrorState
              title="Could Not Load the Problems"
              message={view.failure.message}
              onRetry={() => void query.refetch()}
              busy={query.isFetching}
            />
          )}
          {page !== undefined && page.items.length === 0 && (
            <EmptyState title="No Problems Match">
              No file or message matches the search.
            </EmptyState>
          )}
          {page !== undefined && page.items.length > 0 && (
            <DataTable
              caption="Files that could not be read"
              columns={columns}
              rows={page.items}
              rowKey={(p) => `${p.path}\u0000${p.message}`}
              sort={table.sort}
              order={table.order}
              onSort={table.sortBy}
              busy={query.isFetching}
            />
          )}
          {page !== undefined && (
            <Pagination
              from={offset + 1}
              to={offset + page.items.length}
              total={page.total}
              pageSize={table.limit}
              hasPrevious={table.page > 1}
              hasNext={page.nextCursor !== null}
              busy={query.isFetching}
              onPrevious={table.previous}
              onNext={() => {
                if (page.nextCursor !== null) table.next(page.nextCursor);
              }}
              onPageSize={table.setLimit}
            />
          )}
        </>
      )}
    </section>
  );
}
