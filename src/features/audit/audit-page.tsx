import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { ActionsMenu } from '../../components/actions-menu';
import { DataTable, type Column } from '../../components/data-table';
import { Dialog, DialogActions } from '../../components/dialog';
import { buttonClass } from '../../components/form';
import { AlertIcon, CheckCircleIcon, InfoIcon } from '../../components/icons';
import { Pagination } from '../../components/pagination';
import { SearchBox } from '../../components/search-box';
import { EmptyState, ErrorState, LoadingState } from '../../components/states';
import { useTableState } from '../../lib/use-table-state';
import { outcomeWords, useAudit, type AuditEntry, type AuditSort } from './use-audit';

const when = (iso: string) => new Date(iso).toLocaleString();

const outcomeLook: Record<AuditEntry['outcome'], { tone: string; icon: React.ReactNode }> = {
  succeeded: { tone: 'text-success', icon: <CheckCircleIcon /> },
  failed: { tone: 'text-danger', icon: <AlertIcon /> },
  started: { tone: 'text-warning', icon: <InfoIcon /> },
};

/** Who did what and when, newest first. Open to auditors and admins. */
export function AuditPage() {
  const [params] = useSearchParams();
  const start = params.get('q') ?? '';
  const table = useTableState<AuditSort>({ sort: 'at', order: 'desc', q: start });
  const query = useAudit(table.params);
  const [viewing, setViewing] = useState<AuditEntry | undefined>();
  const page = query.data;
  const offset = (table.page - 1) * table.limit;

  const columns: Column<AuditEntry, AuditSort>[] = [
    {
      id: 'when',
      header: 'When',
      sortKey: 'at',
      render: (e) => <time dateTime={e.at}>{when(e.at)}</time>,
    },
    { id: 'person', header: 'Person', sortKey: 'actor', render: (e) => e.actor },
    { id: 'action', header: 'Action', sortKey: 'action', render: (e) => <code>{e.action}</code> },
    {
      id: 'target',
      header: 'Target',
      render: (e) => (
        <span>
          <span className="text-fg-muted">{e.target.type} </span>
          {e.target.id}
        </span>
      ),
    },
    {
      id: 'outcome',
      header: 'Outcome',
      sortKey: 'outcome',
      render: (e) => (
        <span
          data-outcome={e.outcome}
          className={`inline-flex items-center gap-2 font-medium ${outcomeLook[e.outcome].tone}`}
        >
          {outcomeLook[e.outcome].icon}
          {outcomeWords(e.outcome)}
        </span>
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      render: (e) => (
        <ActionsMenu
          label={`Actions for ${e.action} at ${when(e.at)}`}
          items={[
            {
              id: 'view',
              label: 'View Details',
              onSelect: () => {
                setViewing(e);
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
        <h1 className="text-2xl font-semibold">Audit Log</h1>
        <p className="text-fg-muted">
          Who did what and when, newest first. The hub writes each entry before it runs the action,
          so one marked Started, not finished did not complete. Entries are never changed or
          deleted.
        </p>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3" data-testid="table-toolbar">
        <SearchBox label="Search the audit log" onSearch={table.search} initialValue={start} />
      </div>

      {page === undefined && query.isPending && <LoadingState label="Loading the audit log…" />}
      {query.isError && (
        <ErrorState
          title="Could Not Load the Audit Log"
          message={query.error.message}
          onRetry={() => void query.refetch()}
        />
      )}
      {page !== undefined && page.items.length === 0 && (
        <EmptyState title={table.q !== '' ? 'No Entries Match' : 'No Entries Yet'}>
          {table.q !== ''
            ? 'No entry matches the search. It looks in the person, the action and the target.'
            : 'Entries appear here as soon as someone changes something or logs in.'}
        </EmptyState>
      )}
      {page !== undefined && page.items.length > 0 && (
        <DataTable
          caption="Audit log"
          columns={columns}
          rows={page.items}
          rowKey={(e) => e.id}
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

      {viewing !== undefined && (
        <Dialog
          title="Audit Entry"
          onClose={() => {
            setViewing(undefined);
          }}
        >
          <div className="flex flex-1 flex-col gap-4">
            <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2">
              <Row name="Person" value={viewing.actor} />
              <Row name="Action" value={viewing.action} />
              <Row name="Target" value={`${viewing.target.type} ${viewing.target.id}`} />
              <Row name="Outcome" value={outcomeWords(viewing.outcome)} />
              {viewing.error !== undefined && <Row name="Error" value={viewing.error.code} />}
              {viewing.reason !== undefined && <Row name="Reason" value={viewing.reason} />}
              <Row name="Started" value={when(viewing.at)} />
              {viewing.finishedAt !== undefined && (
                <Row name="Finished" value={when(viewing.finishedAt)} />
              )}
              {viewing.ip !== undefined && <Row name="Address" value={viewing.ip} />}
              <Row name="Request" value={viewing.requestId} />
            </dl>
            {viewing.details !== undefined && (
              <div>
                <p className="font-medium">Changes</p>
                <pre
                  data-testid="audit-details"
                  className="mt-1 overflow-x-auto rounded-md border border-border bg-surface-muted p-3 text-sm"
                >
                  {JSON.stringify(viewing.details, null, 2)}
                </pre>
              </div>
            )}
            <DialogActions>
              <button
                type="button"
                className={buttonClass}
                onClick={() => {
                  setViewing(undefined);
                }}
              >
                Close
              </button>
            </DialogActions>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function Row({ name, value }: { name: string; value: string }) {
  return (
    <>
      <dt className="text-fg-muted">{name}</dt>
      <dd className="break-words">{value}</dd>
    </>
  );
}
