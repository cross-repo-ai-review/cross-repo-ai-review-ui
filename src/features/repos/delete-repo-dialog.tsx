import { Dialog, DialogActions, cancelButtonClass } from '../../components/dialog';
import { Button } from '../../components/form';
import { ErrorState, LoadingState } from '../../components/states';
import { useDeletionPreview, type DeletionPreview } from './use-delete-repo';

const count = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;

/** What a delete affects, in sentences: nothing is hidden behind a number alone. */
export function consequencesOf(preview: DeletionPreview): string[] {
  const lines: string[] = [];
  if (preview.usedBy.length > 0)
    lines.push(
      `${count(preview.usedBy.length, 'repo uses', 'repos use')} what ${preview.repoId} provides. Their uses are no longer linked, and reviews of changes to them stop counting ${preview.repoId}.`,
    );
  if (preview.uses.length > 0)
    lines.push(
      `${preview.repoId} uses ${count(preview.uses.length, 'repo', 'repos')}. Those repos lose it as a user.`,
    );
  if (preview.openReviews > 0)
    lines.push(`${count(preview.openReviews, 'open review stops', 'open reviews stop')}.`);
  if (preview.queuedScans > 0)
    lines.push(
      `${count(preview.queuedScans, 'scan is', 'scans are')} waiting and will not be used.`,
    );
  if (preview.runningScans > 0)
    lines.push(
      `${count(preview.runningScans, 'scan is', 'scans are')} running. It finishes, but its result stays hidden, and the repo cannot be removed for good until it has.`,
    );
  return lines;
}

/**
 * The confirmation before a repo is deleted: it shows what depends on the repo, read from the hub
 * when it opens, and the delete cannot be confirmed until that has been read.
 */
export function DeleteRepoDialog({
  repoId,
  busy,
  onCancel,
  onConfirm,
}: {
  repoId: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const preview = useDeletionPreview(repoId);
  const data = preview.data;
  return (
    <Dialog title={`Delete ${repoId}`} onClose={onCancel} role="alertdialog">
      <div className="flex flex-1 flex-col gap-4">
        <div className="flex flex-col gap-3">
          {data === undefined && preview.isPending && (
            <LoadingState label="Checking what depends on this repo…" />
          )}
          {preview.isError && (
            <ErrorState
              title="Could Not Check What Depends on This Repo"
              message={preview.error.message}
              onRetry={() => void preview.refetch()}
              busy={preview.isFetching}
            />
          )}
          {data !== undefined && (
            <>
              {consequencesOf(data).length === 0 ? (
                <p>Nothing depends on {repoId}.</p>
              ) : (
                <ul className="list-disc pl-5" aria-label="What this affects">
                  {consequencesOf(data).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              )}
              {data.usedBy.length > 0 && (
                <p className="text-sm text-fg-muted">
                  Used by{' '}
                  {data.usedBy
                    .map((u) => `${u.repoId} (${count(u.contracts, 'contract', 'contracts')})`)
                    .join(', ')}
                  .
                </p>
              )}
              <p>
                {repoId} leaves every list and answer at once. It is kept for{' '}
                {count(data.keepDays, 'day', 'days')}, and you can restore it until then. After that
                its brain, scans and reviews are removed for good.
              </p>
            </>
          )}
        </div>
        <DialogActions>
          <button type="button" onClick={onCancel} className={cancelButtonClass}>
            Cancel
          </button>
          <Button
            type="button"
            busy={busy}
            disabled={data === undefined}
            onClick={onConfirm}
            className="inline-flex min-h-11 items-center rounded-md bg-danger px-4 font-medium text-surface disabled:opacity-60"
          >
            Yes, delete
          </Button>
        </DialogActions>
      </div>
    </Dialog>
  );
}
