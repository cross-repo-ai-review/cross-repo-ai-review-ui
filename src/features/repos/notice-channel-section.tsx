import { useState, type FormEvent } from 'react';
import { ConfirmDialog, cancelButtonClass, Dialog, DialogActions } from '../../components/dialog';
import { Button, SelectField, TextField } from '../../components/form';
import { ErrorState, LoadingState } from '../../components/states';
import { useToast } from '../../components/toast';
import { useQueryView } from '../../lib/use-query-view';
import {
  useNoticeChannel,
  useRemoveNoticeChannel,
  useSetNoticeChannel,
  useTestNoticeChannel,
  type NoticeChannel,
  type NoticeKind,
} from './use-notice-channel';

const when = (iso: string) => new Date(iso).toLocaleString();
const SERVICES: readonly { value: NoticeKind; label: string }[] = [
  { value: 'slack', label: 'Slack' },
  { value: 'teams', label: 'Microsoft Teams' },
];
const serviceName = (kind: NoticeKind) => SERVICES.find((s) => s.value === kind)?.label ?? kind;
const HELP: Record<NoticeKind, string> = {
  slack:
    'In Slack, create an app, turn on Incoming Webhooks, add one for a channel and copy its address (hooks.slack.com).',
  teams: 'In Teams, add a Workflows or Incoming Webhook to a channel and copy its address.',
};

/** The words for how the last test went, with what the hub said about a failure. */
const testWords = (test: NonNullable<NoticeChannel['lastTest']>) =>
  test.ok ? 'Worked' : `Failed${test.code === null ? '' : ` (${test.code})`}`;

/**
 * Where the owners of this repo are told when a pull request elsewhere breaks it now (decision
 * 0009): one Slack or Teams channel for the repo, set by an admin here. The webhook address is
 * accepted in a password field and is never shown again, here or anywhere.
 */
export function NoticeChannelSection({ repoId, canEdit }: { repoId: string; canEdit: boolean }) {
  const query = useNoticeChannel(repoId);
  const view = useQueryView(query);
  const channel = query.data;
  const toast = useToast();
  const test = useTestNoticeChannel(repoId);
  const remove = useRemoveNoticeChannel(repoId);
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [busy, setBusy] = useState(false);

  const sendTest = async () => {
    setTesting(true);
    const outcome = await test();
    setTesting(false);
    if (!outcome.ok) toast.error(outcome.message);
    else if (outcome.result.ok) toast.success(`A test message was sent to ${repoId}'s channel.`);
    else
      toast.error(
        `The test message could not be sent${outcome.result.code === undefined ? '' : ` (${outcome.result.code})`}. Check the webhook address.`,
      );
  };

  const confirmRemove = async () => {
    setBusy(true);
    const outcome = await remove();
    setBusy(false);
    if (!outcome.ok) {
      toast.error(outcome.message);
      return;
    }
    setRemoving(false);
    toast.success(`${repoId} is no longer told on a channel.`);
  };

  return (
    <section aria-labelledby="notice-channel" className="flex flex-col gap-3">
      <h2 id="notice-channel" className="text-lg font-semibold">
        Slack or Teams Notices
      </h2>
      <p className="text-fg-muted">
        When a pull request in another repo breaks {repoId} now, its owners are told on this
        channel, once for each push. The webhook address is stored encrypted and is never shown
        again. {!canEdit && 'Only an admin can set the channel.'}
      </p>

      {channel === undefined && view.pending && <LoadingState label="Loading the channel…" />}
      {view.failure !== undefined && (
        <ErrorState
          title="Could Not Load the Notice Channel"
          message={view.failure.message}
          onRetry={() => void query.refetch()}
          busy={query.isFetching}
        />
      )}

      {channel === null && <p>{repoId} has no channel, so its owners are told nothing.</p>}
      {channel !== undefined && channel !== null && (
        <dl className="grid max-w-xl grid-cols-[auto_1fr] gap-x-6 gap-y-1">
          <dt className="font-medium">Service</dt>
          <dd>{serviceName(channel.kind)}</dd>
          <dt className="font-medium">Webhook Host</dt>
          <dd>
            <code>{channel.host}</code>
          </dd>
          <dt className="font-medium">Set</dt>
          <dd>
            <time dateTime={channel.updatedAt}>{when(channel.updatedAt)}</time> by{' '}
            {channel.updatedBy}
          </dd>
          <dt className="font-medium">Last Test</dt>
          <dd>
            {channel.lastTest === null ? (
              'Not tried yet'
            ) : (
              <>
                {testWords(channel.lastTest)} on{' '}
                <time dateTime={channel.lastTest.at}>{when(channel.lastTest.at)}</time> by{' '}
                {channel.lastTest.by}
              </>
            )}
          </dd>
        </dl>
      )}

      {canEdit && channel !== undefined && (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={() => {
              setEditing(true);
            }}
          >
            {channel === null ? 'Set channel' : 'Replace channel'}
          </Button>
          {channel !== null && (
            <>
              <Button type="button" busy={testing} onClick={() => void sendTest()}>
                Send test message
              </Button>
              <button
                type="button"
                className={cancelButtonClass}
                onClick={() => {
                  setRemoving(true);
                }}
              >
                Remove channel
              </button>
            </>
          )}
        </div>
      )}

      {editing && (
        <Dialog
          title={channel === null ? 'Set the Notice Channel' : 'Replace the Notice Channel'}
          variant="drawer"
          onClose={() => {
            setEditing(false);
          }}
        >
          <ChannelForm
            repoId={repoId}
            current={channel ?? undefined}
            onSaved={() => {
              setEditing(false);
            }}
            onCancel={() => {
              setEditing(false);
            }}
          />
        </Dialog>
      )}
      {removing && (
        <ConfirmDialog
          title={`Remove the Channel of ${repoId}`}
          confirmLabel="Remove channel"
          busy={busy}
          onCancel={() => {
            setRemoving(false);
          }}
          onConfirm={() => void confirmRemove()}
        >
          The webhook address is deleted and {repoId} is told nothing until a channel is set again.
        </ConfirmDialog>
      )}
    </section>
  );
}

