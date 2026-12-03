import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ActionsMenu, type ActionItem } from '../../components/actions-menu';
import { DataTable, type Column, type SortOrder } from '../../components/data-table';
import { SpinnerIcon } from '../../components/icons';
import { useToast } from '../../components/toast';
import { scanStatus, useRetryScan, type Scan, type ScanSort } from './use-scans';

const when = (iso: string) => new Date(iso).toLocaleString();

/** The scans, as a table. Sorting is optional, for the short list on a repo's page. */
export function ScansTable({
  scans,
  sort,
  order,
  onSort,
  busy,
  canRetry,
  caption = 'Scans',
  showRepo = true,
}: {
  scans: readonly Scan[];
  sort?: ScanSort;
  order?: SortOrder;
  onSort?: (key: ScanSort) => void;
  busy: boolean;
  /** Admins can run a scan again. */
  canRetry: boolean;
  caption?: string;
  /** Left out on a repo's own page, where every scan is of that repo. */
  showRepo?: boolean;
}) {
  const toast = useToast();
  const navigate = useNavigate();
  const retry = useRetryScan();
  const [working, setWorking] = useState(false);

  const runAgain = async (scan: Scan) => {
    setWorking(true);
    const outcome = await retry(scan);
    setWorking(false);
    if (!outcome.ok) toast.error(outcome.message);
    else if (outcome.queued)
      toast.success(`Scan of ${scan.repoId} at ${scan.sha.slice(0, 7)} queued again.`);
    else toast.info(`The scan of ${scan.repoId} at ${scan.sha.slice(0, 7)} is already waiting.`);
  };

  const actionsOf = (scan: Scan): ActionItem[] => [
    ...(canRetry && (scan.status === 'dead' || scan.status === 'succeeded')
      ? [
          {
            id: 'retry',
            label: scan.status === 'dead' ? 'Retry' : 'Scan again',
            onSelect: () => void runAgain(scan),
          },
        ]
      : []),
    // On a repo's own page every scan is of that repo, so a link to it would lead to where you are.
    ...(showRepo
      ? [
          {
            id: 'repo',
            label: 'View repo',
            onSelect: () => {
              void navigate(`/repos/${scan.repoId}`);
            },
          },
        ]
      : []),
  ];
  const anyActions = scans.some((scan) => actionsOf(scan).length > 0);

  const columns: Column<Scan, ScanSort>[] = [
    ...(showRepo
      ? [
          {
            id: 'repo',
            header: 'Repo',
            sortKey: 'repoId',
            render: (scan: Scan) => (
              <Link to={`/repos/${scan.repoId}`} className="font-medium underline">
                {scan.repoId}
              </Link>
            ),
          } satisfies Column<Scan, ScanSort>,
        ]
      : []),
    {
      id: 'commit',
      header: 'Commit',
      render: (scan) => <code title={scan.sha}>{scan.sha.slice(0, 7)}</code>,
    },
    {
      id: 'type',
      header: 'Type',
      render: (scan) => (scan.type === 'full' ? 'Full' : 'Incremental'),
    },
    {
      id: 'status',
      header: 'Status',
      sortKey: 'status',
      render: (scan) => (
        <span className="inline-flex items-center gap-2" data-status={scan.status}>
          {scanStatus(scan.status)}
          {scan.status === 'running' && <SpinnerIcon />}
        </span>
      ),
    },
    { id: 'attempts', header: 'Attempts', sortKey: 'attempts', render: (scan) => scan.attempts },
    {
      id: 'error',
      header: 'Error',
      render: (scan) =>
        scan.error === undefined ? (
          <span className="text-fg-muted">None</span>
        ) : (
          <div className="max-w-md">
            <p className="font-medium">{scan.error.code}</p>
            <p className="text-sm text-fg-muted">{scan.error.message}</p>
          </div>
        ),
    },
    {
      id: 'updated',
      header: 'Updated',
      sortKey: 'updatedAt',
      render: (scan) => <time dateTime={scan.updatedAt}>{when(scan.updatedAt)}</time>,
    },
    // Left out when no scan has an action, such as a viewer on a repo's own page.
    ...(anyActions
      ? [
          {
            id: 'actions',
            header: 'Actions',
            render: (scan: Scan) =>
              actionsOf(scan).length === 0 ? (
                <span className="text-fg-muted">None</span>
              ) : (
                <ActionsMenu
                  label={`Actions for the scan of ${scan.repoId} at ${scan.sha.slice(0, 7)}`}
                  items={actionsOf(scan)}
                  busy={working}
                />
              ),
          } satisfies Column<Scan, ScanSort>,
        ]
      : []),
  ];

  return (
    <DataTable
      caption={caption}
      columns={columns}
      rows={scans}
      rowKey={(scan) => `${scan.repoId}:${scan.sha}:${scan.type}`}
      {...(sort !== undefined && { sort })}
      {...(order !== undefined && { order })}
      {...(onSort !== undefined && { onSort })}
      busy={busy || working}
    />
  );
}
