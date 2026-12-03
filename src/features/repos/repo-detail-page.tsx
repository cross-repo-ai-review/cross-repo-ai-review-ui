import { useState } from 'react';
import { useQueryView } from '../../lib/use-query-view';
import { Link, useParams } from 'react-router';
import { DataTable, type Column } from '../../components/data-table';
import { Button, buttonClass } from '../../components/form';
import { Pagination } from '../../components/pagination';
import { EmptyState, ErrorState, LoadingState } from '../../components/states';
import { hasRole } from '../../lib/roles';
import { useTableState } from '../../lib/use-table-state';
import { ProblemFiles, UnsupportedParts } from './repo-problems';
import { ScansTable } from '../scans/scans-table';
import { useSession } from '../session/session';
import { brainStatus } from './repos-table';
import { useRepoDetail, useVersions, type RepoDetail, type Version } from './use-repo-detail';
import { useScanNow } from './use-scan-now';

const when = (iso: string) => new Date(iso).toLocaleString();
const list = (items: readonly string[]) => (items.length === 0 ? 'None' : items.join(', '));

type Stack = NonNullable<RepoDetail['stack']>['packages'][number];

const stackColumns: Column<Stack, never>[] = [
  { id: 'path', header: 'Path', render: (p) => <code>{p.path === '' ? '.' : p.path}</code> },
  { id: 'languages', header: 'Languages', render: (p) => list(p.languages) },
  { id: 'runtimes', header: 'Runtimes', render: (p) => list(p.runtimes) },
  { id: 'frameworks', header: 'Frameworks', render: (p) => list(p.frameworks) },
  { id: 'bundler', header: 'Bundler', render: (p) => p.bundler ?? 'None' },
  { id: 'federation', header: 'Module federation', render: (p) => p.federation ?? 'None' },
  { id: 'manager', header: 'Package manager', render: (p) => p.packageManager ?? 'None' },
  { id: 'extractors', header: 'Extractors', render: (p) => list(p.extractors) },
];

const versionColumns: Column<Version, never>[] = [
  {
    id: 'version',
    header: 'Version',
    render: (v) => (
      <span className="font-medium">
        {v.version}
        {v.current && <span className="ml-2 font-normal text-fg-muted">(in use)</span>}
      </span>
    ),
  },
  {
    id: 'commit',
    header: 'Commit',
    render: (v) => <code title={v.commitSha}>{v.commitSha.slice(0, 7)}</code>,
  },
  {
    id: 'scanned',
    header: 'Scanned',
    render: (v) => <time dateTime={v.scannedAt}>{when(v.scannedAt)}</time>,
  },
  { id: 'exposes', header: 'Exposes', render: (v) => v.counts.exposes },
  { id: 'consumes', header: 'Consumes', render: (v) => v.counts.consumes },
  { id: 'problems', header: 'Problems', render: (v) => v.counts.problems },
];