function ChannelForm({
  repoId,
  current,
  onSaved,
  onCancel,
}: {
  repoId: string;
  current: NoticeChannel | undefined;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const set = useSetNoticeChannel(repoId);
  const toast = useToast();
  const [kind, setKind] = useState<NoticeKind>(current?.kind ?? 'slack');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [problem, setProblem] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (webhookUrl.trim() === '') {
      setProblem('Paste the webhook address.');
      return;
    }
    setProblem(undefined);
    setBusy(true);
    const outcome = await set({ kind, webhookUrl: webhookUrl.trim() });
    setBusy(false);
    if (!outcome.ok) {
      // A refused address is shown at the field, where it can be fixed.
      setProblem(outcome.message);
      return;
    }
    toast.success(`The channel of ${repoId} is set to ${serviceName(kind)}.`);
    onSaved();
  };

  return (
    <form
      onSubmit={(e) => void submit(e)}
      aria-label={`Notice channel of ${repoId}`}
      className="flex flex-1 flex-col gap-4"
      noValidate
    >
      <SelectField
        label="Service"
        name="notice-kind"
        value={kind}
        options={SERVICES}
        hint={HELP[kind]}
        onChange={(e) => {
          setKind(e.target.value as NoticeKind);
        }}
      />
      <TextField
        label="Webhook Address"
        name="notice-webhook"
        type="password"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={webhookUrl}
        error={problem}
        hint={
          current === undefined
            ? 'It is stored encrypted and is never shown again.'
            : 'The address now in use is not shown. Paste a new one to replace it.'
        }
        onChange={(e) => {
          setWebhookUrl(e.target.value);
        }}
      />
      <DialogActions>
        <button type="button" onClick={onCancel} className={cancelButtonClass}>
          Cancel
        </button>
        <Button type="submit" busy={busy}>
          Save channel
        </Button>
      </DialogActions>
    </form>
  );
}
