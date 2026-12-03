import { useEffect, useRef, useState } from 'react';
import { cancelButtonClass, Dialog, DialogActions } from '../../components/dialog';
import { buttonClass, Button, TextField } from '../../components/form';
import { ExternalLink } from '../../components/external-link';
import { ErrorState, LoadingState } from '../../components/states';
import { useToast } from '../../components/toast';
import { PromptTextBlock } from './prompt-text-block';
import {
  useCheckPrompt,
  useRecommendedPrompt,
  type PromptBuild,
  type PromptCheck,
} from './use-recommended-prompt';
import { useUpdateRepo } from './use-repos';

/** What the first line of a file says about where it came from, in words. */
export function markerSentence(check: PromptCheck): string {
  const kind = check.marker?.kind;
  if (kind === 'recommended')
    return check.matchesRecommended === true
      ? 'It is the recommended prompt, unchanged.'
      : 'It started as the recommended prompt and has been changed, which is expected.';
  return 'It does not say it came from the hub, so it counts as written by hand.';
}

function Sources({ build }: { build: PromptBuild }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-semibold">Where It Comes From</h3>
      <p className="text-sm text-fg-muted">
        {build.chars} characters, built from reviewed criteria with no model. Each block was written
        from the pages listed here.
      </p>
      {build.onlyGeneral && (
        <p className="text-sm">
          Only general criteria matched, so nothing in it is specific to this repo&apos;s stack.
        </p>
      )}
      <ul className="flex flex-col gap-2 text-sm">
        {build.blocks.map((block) => (
          <li key={block.id}>
            <span className="font-medium">
              {block.id} version {block.version}
            </span>{' '}
            ({block.category})
            <ul className="ml-4 list-disc break-all">
              {block.sources.map((source) => (
                <li key={source.url}>
                  <ExternalLink href={source.url}>{source.url}</ExternalLink>, read on{' '}
                  {source.readAt}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      {build.leftOut.length > 0 && (
        <p className="text-sm">
          Left out to keep it short: {build.leftOut.join(', ')}. The lowest priority goes first.
        </p>
      )}
    </section>
  );
}

function AvailablePrompt({
  repoId,
  build,
  canChange,
  onClose,
}: {
  repoId: string;
  build: PromptBuild;
  canChange: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const check = useCheckPrompt();
  const update = useUpdateRepo();
  const [url, setUrl] = useState(build.suggestedUrl ?? '');
  const [result, setResult] = useState<PromptCheck | undefined>();
  const [failure, setFailure] = useState<string | undefined>();
  const [working, setWorking] = useState<'check' | 'use' | undefined>();
  const checkButton = useRef<HTMLButtonElement>(null);
  // A button that waits is disabled, which drops the focus out of the dialog: put it back on
  // Check once it is enabled again, so the keyboard (and Escape) keep working in the dialog.
  const checking = working === 'check';
  useEffect(() => {
    if (!checking) return;
    const button = checkButton.current;
    return () => {
      button?.focus();
    };
  }, [checking]);
  const address = url.trim();
  // A result belongs to the address it was read from: change the address and Use waits for a new check.
  const readable = result?.state === 'readable' && result.url === address;

  const runCheck = async () => {
    setWorking('check');
    setFailure(undefined);
    const outcome = await check(repoId, address);
    setWorking(undefined);
    if (outcome.ok) {
      setResult(outcome.check);
      if (outcome.check.state === 'readable') toast.success('The hub can read the prompt file.');
      else
        toast.error(
          `The hub cannot read the prompt file: ${outcome.check.reason ?? 'no reason was given'}`,
        );
    } else {
      setResult(undefined);
      setFailure(outcome.message);
      toast.error(outcome.message);
    }
  };

  const use = async () => {
    setWorking('use');
    const outcome = await update(repoId, { reviewPromptUrl: address });
    setWorking(undefined);
    if (outcome.ok) {
      toast.success(`${repoId} now uses this review prompt.`);
      onClose();
    } else toast.error(outcome.message);
  };

  return (
    <>
      <div className="flex flex-col gap-4">
        <p role="note" className="rounded-md border border-border bg-surface-muted p-3">
          Read it and change it before you use it. Nothing is turned on until you check an address
          and press Use this prompt, and the hub never writes to your repo.
        </p>
        <ol className="ml-5 list-decimal text-sm">
          <li>Read the prompt below and change what does not fit your repo.</li>
          <li>
            Add it to the repo as <code>{build.suggestedPath}</code> in a normal pull request.
          </li>
          <li>
            Merge it. The hub reads the file from the tracked branch, never from a pull request.
          </li>
          <li>
            {canChange
              ? 'Check the address of the file here, then press Use this prompt.'
              : 'Ask an admin to check the address of the file and use it.'}
          </li>
        </ol>
        <PromptTextBlock
          text={build.text}
          fileName={build.suggestedPath.split('/').at(-1) ?? 'review-prompt.md'}
        />
        <Sources build={build} />
        {canChange && (
          <section className="flex flex-col gap-2">
            <TextField
              label="Address of the Prompt File"
              type="url"
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
              }}
              hint={
                build.suggestedUrl === null
                  ? 'Use the address your git host gives the file. Check works once it is merged.'
                  : 'Where the file will be once it is merged. Check works only after that.'
              }
            />
            {failure !== undefined && <p className="text-sm text-danger">{failure}</p>}
            {result?.state === 'unreadable' && result.url === address && (
              <p className="text-sm text-danger">
                The hub cannot read it: {result.reason ?? 'no reason was given'}
              </p>
            )}
            {readable && (
              <p role="status" className="text-sm">
                The hub can read it ({result.bytes ?? 0} bytes). {markerSentence(result)}
              </p>
            )}
          </section>
        )}
      </div>
      <DialogActions>
        <button type="button" className={cancelButtonClass} onClick={onClose}>
          Close
        </button>
        {canChange && (
          <>
            <Button
              ref={checkButton}
              type="button"
              className={cancelButtonClass}
              busy={working === 'check'}
              disabled={address === '' || working !== undefined}
              onClick={() => void runCheck()}
            >
              Check
            </Button>
            <Button
              type="button"
              className={buttonClass}
              busy={working === 'use'}
              disabled={!readable || working !== undefined}
              onClick={() => void use()}
            >
              Use this prompt
            </Button>
          </>
        )}
      </DialogActions>
    </>
  );
}

/** The prompt the hub recommends for a repo with none: read it, add it by pull request, then check and use it. */
export function RecommendedPromptDialog({
  repoId,
  canChange,
  onClose,
}: {
  repoId: string;
  canChange: boolean;
  onClose: () => void;
}) {
  const query = useRecommendedPrompt(repoId);
  const data = query.data;
  const closeButton = (
    <DialogActions>
      <button type="button" className={cancelButtonClass} onClick={onClose}>
        Close
      </button>
    </DialogActions>
  );
  const message: Record<string, string> = {
    'already-set': 'This repo already has a review prompt, so nothing is recommended.',
    'nothing-matched': 'No reviewed criteria fit the stack of this repo yet.',
    'not-scanned': 'The repo has not been scanned, so its stack is not known yet.',
  };

  return (
    <Dialog title={`Recommended Review Prompt for ${repoId}`} size="wide" onClose={onClose}>
      {query.isPending && <LoadingState label="Building the prompt…" />}
      {query.isError && (
        <ErrorState
          title="Could Not Build the Prompt"
          message={query.error.message}
          busy={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      )}
      {data?.state === 'available' && data.build !== undefined ? (
        <AvailablePrompt
          repoId={repoId}
          build={data.build}
          canChange={canChange}
          onClose={onClose}
        />
      ) : (
        data !== undefined && (
          <>
            <p>{message[data.state] ?? 'There is no recommended prompt for this repo.'}</p>
            {closeButton}
          </>
        )
      )}
      {query.isError && closeButton}
    </Dialog>
  );
}
