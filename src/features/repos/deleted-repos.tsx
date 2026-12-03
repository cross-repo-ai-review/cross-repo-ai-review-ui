import { useState } from 'react';
import { ActionsMenu } from '../../components/actions-menu';
import { DataTable, type Column } from '../../components/data-table';
import { ConfirmDialog } from '../../components/dialog';
import { Pagination } from '../../components/pagination';
import { SearchBox } from '../../components/search-box';
import { EmptyState, ErrorState, LoadingState } from '../../components/states';
import { useToast } from '../../components/toast';
import { useQueryView } from '../../lib/use-query-view';
import { useTableState } from '../../lib/use-table-state';
import { useRepoLifecycle } from './use-delete-repo';
import { useRepos, type Repo, type RepoSort } from './use-repos';

const when = (iso: string) => new Date(iso).toLocaleString();

/** The repos that were deleted and wait to be restored, or removed for good by the nightly clean-up. */
export function DeletedRepos({ canChange }: { canChange: boolean }) {
  const toast = useToast();
  const lifecycle = useRepoLifecycle();
  const table = useTableState<RepoSort>({ sort: 'repoId' });
  const query = useRepos({ ...table.params, deleted: 'true' });
  const queryView = useQueryView(query);
  const [working, setWorking] = useState<string | undefined>();
  const [removing, setRemoving] = useState<Repo | undefined>();
  const page = query.data;
  const offset = (table.page - 1) * table.limit;

  const run = async (step: 'restore' | 'purge', repo: Repo) => {
    setWorking(repo.repoId);
    const outcome = await lifecycle(step, repo.repoId);
    setWorking(undefined);
    setRemoving(undefined);
    if (outcome.ok)
      toast.success(
        step === 'restore'
          ? `${repo.repoId} is back, with its brain. Scan it to bring it up to date.`
          : `${repo.repoId} was removed for good.`,
      );
    else toast.error(outcome.message);
  };

  const columns: Column<Repo, RepoSort>[] = [
    {
      id: 'repo',
      header: 'Repo',
      sortKey: 'repoId',
      render: (repo) => (
        <div>
          <p className="font-medium">{repo.repoId}</p>
          <p className="break-all text-sm text-fg-muted">{repo.gitUrl}</p>
        </div>
      ),
    },
    {
      id: 'deleted',
      header: 'Deleted',
      render: (repo) =>
        repo.deletedAt === null ? null : (
          <time dateTime={repo.deletedAt}>{when(repo.deletedAt)}</time>
        ),
    },
    {
      id: 'purge',
      header: 'Removed for good',
      render: (repo) =>
        repo.purgeAt === null ? null : <time dateTime={repo.purgeAt}>{when(repo.purgeAt)}</time>,
    },
    ...(canChange
      ? [
          {
            id: 'actions',
            header: 'Actions',
            render: (repo: Repo) => (
              <ActionsMenu
                label={`Actions for ${repo.repoId}`}
                busy={working === repo.repoId}
                items={[
                  { id: 'restore', label: 'Restore', onSelect: () => void run('restore', repo) },
                  {
                    id: 'purge',
                    label: 'Remove now',
                    danger: true,
                    separatorBefore: true,
                    onSelect: () => {
                      setRemoving(repo);
                    },
                  },
                ]}
              />
            ),
          } satisfies Column<Repo, RepoSort>,
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <p className="text-fg-muted">
        A deleted repo is hidden everywhere and can be restored until the date shown. Then the
        nightly clean-up removes it, with its brain, scans and reviews. The time is the setting
        Deleted Repos Kept.
      </p>
      <div className="flex flex-wrap items-end justify-between gap-3" data-testid="table-toolbar">
        <SearchBox label="Search deleted repos" onSearch={table.search} />
      </div>
      {page === undefined && queryView.pending && (
        <LoadingState label="Loading the deleted repos…" />
      )}
      {queryView.failure !== undefined && (
        <ErrorState
          title="Could Not Load the Deleted Repos"
          message={queryView.failure.message}
          onRetry={() => void query.refetch()}
          busy={query.isFetching}
        />
      )}
      {page !== undefined && page.items.length === 0 && (
        <EmptyState title={table.q === '' ? 'No Deleted Repos' : 'No Deleted Repos Match'}>
          {table.q === ''
            ? 'A repo you delete waits here until you restore it or it is removed.'
            : `No deleted repo has “${table.q}” in its id or clone URL.`}
        </EmptyState>
      )}
      {page !== undefined && page.items.length > 0 && (
        <DataTable
          caption="Deleted repos"
          columns={columns}
          rows={page.items}
          rowKey={(repo) => repo.repoId}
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
      {removing !== undefined && (
        <ConfirmDialog
          title={`Remove ${removing.repoId} for Good`}
          confirmLabel="Yes, remove it"
          busy={working !== undefined}
          onCancel={() => {
            setRemoving(undefined);
          }}
          onConfirm={() => void run('purge', removing)}
        >
          {removing.repoId} is removed now, with its brain, scans, reviews and findings. This cannot
          be undone. The audit log keeps the record.
        </ConfirmDialog>
      )}
    </div>
  );
}
