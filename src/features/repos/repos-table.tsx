import { useState } from 'react';
import { Link } from 'react-router';
import { ActionsMenu, type ActionItem } from '../../components/actions-menu';
import { ConfirmDialog, Dialog } from '../../components/dialog';
import { useToast } from '../../components/toast';
import { DataTable, type Column, type SortOrder } from '../../components/data-table';
import { DeleteRepoDialog } from './delete-repo-dialog';
import { EditRepoForm } from './edit-repo-form';
import { RecommendedPromptDialog } from './recommended-prompt-dialog';
import { useRepoLifecycle } from './use-delete-repo';
import { useScanNow } from './use-scan-now';
import { useUpdateRepo, type AddOutcome, type Repo, type RepoSort } from './use-repos';

const when = (iso: string) => new Date(iso).toLocaleString();

/** Where the repo's brain stands, in words (never colour alone). */
export function brainStatus(brain: Repo['brain']): string {
  switch (brain.state) {
    case 'unscanned':
      return 'Not scanned yet';
    case 'updating':
      return 'Updating now';
    case 'stale':
      return brain.version === null
        ? 'The last update failed'
        : `The last update failed, version ${String(brain.version)} is still in use`;
    case 'fresh':
      return brain.version === null
        ? 'Up to date'
        : `Up to date at version ${String(brain.version)}`;
  }
}

