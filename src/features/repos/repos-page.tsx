import { useState } from 'react';
import { useQueryView } from '../../lib/use-query-view';
import { Dialog } from '../../components/dialog';
import { buttonClass } from '../../components/form';
import { PlusIcon } from '../../components/icons';
import { Pagination } from '../../components/pagination';
import { SearchBox } from '../../components/search-box';
import { EmptyState, ErrorState, LoadingState } from '../../components/states';
import { hasRole } from '../../lib/roles';
import { useTableState } from '../../lib/use-table-state';
import { useSession } from '../session/session';
import { AddRepoForm } from './add-repo-form';
import { DeletedRepos } from './deleted-repos';
import { ReposTable } from './repos-table';
import { useRepos, type RepoSort } from './use-repos';

const viewClass = (active: boolean) =>
  `inline-flex min-h-11 items-center rounded-full border px-4 ${
    active
      ? 'border-accent bg-accent font-medium text-accent-fg'
      : 'border-border hover:bg-surface-muted'
  }`;

export function ReposPage() {
  const session = useSession();
  const isAdmin = session.status === 'signed-in' && hasRole(session.role, 'admin');
  const [view, setView] = useState<'live' | 'deleted'>('live');
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">Repos</h1>
        <p className="text-fg-muted">
          The repos the hub watches, with where each repo&apos;s brain stands.
        </p>
      </div>
      <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={view === 'live'}
          className={viewClass(view === 'live')}
          onClick={() => {
            setView('live');
          }}
        >
          Repos
        </button>
        <button
          type="button"
          aria-pressed={view === 'deleted'}
          className={viewClass(view === 'deleted')}
          onClick={() => {
            setView('deleted');
          }}
        >
          Deleted Repos
        </button>
      </div>
      {view === 'live' ? <LiveRepos isAdmin={isAdmin} /> : <DeletedRepos canChange={isAdmin} />}
    </div>
  );
}

function LiveRepos({ isAdmin }: { isAdmin: boolean }) {
  const table = useTableState<RepoSort>({ sort: 'repoId' });
  const query = useRepos(table.params);
  const [adding, setAdding] = useState(false);
  const page = query.data;
  const offset = (table.page - 1) * table.limit;

  const queryView = useQueryView(query);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3" data-testid="table-toolbar">
        <SearchBox label="Search repos" onSearch={table.search} />
        {isAdmin && (
          <button
            type="button"
            className={`${buttonClass} gap-2`}
            onClick={() => {
              setAdding(true);
            }}
          >
            <PlusIcon />
            Add repo
          </button>
        )}
      </div>

      {page === undefined && queryView.pending && <LoadingState label="Loading the repos…" />}
      {queryView.failure !== undefined && (
        <ErrorState
          title="Could Not Load the Repos"
          message={queryView.failure.message}
          onRetry={() => void query.refetch()}
          busy={query.isFetching}
        />
      )}
      {page !== undefined && page.items.length === 0 && (
        <EmptyState title={table.q === '' ? 'No Repos Yet' : 'No Repos Match'}>
          {table.q === ''
            ? 'Once an admin adds a repo, it appears here with its scan state.'
            : `No repo has “${table.q}” in its id or clone URL.`}
        </EmptyState>
      )}
      {page !== undefined && page.items.length > 0 && (
        <ReposTable
          repos={page.items}
          sort={table.sort}
          order={table.order}
          onSort={table.sortBy}
          busy={query.isFetching}
          canChange={isAdmin}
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

      {adding && (
        <Dialog
          title="Add Repo"
          variant="drawer"
          onClose={() => {
            setAdding(false);
          }}
        >
          <AddRepoForm
            onCancel={() => {
              setAdding(false);
            }}
            onAdded={() => {
              setAdding(false);
            }}
          />
        </Dialog>
      )}
    </div>
  );
}
