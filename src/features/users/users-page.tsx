import { useState } from 'react';
import { useQueryView } from '../../lib/use-query-view';
import { Dialog } from '../../components/dialog';
import { PlusIcon } from '../../components/icons';
import { Pagination } from '../../components/pagination';
import { SearchBox } from '../../components/search-box';
import { EmptyState, ErrorState, LoadingState } from '../../components/states';
import { buttonClass } from '../../components/form';
import { useTableState } from '../../lib/use-table-state';
import { useEmailReadiness } from '../email/use-email-readiness';
import { AddUserForm } from './add-user-form';
import { EmailWarning } from './email-warning';
import { useUsers, type UserSort } from './use-users';
import { UsersTable } from './users-table';

export function UsersPage() {
  const table = useTableState<UserSort>({ sort: 'username' });
  const query = useUsers(table.params);
  const [adding, setAdding] = useState(false);
  const email = useEmailReadiness();
  const emailReady = email.state === 'ready';
  const page = query.data;
  const offset = (table.page - 1) * table.limit;

  const queryView = useQueryView(query);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">People</h1>
        <p className="text-fg-muted">
          Everyone who can log in. Add a person by email address and the hub emails them a temporary
          password, they choose their own at the first login. Email must be set up first, and its
          test email must have passed.
        </p>
      </div>

      <EmailWarning readiness={email} id="email-warning" />

      <div className="flex flex-wrap items-end justify-between gap-3" data-testid="table-toolbar">
        <SearchBox label="Search people" onSearch={table.search} />
        <button
          type="button"
          className={`${buttonClass} gap-2`}
          disabled={!emailReady}
          aria-describedby={emailReady || email.state === 'checking' ? undefined : 'email-warning'}
          onClick={() => {
            setAdding(true);
          }}
        >
          <PlusIcon />
          Add person
        </button>
      </div>

      {page === undefined && queryView.pending && <LoadingState label="Loading the people…" />}
      {queryView.failure !== undefined && (
        <ErrorState
          title="Could Not Load the People"
          message={queryView.failure.message}
          onRetry={() => void query.refetch()}
          busy={query.isFetching}
        />
      )}
      {page !== undefined && page.items.length === 0 && (
        <EmptyState title={table.q === '' ? 'Nobody Yet' : 'Nobody Matches'}>
          {table.q === '' ? undefined : `No one has “${table.q}” in their email address or name.`}
        </EmptyState>
      )}
      {page !== undefined && page.items.length > 0 && (
        <UsersTable
          users={page.items}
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

      {adding && (
        <Dialog
          title="Add Person"
          variant="drawer"
          onClose={() => {
            setAdding(false);
          }}
        >
          <AddUserForm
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
