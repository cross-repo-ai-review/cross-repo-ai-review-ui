import { useState } from 'react';
import { useQueryView } from '../../lib/use-query-view';
import { Link } from 'react-router';
import { ActionsMenu, type ActionItem } from '../../components/actions-menu';
import { DataTable, type Column } from '../../components/data-table';
import { Dialog, DialogActions } from '../../components/dialog';
import { buttonClass, Button } from '../../components/form';
import { AlertIcon, CheckCircleIcon, InfoIcon, MinusCircleIcon } from '../../components/icons';
import { ErrorState, LoadingState } from '../../components/states';
import { useToast } from '../../components/toast';
import { GUIDE_URL, helpFor } from './help';
import {
  statusLabel,
  usePollNow,
  useSystemStatus,
  type Component,
  type SystemStatus,
} from './use-system';

const icons: Record<Component['status'], React.ReactNode> = {
  up: <CheckCircleIcon />,
  degraded: <InfoIcon />,
  down: <AlertIcon />,
  'not-configured': <MinusCircleIcon />,
  off: <MinusCircleIcon />,
};

/** Running is green and Down is red, Late or slow is amber, the rest stay quiet. */
const tones: Record<Component['status'], string> = {
  up: 'text-success',
  degraded: 'text-warning',
  down: 'text-danger',
  'not-configured': 'text-fg-muted',
  off: 'text-fg-muted',
};

const overallWords: Record<SystemStatus['overall'], string> = {
  ok: 'Everything the hub needs is running.',
  degraded: 'Something is late or cannot be read. Look at the rows marked Late or slow.',
  down: 'Something the hub needs is down. Scans and reviews may not run until it is fixed.',
};

/** Parts that the poll helps with: it finds missed pushes and puts lost scans back on the queue. */
const pollable = new Set<Component['id']>(['queue', 'change-detection', 'worker']);

export function SystemPage() {
  const query = useSystemStatus();
  const pollNow = usePollNow();
  const toast = useToast();
  const [helping, setHelping] = useState<Component | undefined>();
  const [working, setWorking] = useState(false);
  const status = query.data;

  const runPoll = async () => {
    setWorking(true);
    const outcome = await pollNow();
    setWorking(false);
    if (!outcome.ok) {
      toast.error(outcome.message);
      return;
    }
    const { report } = outcome;
    const found = `checked ${String(report.checked)} repos, queued ${String(report.queued)} scans`;
    if (report.failed.length > 0)
      toast.error(
        `Poll finished, ${found}, but ${String(report.failed.length)} could not be checked: ${report.failed
          .map((f) => `${f.repoId} (${f.code})`)
          .join(', ')}.`,
      );
    else toast.success(`Poll finished, ${found}.`);
  };

  const actionsOf = (part: Component): ActionItem[] => [
    { id: 'check', label: 'Check again', onSelect: () => void query.refetch() },
    ...(helpFor(part) !== undefined
      ? [
          {
            id: 'fix',
            label: 'How to fix it',
            onSelect: () => {
              setHelping(part);
            },
          },
        ]
      : []),
    ...(pollable.has(part.id)
      ? [{ id: 'poll', label: 'Run poll now', onSelect: () => void runPoll() }]
      : []),
  ];

  const columns: Column<Component, never>[] = [
    { id: 'part', header: 'Part', render: (p) => <span className="font-medium">{p.name}</span> },
    {
      id: 'status',
      header: 'Status',
      render: (p) => (
        <span
          data-status={p.status}
          className={`inline-flex items-center gap-2 font-medium ${tones[p.status]}`}
        >
          {icons[p.status]}
          {statusLabel(p)}
        </span>
      ),
    },
    {
      id: 'details',
      header: 'Details',
      render: (p) => (
        <div>
          <p>{p.summary}</p>
          {p.details.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-sm text-fg-muted">
              {p.details.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      render: (p) => (
        <ActionsMenu
          label={`Actions for ${p.name}`}
          items={actionsOf(p)}
          busy={working || query.isFetching}
        />
      ),
    },
  ];

  const help = helping === undefined ? undefined : helpFor(helping);

  const queryView = useQueryView(query);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold">System Status</h1>
          <p className="text-fg-muted">
            The parts the hub needs to be running, and whether each is. The hub only queues scans, a
            separate worker runs them, so a hub with no worker looks healthy and does nothing. This
            page is read again every 15 seconds.
          </p>
        </div>
        <Button type="button" busy={query.isFetching} onClick={() => void query.refetch()}>
          {query.isFetching ? 'Checking…' : 'Check again'}
        </Button>
      </div>

      {status === undefined && queryView.pending && <LoadingState label="Checking the system…" />}
      {queryView.failure !== undefined && (
        <ErrorState
          title="Could Not Check the System"
          message={queryView.failure.message}
          onRetry={() => void query.refetch()}
          busy={query.isFetching}
        />
      )}
      {status !== undefined && (
        <>
          <p
            role="status"
            data-overall={status.overall}
            className="flex items-center gap-2 rounded-lg border border-border bg-surface-muted p-3"
          >
            {status.overall === 'ok' ? <CheckCircleIcon /> : <AlertIcon />}
            <span>
              {overallWords[status.overall]}{' '}
              <span className="text-fg-muted">
                Checked{' '}
                <time dateTime={status.checkedAt}>
                  {new Date(status.checkedAt).toLocaleTimeString()}
                </time>
                .
              </span>
            </span>
          </p>
          <DataTable
            caption="System parts"
            columns={columns}
            rows={status.components}
            rowKey={(p) => p.id}
            busy={query.isFetching || working}
          />
        </>
      )}

      {helping !== undefined && help !== undefined && (
        <Dialog
          title={help.title}
          onClose={() => {
            setHelping(undefined);
          }}
        >
          <div className="flex flex-1 flex-col gap-4">
            <p>{help.intro}</p>
            <ol className="flex flex-col gap-3 pl-5">
              {help.steps.map((step) => (
                <li key={step.text} className="list-decimal">
                  <p>{step.text}</p>
                  {step.command !== undefined && (
                    <code className="mt-1 block select-all overflow-x-auto rounded-md border border-border bg-surface-muted px-3 py-2">
                      {step.command}
                    </code>
                  )}
                </li>
              ))}
            </ol>
            {help.screen !== undefined && (
              <p>
                <Link to={help.screen.to} className="underline">
                  {help.screen.label}
                </Link>
              </p>
            )}
            <p className="text-sm text-fg-muted">
              More in{' '}
              <a href={GUIDE_URL} target="_blank" rel="noreferrer" className="underline">
                the admin guide
              </a>
              .
            </p>
            <DialogActions>
              <button
                type="button"
                className={buttonClass}
                onClick={() => {
                  setHelping(undefined);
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
