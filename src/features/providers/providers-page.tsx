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
import { AddProviderForm } from './add-provider-form';
import { ProvidersTable } from './providers-table';
import { RolesSection } from './roles-section';
import { useProviders, type ProviderSort } from './use-providers';

export function ProvidersPage() {
  const session = useSession();
  const isAdmin = session.status === 'signed-in' && hasRole(session.role, 'admin');
  const table = useTableState<ProviderSort>({ sort: 'name' });
  const query = useProviders(table.params);
  const [adding, setAdding] = useState(false);
  const page = query.data;
  const offset = (table.page - 1) * table.limit;

  const queryView = useQueryView(query);
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold">AI Providers</h1>
          <ul className="list-disc pl-5 text-sm text-fg-muted">
            <li>
              <b>Manage & Assign:</b> Add or remove providers to control which models review your
              code, and assign roles to define their purpose.
            </li>
            <li>
              <b>Fallback Order:</b> If multiple providers share a role, the hub tries them in order
              until one responds.
            </li>
            <li>
              <b>Self-Hosting:</b> Add a self-hosted provider to keep code reviews within your own
              network instead of using public providers.{' '}
            </li>
            <li>
              <b>Updating Settings:</b> Provider settings cannot be edited. To make changes, delete
              the provider and add it again.
            </li>
          </ul>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3" data-testid="table-toolbar">
          <SearchBox label="Search providers" onSearch={table.search} />
          {isAdmin && (
            <button
              type="button"
              className={`${buttonClass} gap-2`}
              onClick={() => {
                setAdding(true);
              }}
            >
              <PlusIcon />
              Add provider
            </button>
          )}
        </div>

        {page === undefined && queryView.pending && <LoadingState label="Loading the providers…" />}
        {queryView.failure !== undefined && (
          <ErrorState
            title="Could Not Load the Providers"
            message={queryView.failure.message}
            onRetry={() => void query.refetch()}
            busy={query.isFetching}
          />
        )}
        {page !== undefined && page.items.length === 0 && (
          <EmptyState title={table.q === '' ? 'No Providers Yet' : 'No Providers Match'}>
            {table.q === ''
              ? 'Add a provider so the hub has a model to ask.'
              : `No provider has “${table.q}” in its name or model.`}
          </EmptyState>
        )}
        {page !== undefined && page.items.length > 0 && (
          <ProvidersTable
            providers={page.items}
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
      </div>

      <RolesSection canChange={isAdmin} />

      {adding && (
        <Dialog
          title="Add Provider"
          variant="drawer"
          onClose={() => {
            setAdding(false);
          }}
        >
          <AddProviderForm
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
