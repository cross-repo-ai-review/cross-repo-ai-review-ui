import { useState } from 'react';
import { useQueryView } from '../../lib/use-query-view';
import { ConfirmDialog, Dialog } from '../../components/dialog';
import { buttonClass } from '../../components/form';
import { useToast } from '../../components/toast';
import { ErrorState, LoadingState } from '../../components/states';
import { GitHubAppForm } from './github-app-form';
import { TestConnection } from './test-connection';
import { useGitHubApp, useRemoveGitHubApp } from './use-github-app';

const GUIDE =
  'https://github.com/cross-repo-ai-review/cross-repo-ai-review/blob/main/docs/admin/github-app-setup.md';
const secondary =
  'inline-flex min-h-11 items-center rounded-md border border-border px-4 disabled:opacity-60';

export function GitHubPage() {
  const query = useGitHubApp();
  const remove = useRemoveGitHubApp();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const app = query.data ?? null;

  const confirmRemove = async () => {
    setBusy(true);
    const outcome = await remove();
    setBusy(false);
    setRemoving(false);
    if (outcome.ok) toast.success('The GitHub App was removed.');
    else toast.error(outcome.message);
  };

  const queryView = useQueryView(query);
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">GitHub Connection</h1>
        <p className="text-fg-muted">
          The hub reads code and posts reviews as a GitHub App that you create in your organisation.
          Enter its App ID and private key here, they are saved encrypted and never shown again. The
          steps for creating the App are in{' '}
          <a href={GUIDE} target="_blank" rel="noreferrer" className="underline">
            the admin guide
          </a>
          .
        </p>
      </div>

      {queryView.pending && <LoadingState label="Loading the GitHub connection…" />}
      {queryView.failure !== undefined && (
        <ErrorState
          title="Could Not Load the GitHub Connection"
          message={queryView.failure.message}
          onRetry={() => void query.refetch()}
          busy={query.isFetching}
        />
      )}

      {query.isSuccess && app === null && (
        <section aria-labelledby="no-app" className="flex flex-col items-start gap-3">
          <h2 id="no-app" className="text-lg font-semibold">
            No GitHub App Is Connected
          </h2>
          <p role="status" className="rounded-lg border border-border bg-surface-muted p-3">
            Public repos can still be read, but the hub cannot read private repos or post reviews
            and checks until an App is connected.
          </p>
          <button
            type="button"
            className={buttonClass}
            onClick={() => {
              setEditing(true);
            }}
          >
            Connect GitHub App
          </button>
        </section>
      )}

      {query.isSuccess && app !== null && (
        <>
          <section aria-labelledby="the-app" className="flex flex-col gap-3">
            <h2 id="the-app" className="text-lg font-semibold">
              The Connected App
            </h2>
            <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2">
              <dt className="text-fg-muted">App ID</dt>
              <dd>{app.appId}</dd>
              <dt className="text-fg-muted">Private key</dt>
              <dd className="break-all">Saved, fingerprint {app.fingerprint}</dd>
              <dt className="text-fg-muted">Webhook secret</dt>
              <dd>{app.hasWebhookSecret ? 'Saved' : 'Not saved'}</dd>
              <dt className="text-fg-muted">Last changed</dt>
              <dd>
                {app.updatedBy !== undefined && `${app.updatedBy} on `}
                <time dateTime={app.updatedAt}>{new Date(app.updatedAt).toLocaleString()}</time>
              </dd>
            </dl>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={secondary}
                onClick={() => {
                  setEditing(true);
                }}
              >
                Change the key or secret
              </button>
              <button
                type="button"
                className={`${secondary} border-danger text-danger`}
                onClick={() => {
                  setRemoving(true);
                }}
              >
                Remove the App
              </button>
            </div>
          </section>
          <TestConnection />
        </>
      )}

      {editing && (
        <Dialog
          title={app === null ? 'Connect GitHub App' : 'Change the GitHub App'}
          variant="drawer"
          onClose={() => {
            setEditing(false);
          }}
        >
          <GitHubAppForm
            saved={app}
            onCancel={() => {
              setEditing(false);
            }}
            onSaved={() => {
              setEditing(false);
            }}
          />
        </Dialog>
      )}
      {removing && (
        <ConfirmDialog
          title="Remove the GitHub App"
          confirmLabel="Yes, remove it"
          busy={busy}
          onCancel={() => {
            setRemoving(false);
          }}
          onConfirm={() => void confirmRemove()}
        >
          The saved key and webhook secret are deleted. The hub then reads public repos only and
          cannot post reviews until an App is connected again.
        </ConfirmDialog>
      )}
    </div>
  );
}
