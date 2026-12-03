import { useSearchParams } from 'react-router';
import { useQueryView } from '../../lib/use-query-view';
import { SelectField } from '../../components/form';
import { Pagination } from '../../components/pagination';
import { SearchBox } from '../../components/search-box';
import { EmptyState, ErrorState, LoadingState } from '../../components/states';
import { hasRole } from '../../lib/roles';
import { useTableState } from '../../lib/use-table-state';
import { useSession } from '../session/session';
import { ScansTable } from './scans-table';
import { useScans, type ScanSort, type ScanStatus } from './use-scans';
import { useState } from 'react';

const statusOptions = [
  { value: '', label: 'All' },
  { value: 'queued', label: 'Queued' },
  { value: 'running', label: 'Running' },
  { value: 'succeeded', label: 'Succeeded' },
  { value: 'dead', label: 'Failed, needs attention' },
] as const;

export function ScansPage() {
  const session = useSession();
  const canRetry = session.status === 'signed-in' && hasRole(session.role, 'admin');
  const [params] = useSearchParams();
  const start = params.get('q') ?? '';
  const table = useTableState<ScanSort>({ sort: 'updatedAt', order: 'desc', q: start });
  const [status, setStatus] = useState<ScanStatus | ''>('');
  const query = useScans({ ...table.params, ...(status !== '' && { status }) });
  const page = query.data;
  const offset = (table.page - 1) * table.limit;
  const filtered = table.q !== '' || status !== '';

  const queryView = useQueryView(query);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">Scans</h1>
        <p className="text-fg-muted">
          Every scan the hub has run or queued, newest change first. A scan that failed for good
          needs someone to look at it, and an admin can retry it.
        </p>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3" data-testid="table-toolbar">
        <SearchBox label="Search scans" onSearch={table.search} initialValue={start} />
        <SelectField
          label="Status"
          name="scan-status"
          value={status}
          options={statusOptions}
          onChange={(e) => {
            setStatus(e.target.value as ScanStatus | '');
            table.firstPage();
          }}
        />
      </div>

      {page === undefined && queryView.pending && <LoadingState label="Loading the scans…" />}
      {queryView.failure !== undefined && (
        <ErrorState
          title="Could Not Load the Scans"
          message={queryView.failure.message}
          onRetry={() => void query.refetch()}
          busy={query.isFetching}
        />
      )}
      {page !== undefined && page.items.length === 0 && (
        <EmptyState title={filtered ? 'No Scans Match' : 'No Scans Yet'}>
          {filtered
            ? 'No scan matches the search and the status.'
            : 'A scan is queued when a repo is added and scanned, or when a push arrives.'}
        </EmptyState>
      )}
      {page !== undefined && page.items.length > 0 && (
        <ScansTable
          scans={page.items}
          sort={table.sort}
          order={table.order}
          onSort={table.sortBy}
          busy={query.isFetching}
          canRetry={canRetry}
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
