import { useNavigate, useSearchParams } from 'react-router';
import { ActionsMenu } from '../../components/actions-menu';
import { DataTable, type Column } from '../../components/data-table';
import { Pagination } from '../../components/pagination';
import { SearchBox } from '../../components/search-box';
import { EmptyState, ErrorState, LoadingState } from '../../components/states';
import { useQueryView } from '../../lib/use-query-view';
import { useTableState } from '../../lib/use-table-state';
import { Link } from 'react-router';
import {
  contractLink,
  kindWords,
  useContracts,
  type Contract,
  type ContractSort,
} from './use-uses';

/** The start of "who uses this?": the contracts that repos use, to search and open. */
export function UsesPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const start = params.get('q') ?? '';
  const table = useTableState<ContractSort>({ sort: 'consumerRepos', order: 'desc', q: start });
  const query = useContracts(table.params);
  const view = useQueryView(query);
  const page = query.data;
  const offset = (table.page - 1) * table.limit;

  const columns: Column<Contract, ContractSort>[] = [
    {
      id: 'contract',
      header: 'Contract',
      sortKey: 'contractId',
      render: (c) => (
        <Link to={contractLink(c.contractId)} className="font-medium underline">
          <code>{c.contractId}</code>
        </Link>
      ),
    },
    {
      id: 'provider',
      header: 'Provided By',
      sortKey: 'providerRepo',
      render: (c) => (
        <Link to={`/repos/${c.providerRepo}`} className="underline">
          {c.providerRepo}
        </Link>
      ),
    },
    { id: 'kind', header: 'Kind', sortKey: 'kind', render: (c) => kindWords(c.kind) },
    {
      id: 'repos',
      header: 'Repos Using It',
      sortKey: 'consumerRepos',
      render: (c) => c.consumerRepos,
    },
    { id: 'uses', header: 'Places', sortKey: 'uses', render: (c) => c.uses },
    {
      id: 'actions',
      header: 'Actions',
      render: (c) => (
        <ActionsMenu
          label={`Actions for ${c.contractId}`}
          items={[
            {
              id: 'users',
              label: 'View Users',
              onSelect: () => {
                void navigate(contractLink(c.contractId));
              },
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">Who Uses This</h1>
        <p className="text-fg-muted">
          Find a component, function or module that one repo provides, and see which repos use it
          and where. Only contracts that at least one repo uses are listed, the most used first.
        </p>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3" data-testid="table-toolbar">
        <SearchBox label="Search contracts" onSearch={table.search} initialValue={start} />
      </div>

      {page === undefined && view.pending && <LoadingState label="Loading the contracts…" />}
      {view.failure !== undefined && (
        <ErrorState
          title="Could Not Load the Contracts"
          message={view.failure.message}
          onRetry={() => void query.refetch()}
          busy={query.isFetching}
        />
      )}
      {page !== undefined && page.items.length === 0 && (
        <EmptyState title={table.q !== '' ? 'No Contracts Match' : 'No Contracts Used Yet'}>
          {table.q !== ''
            ? 'No contract matches the search.'
            : 'Contracts appear here once repos are scanned and one of them uses what another provides.'}
        </EmptyState>
      )}
      {page !== undefined && page.items.length > 0 && (
        <DataTable
          caption="Contracts"
          columns={columns}
          rows={page.items}
          rowKey={(c) => c.contractId}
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
    </div>
  );
}