export function ReposTable({
  repos,
  sort,
  order,
  onSort,
  busy,
  canChange,
}: {
  repos: readonly Repo[];
  sort: RepoSort;
  order: SortOrder;
  onSort: (key: RepoSort) => void;
  busy: boolean;
  /** Admins can edit, scan, disable and enable repos, everyone else only reads. */
  canChange: boolean;
}) {
  const toast = useToast();
  const update = useUpdateRepo();
  const scanTracked = useScanNow();
  const lifecycle = useRepoLifecycle();
  const [working, setWorking] = useState<string | undefined>();
  const [editing, setEditing] = useState<Repo | undefined>();
  const [disabling, setDisabling] = useState<Repo | undefined>();
  const [deleting, setDeleting] = useState<Repo | undefined>();
  const [recommending, setRecommending] = useState<Repo | undefined>();

  const setEnabled = async (repo: Repo, enabled: boolean) => {
    setWorking(repo.repoId);
    const outcome: AddOutcome = await update(repo.repoId, { enabled });
    setWorking(undefined);
    setDisabling(undefined);
    if (outcome.ok)
      toast.success(
        enabled ? `${repo.repoId} enabled.` : `${repo.repoId} disabled. Its brain is kept.`,
      );
    else toast.error(outcome.message);
  };

  const deleteRepo = async (repo: Repo) => {
    setWorking(repo.repoId);
    const outcome = await lifecycle('delete', repo.repoId);
    setWorking(undefined);
    setDeleting(undefined);
    if (outcome.ok)
      toast.success(`${repo.repoId} was deleted. You can restore it from Deleted Repos.`);
    else toast.error(outcome.message);
  };

  const scanNow = async (repo: Repo) => {
    setWorking(repo.repoId);
    await scanTracked(repo.repoId);
    setWorking(undefined);
  };

  const openRecommended = (repo: Repo) => {
    setRecommending(repo);
  };

  const actionsOf = (repo: Repo): ActionItem[] => [
    {
      id: 'edit',
      label: 'Edit',
      onSelect: () => {
        setEditing(repo);
      },
    },
    ...(repo.recommendedPrompt
      ? [{ id: 'recommended', label: 'Recommended prompt', onSelect: () => openRecommended(repo) }]
      : []),
    ...(repo.enabled
      ? [{ id: 'scan', label: 'Scan now', onSelect: () => void scanNow(repo) }]
      : []),
    repo.enabled
      ? {
          id: 'disable',
          label: 'Disable',
          onSelect: () => {
            setDisabling(repo);
          },
        }
      : { id: 'enable', label: 'Enable', onSelect: () => void setEnabled(repo, true) },
    {
      id: 'delete',
      label: 'Delete',
      danger: true,
      separatorBefore: true,
      onSelect: () => {
        setDeleting(repo);
      },
    },
  ];

  const columns: Column<Repo, RepoSort>[] = [
    {
      id: 'repo',
      header: 'Repo',
      sortKey: 'repoId',
      render: (repo) => (
        <div>
          <Link to={`/repos/${repo.repoId}`} className="font-medium underline">
            {repo.repoId}
          </Link>
          <p className="break-all text-sm text-fg-muted">{repo.gitUrl}</p>
        </div>
      ),
    },
    {
      id: 'branch',
      header: 'Branch',
      sortKey: 'trackedBranch',
      render: (repo) => repo.trackedBranch,
    },
    {
      id: 'brain',
      header: 'Brain',
      render: (repo) => (
        <div>
          <p>{brainStatus(repo.brain)}</p>
          {repo.brain.commitSha !== null && (
            <p className="text-sm text-fg-muted">
              commit {repo.brain.commitSha.slice(0, 7)}
              {repo.brain.updatedAt !== null && (
                <>
                  , <time dateTime={repo.brain.updatedAt}>{when(repo.brain.updatedAt)}</time>
                </>
              )}
            </p>
          )}
        </div>
      ),
    },
    {
      id: 'prompt',
      header: 'Review prompt',
      render: (repo) =>
        repo.reviewPromptUrl === null ? (
          <div>
            <p className="text-fg-muted">None: the repo review is skipped</p>
            {repo.recommendedPrompt && (
              <button
                type="button"
                className="min-h-11 text-left font-medium underline"
                onClick={() => {
                  openRecommended(repo);
                }}
              >
                {`Recommended prompt for ${repo.repoId}`}
              </button>
            )}
          </div>
        ) : (
          <span className="break-all">{repo.reviewPromptUrl}</span>
        ),
    },
    {
      id: 'status',
      header: 'Status',
      sortKey: 'status',
      render: (repo) => (
        <div>
          <p>{repo.enabled ? 'Enabled' : 'Disabled'}</p>
          {repo.localOnly && (
            <p className="text-sm text-fg-muted">Local only: no code goes to an external model</p>
          )}
        </div>
      ),
    },
    ...(canChange
      ? [
          {
            id: 'actions',
            header: 'Actions',
            render: (repo: Repo) => (
              <ActionsMenu
                label={`Actions for ${repo.repoId}`}
                items={actionsOf(repo)}
                busy={working === repo.repoId}
              />
            ),
          } satisfies Column<Repo, RepoSort>,
        ]
      : []),
  ];

  return (
    <>
      <DataTable
        caption="Repos"
        columns={columns}
        rows={repos}
        rowKey={(repo) => repo.repoId}
        sort={sort}
        order={order}
        onSort={onSort}
        busy={busy}
      />
      {editing !== undefined && (
        <Dialog
          title={`Edit ${editing.repoId}`}
          variant="drawer"
          onClose={() => {
            setEditing(undefined);
          }}
        >
          <EditRepoForm
            repo={editing}
            onCancel={() => {
              setEditing(undefined);
            }}
            onSaved={() => {
              toast.success(`Saved ${editing.repoId}.`);
              setEditing(undefined);
            }}
          />
        </Dialog>
      )}
      {recommending !== undefined && (
        <RecommendedPromptDialog
          repoId={recommending.repoId}
          canChange={canChange}
          onClose={() => {
            setRecommending(undefined);
          }}
        />
      )}
      {deleting !== undefined && (
        <DeleteRepoDialog
          repoId={deleting.repoId}
          busy={working !== undefined}
          onCancel={() => {
            setDeleting(undefined);
          }}
          onConfirm={() => void deleteRepo(deleting)}
        />
      )}
      {disabling !== undefined && (
        <ConfirmDialog
          title={`Disable ${disabling.repoId}`}
          confirmLabel="Yes, disable"
          busy={working !== undefined}
          onCancel={() => {
            setDisabling(undefined);
          }}
          onConfirm={() => void setEnabled(disabling, false)}
        >
          Scans and change detection stop for {disabling.repoId}. Its brain is kept, and you can
          enable it again.
        </ConfirmDialog>
      )}
    </>
  );
}
