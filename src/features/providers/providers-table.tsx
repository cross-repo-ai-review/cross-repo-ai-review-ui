import { useState } from 'react';
import { ActionsMenu, type ActionItem } from '../../components/actions-menu';
import { DataTable, type Column, type SortOrder } from '../../components/data-table';
import { ConfirmDialog, Dialog, DialogActions } from '../../components/dialog';
import { buttonClass } from '../../components/form';
import { useToast } from '../../components/toast';
import {
  typeWords,
  useProviderActions,
  useTestProvider,
  type ConnectionReport,
  type Outcome,
  type Provider,
  type ProviderSort,
} from './use-providers';

const when = (iso: string) => new Date(iso).toLocaleString();

export function ProvidersTable({
  providers,
  sort,
  order,
  onSort,
  busy,
  canChange,
}: {
  providers: readonly Provider[];
  sort: ProviderSort;
  order: SortOrder;
  onSort: (key: ProviderSort) => void;
  busy: boolean;
  /** Admins can add, test, disable and delete providers, everyone else only reads. */
  canChange: boolean;
}) {
  const toast = useToast();
  const { setEnabled, remove } = useProviderActions();
  const test = useTestProvider();
  const [working, setWorking] = useState(false);
  const [disabling, setDisabling] = useState<Provider | undefined>();
  const [deleting, setDeleting] = useState<Provider | undefined>();
  const [report, setReport] = useState<{ name: string; report: ConnectionReport } | undefined>();

  const run = async (action: () => Promise<Outcome>, success: string) => {
    setWorking(true);
    const outcome = await action();
    setWorking(false);
    setDisabling(undefined);
    setDeleting(undefined);
    if (outcome.ok) toast.success(success);
    else toast.error(outcome.message);
  };

  const testConnection = async (provider: Provider) => {
    setWorking(true);
    const outcome = await test(provider.name);
    setWorking(false);
    if (!outcome.ok) toast.error(outcome.message);
    else {
      setReport({ name: provider.name, report: outcome.report });
      if (outcome.report.ok) toast.success(`${provider.name} passed its checks.`);
      else toast.error(`${provider.name} failed a check. See the details.`);
    }
  };

  const actionsOf = (p: Provider): ActionItem[] => [
    { id: 'test', label: 'Test connection', onSelect: () => void testConnection(p) },
    p.enabled
      ? {
          id: 'disable',
          label: 'Disable',
          onSelect: () => {
            setDisabling(p);
          },
        }
      : {
          id: 'enable',
          label: 'Enable',
          onSelect: () => void run(() => setEnabled(p.name, true), `${p.name} enabled.`),
        },
    {
      id: 'delete',
      label: 'Delete',
      danger: true,
      separatorBefore: true,
      onSelect: () => {
        setDeleting(p);
      },
    },
  ];

  const columns: Column<Provider, ProviderSort>[] = [
    {
      id: 'name',
      header: 'Name',
      sortKey: 'name',
      render: (p) => <span className="font-medium">{p.name}</span>,
    },
    { id: 'type', header: 'Type', sortKey: 'type', render: (p) => typeWords[p.type] },
    { id: 'model', header: 'Model', sortKey: 'model', render: (p) => p.model },
    {
      id: 'data',
      header: 'Data',
      sortKey: 'dataLocation',
      render: (p) =>
        p.dataLocation === 'local' ? (
          <span>Local, stays on your network</span>
        ) : (
          <div>
            <p>External, code may leave your network</p>
            {p.acknowledgedBy !== null && p.acknowledgedAt !== null && (
              <p className="text-sm text-fg-muted">
                Agreed by {p.acknowledgedBy} on{' '}
                <time dateTime={p.acknowledgedAt}>{when(p.acknowledgedAt)}</time>
              </p>
            )}
          </div>
        ),
    },
    {
      id: 'status',
      header: 'Status',
      sortKey: 'status',
      render: (p) => (p.enabled ? 'Enabled' : 'Disabled'),
    },
    { id: 'key', header: 'Key', render: (p) => (p.hasCredential ? 'Saved' : 'None') },
    {
      id: 'updated',
      header: 'Updated',
      sortKey: 'updatedAt',
      render: (p) => <time dateTime={p.updatedAt}>{when(p.updatedAt)}</time>,
    },
    ...(canChange
      ? [
          {
            id: 'actions',
            header: 'Actions',
            render: (p: Provider) => (
              <ActionsMenu label={`Actions for ${p.name}`} items={actionsOf(p)} busy={working} />
            ),
          } satisfies Column<Provider, ProviderSort>,
        ]
      : []),
  ];

  return (
    <>
      <DataTable
        caption="Providers"
        columns={columns}
        rows={providers}
        rowKey={(p) => p.name}
        sort={sort}
        order={order}
        onSort={onSort}
        busy={busy || working}
      />
      {report !== undefined && (
        <Dialog
          title="Connection Test"
          onClose={() => {
            setReport(undefined);
          }}
        >
          <div className="flex flex-1 flex-col gap-4">
            <p>
              <span className="font-medium">{report.name}</span>:{' '}
              {report.report.ok ? 'every check passed.' : 'a check failed.'}
            </p>
            <ul className="flex flex-col gap-2">
              {report.report.checks.map((check) => (
                <li key={check.name}>
                  <span className="font-medium">{check.name}</span>:{' '}
                  {check.ok ? 'passed' : 'failed'}
                  {check.detail !== undefined && (
                    <span className="block text-sm text-fg-muted">{check.detail}</span>
                  )}
                </li>
              ))}
            </ul>
            {report.report.tokensPerSecond !== undefined && (
              <p>Speed: {report.report.tokensPerSecond} tokens a second.</p>
            )}
            <DialogActions>
              <button
                type="button"
                className={buttonClass}
                onClick={() => {
                  setReport(undefined);
                }}
              >
                Close
              </button>
            </DialogActions>
          </div>
        </Dialog>
      )}
      {disabling !== undefined && (
        <ConfirmDialog
          title={`Disable ${disabling.name}`}
          confirmLabel="Yes, disable"
          busy={working}
          onCancel={() => {
            setDisabling(undefined);
          }}
          onConfirm={() =>
            void run(() => setEnabled(disabling.name, false), `${disabling.name} disabled.`)
          }
        >
          {disabling.name} stops being used for reviews until you enable it again. It keeps its
          settings and its key.
        </ConfirmDialog>
      )}
      {deleting !== undefined && (
        <ConfirmDialog
          title={`Delete ${deleting.name}`}
          confirmLabel="Yes, delete"
          busy={working}
          onCancel={() => {
            setDeleting(undefined);
          }}
          onConfirm={() => void run(() => remove(deleting.name), `${deleting.name} deleted.`)}
        >
          {deleting.name} and its saved key are deleted for good. The hub refuses while a role uses
          it, so map that role to another provider first.
        </ConfirmDialog>
      )}
    </>
  );
}