function Versions({ repoId }: { repoId: string }) {
  const table = useTableState<'version'>({ sort: 'version' });
  const query = useVersions(repoId, {
    limit: table.limit,
    ...(table.params.cursor !== undefined && { cursor: table.params.cursor }),
  });
  const page = query.data;
  const offset = (table.page - 1) * table.limit;
  const queryView = useQueryView(query);
  return (
    <section aria-labelledby="versions" className="flex flex-col gap-3">
      <h2 id="versions" className="text-lg font-semibold">
        Versions
      </h2>
      {page === undefined && queryView.pending && <LoadingState label="Loading the versions…" />}
      {queryView.failure !== undefined && (
        <ErrorState
          title="Could Not Load the Versions"
          message={queryView.failure.message}
          onRetry={() => void query.refetch()}
          busy={query.isFetching}
        />
      )}
      {page !== undefined && page.items.length === 0 && (
        <EmptyState title="No Versions Yet">
          A version is made each time a scan finishes, so there is none before the first scan.
        </EmptyState>
      )}
      {page !== undefined && page.items.length > 0 && (
        <DataTable
          caption="Versions"
          columns={versionColumns}
          rows={page.items}
          rowKey={(v) => String(v.version)}
          busy={query.isFetching}
        />
      )}
      {page !== undefined && page.total > 0 && (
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
    </section>
  );
}

export function RepoDetailPage() {
  const { repoId = '' } = useParams();
  const session = useSession();
  const isAdmin = session.status === 'signed-in' && hasRole(session.role, 'admin');
  const query = useRepoDetail(repoId);
  const scanTracked = useScanNow();
  const [scanning, setScanning] = useState(false);
  const repo = query.data;

  const queryView = useQueryView(query);
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-2">
          <p>
            <Link to="/repos" className="underline">
              Back to repos
            </Link>
          </p>
          <h1 className="text-2xl font-semibold">Brain Status</h1>
          <p className="text-fg-muted">
            Where the brain of this repo stands, what a scan detected in it, and its versions and
            latest scans.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link to={`/repos/${encodeURIComponent(repoId)}/config`} className={buttonClass}>
            Repo config
          </Link>
          {isAdmin && repo?.enabled === true && (
            <Button
              type="button"
              busy={scanning}
              onClick={() => {
                setScanning(true);
                void scanTracked(repoId).then(() => {
                  setScanning(false);
                });
              }}
            >
              Scan now
            </Button>
          )}
        </div>
      </div>

      {queryView.pending && <LoadingState label="Loading the repo…" />}
      {queryView.failure !== undefined && (
        <ErrorState
          title="Could Not Load the Repo"
          message={queryView.failure.message}
          onRetry={() => void query.refetch()}
          busy={query.isFetching}
        />
      )}

      {repo !== undefined && (
        <>
          <section aria-labelledby="the-brain" className="flex flex-col gap-3">
            <h2 id="the-brain" className="text-lg font-semibold">
              The Brain
            </h2>
            <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2">
              <dt className="text-fg-muted">Repo</dt>
              <dd>
                <span className="font-medium">{repo.repoId}</span>{' '}
                <span className="text-fg-muted">
                  {repo.enabled ? 'Enabled' : 'Disabled'}, tracking {repo.trackedBranch}
                </span>
              </dd>
              <dt className="text-fg-muted">Clone URL</dt>
              <dd className="break-all">{repo.gitUrl}</dd>
              <dt className="text-fg-muted">State</dt>
              <dd>{brainStatus(repo.brain)}</dd>
              <dt className="text-fg-muted">Commit</dt>
              <dd>
                {repo.brain.commitSha === null ? (
                  'None yet'
                ) : (
                  <code>{repo.brain.commitSha.slice(0, 7)}</code>
                )}
              </dd>
              <dt className="text-fg-muted">Last scanned</dt>
              <dd>
                {repo.scannedAt === null ? (
                  'Never'
                ) : (
                  <time dateTime={repo.scannedAt}>{when(repo.scannedAt)}</time>
                )}
              </dd>
              <dt className="text-fg-muted">Found in this version</dt>
              <dd>
                {repo.counts === null
                  ? 'Nothing yet'
                  : `${String(repo.counts.exposes)} exposed, ${String(repo.counts.consumes)} consumed, ${String(repo.counts.problems)} problems`}
              </dd>
            </dl>
          </section>

          <section aria-labelledby="stack" className="flex flex-col gap-3">
            <h2 id="stack" className="text-lg font-semibold">
              Detected Stack
            </h2>
            {repo.stack === null || repo.stack.packages.length === 0 ? (
              <p className="text-fg-muted">Nothing detected yet. A scan has to finish first.</p>
            ) : (
              <DataTable
                caption="Detected stack"
                columns={stackColumns}
                rows={repo.stack.packages}
                rowKey={(p) => p.path}
                busy={false}
              />
            )}
          </section>

          <UnsupportedParts unsupported={repo.stack?.unsupported ?? []} />

          <ProblemFiles repoId={repoId} count={repo.counts?.problems ?? 0} />

          <Versions repoId={repoId} />

          <section aria-labelledby="recent-scans" className="flex flex-col gap-3">
            <h2 id="recent-scans" className="text-lg font-semibold">
              Recent Scans
            </h2>
            {repo.recentScans.length === 0 ? (
              <p className="text-fg-muted">No scan has run for this repo yet.</p>
            ) : (
              <ScansTable
                scans={repo.recentScans}
                busy={query.isFetching}
                canRetry={isAdmin}
                caption="Recent scans"
                showRepo={false}
              />
            )}
            <p>
              <Link to={`/scans?q=${encodeURIComponent(repo.repoId)}`} className="underline">
                All scans of this repo
              </Link>
            </p>
          </section>
        </>
      )}
    </div>
  );
}
