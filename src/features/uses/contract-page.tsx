import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ActionsMenu } from '../../components/actions-menu';
import { DataTable, type Column } from '../../components/data-table';
import { AlertIcon } from '../../components/icons';
import { Pagination } from '../../components/pagination';
import { EmptyState, ErrorState, LoadingState } from '../../components/states';
import { useQueryView } from '../../lib/use-query-view';
import { useTableState } from '../../lib/use-table-state';
import { PlacesDialog } from './places-dialog';
import { kindWords, useConsumers, type Consumer } from './use-uses';

type Indirect = NonNullable<ReturnType<typeof useConsumers>['data']>['transitive'];

const inRangeWords = (inRange: boolean | undefined) =>
  inRange === undefined ? 'Not applicable' : inRange ? 'Yes' : 'No, pinned below';

/** One contract: what it is, who uses it and where, and (if asked) who uses it through others. */
export function ContractPage() {
  const [params] = useSearchParams();
  const contractId = params.get('id') ?? '';
  const [indirect, setIndirect] = useState(false);
  const [viewing, setViewing] = useState<Consumer | undefined>();
  const table = useTableState<'repo'>({ sort: 'repo' });
  const query = useConsumers({
    contractId,
    transitive: indirect,
    limit: table.limit,
    ...(table.params.cursor !== undefined && { cursor: table.params.cursor }),
  });
  const view = useQueryView(query);
  const data = query.data;
  const offset = (table.page - 1) * table.limit;

  const columns: Column<Consumer, never>[] = [
    {
      id: 'repo',
      header: 'Repo',
      render: (c) => (
        <Link to={`/repos/${c.repo}`} className="font-medium underline">
          {c.repo}
        </Link>
      ),
    },
    { id: 'package', header: 'Package Path', render: (c) => <code>{c.packagePath}</code> },
    { id: 'version', header: 'Brain Version', render: (c) => c.version },
    { id: 'range', header: 'In Range', render: (c) => inRangeWords(c.inRange) },
    { id: 'places', header: 'Places', render: (c) => c.usages.length },
    {
      id: 'actions',
      header: 'Actions',
      render: (c) => (
        <ActionsMenu
          label={`Actions for ${c.repo} ${c.packagePath}`}
          items={[
            {
              id: 'places',
              label: 'View Places',
              onSelect: () => {
                setViewing(c);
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
        <p>
          <Link to="/uses" className="underline">
            Back to Who Uses This
          </Link>
        </p>
        <h1 className="text-2xl font-semibold">Who Uses This Contract</h1>
        <p className="text-fg-muted">
          Every tracked repo that uses it, with the file and line of each use.
        </p>
      </div>

      {data === undefined && view.pending && <LoadingState label="Loading the users…" />}
      {view.failure !== undefined && (
        <ErrorState
          title="Could Not Load the Users"
          message={view.failure.message}
          onRetry={() => void query.refetch()}
          busy={query.isFetching}
        />
      )}

      {data !== undefined && (
        <>
          <dl
            className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 rounded-lg border border-border bg-surface-muted p-4"
            aria-label="The contract"
          >
            <dt className="text-fg-muted">Contract</dt>
            <dd>
              <code className="break-all">{data.contract.contractId}</code>
            </dd>
            <dt className="text-fg-muted">Kind</dt>
            <dd>{kindWords(data.contract.kind)}</dd>
            <dt className="text-fg-muted">Provided By</dt>
            <dd>
              <Link to={`/repos/${data.contract.providerRepo}`} className="underline">
                {data.contract.providerRepo}
              </Link>{' '}
              at brain version {data.contract.providerVersion}
            </dd>
            <dt className="text-fg-muted">Defined At</dt>
            <dd>
              <code>
                {data.contract.location.path}:{data.contract.location.line}
              </code>
            </dd>
            <dt className="text-fg-muted">Confidence</dt>
            <dd>{data.contract.confidence === 'high' ? 'High' : 'Possible'}</dd>
          </dl>

          {data.warnings.length > 0 && (
            <ul className="flex flex-col gap-2" aria-label="Warnings">
              {data.warnings.map((w) => (
                <li
                  key={w.code}
                  className="flex items-start gap-2 rounded-lg border border-warning p-3 text-warning"
                >
                  <AlertIcon />
                  <span className="text-fg">{w.message}</span>
                </li>
              ))}
            </ul>
          )}

          <label className="flex min-h-11 items-center gap-3 self-start">
            <input
              type="checkbox"
              className="size-5"
              checked={indirect}
              onChange={(e) => {
                setIndirect(e.target.checked);
                table.firstPage();
              }}
            />
            Also Show Indirect Users
          </label>

          {data.consumers.length === 0 ? (
            <EmptyState title="Nobody Uses It">
              No tracked repo uses this contract. Repos that are not tracked yet are not counted.
            </EmptyState>
          ) : (
            <DataTable
              caption="Users"
              columns={columns}
              rows={data.consumers}
              rowKey={(c) => `${c.repo}:${c.packagePath}`}
              busy={query.isFetching}
            />
          )}
          <Pagination
            from={offset + 1}
            to={offset + data.consumers.length}
            total={data.totalConsumers}
            pageSize={table.limit}
            hasPrevious={table.page > 1}
            hasNext={data.nextCursor !== null}
            busy={query.isFetching}
            onPrevious={table.previous}
            onNext={() => {
              if (data.nextCursor !== null) table.next(data.nextCursor);
            }}
            onPageSize={table.setLimit}
          />

          {indirect && <IndirectUsers indirect={data.transitive} />}
        </>
      )}

      {viewing !== undefined && (
        <PlacesDialog
          consumer={viewing}
          onClose={() => {
            setViewing(undefined);
          }}
        />
      )}
    </div>
  );
}

function IndirectUsers({ indirect }: { indirect: Indirect }) {
  if (indirect === undefined) return null;
  const columns: Column<
    Indirect extends undefined ? never : NonNullable<Indirect>['consumers'][number],
    never
  >[] = [
    {
      id: 'repo',
      header: 'Repo',
      render: (c) => (
        <Link to={`/repos/${c.repo}`} className="font-medium underline">
          {c.repo}
        </Link>
      ),
    },
    { id: 'depth', header: 'Links Away', render: (c) => c.depth },
    {
      id: 'via',
      header: 'Through',
      render: (c) => (
        <ol className="flex flex-col gap-1 text-sm">
          {c.via.map((id) => (
            <li key={id}>
              <code className="break-all">{id}</code>
            </li>
          ))}
        </ol>
      ),
    },
    { id: 'places', header: 'Places', render: (c) => c.usages.length },
  ];
  return (
    <section className="flex flex-col gap-3" aria-label="Indirect users">
      <h2 className="text-lg font-semibold">Indirect Users</h2>
      <p className="text-fg-muted">
        Repos that use something a direct user offers from a file where it uses this contract, so a
        change here may reach them. They are at risk, not certain.
      </p>
      {indirect.truncated && (
        <p role="status" className="text-warning">
          The search stopped at a limit, so there may be more.
        </p>
      )}
      {indirect.consumers.length === 0 ? (
        <p>No indirect users within {indirect.maxDepth} links.</p>
      ) : (
        <DataTable
          caption="Indirect users"
          columns={columns}
          rows={indirect.consumers}
          rowKey={(c) => `${c.repo}:${c.packagePath}:${c.via.join('>')}`}
          busy={false}
        />
      )}
    </section>
  );
}
