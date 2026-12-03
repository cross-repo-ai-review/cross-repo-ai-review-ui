import { useState, type FormEvent } from 'react';
import { cancelButtonClass, DialogActions } from '../../components/dialog';
import { buttonClass, Button, TextField } from '../../components/form';
import { useToast } from '../../components/toast';
import { problemsIn } from './add-repo-form';
import { useUpdateRepo, type Repo, type RepoChange } from './use-repos';

/** Only what differs from the saved repo is sent, so an untouched field is never rewritten. */
export function changesFrom(
  repo: Repo,
  f: {
    gitUrl: string;
    trackedBranch: string;
    localOnly: boolean;
    hasPrompt: boolean;
    prompt: string;
  },
): RepoChange {
  const change: RepoChange = {};
  if (f.gitUrl.trim() !== repo.gitUrl) change.gitUrl = f.gitUrl.trim();
  if (f.trackedBranch.trim() !== repo.trackedBranch) change.trackedBranch = f.trackedBranch.trim();
  if (f.localOnly !== repo.localOnly) change.localOnly = f.localOnly;
  const prompt = f.hasPrompt ? f.prompt.trim() : null;
  if (prompt !== repo.reviewPromptUrl) change.reviewPromptUrl = prompt;
  return change;
}

export function EditRepoForm({
  repo,
  onSaved,
  onCancel,
}: {
  repo: Repo;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const update = useUpdateRepo();
  const toast = useToast();
  const [gitUrl, setGitUrl] = useState(repo.gitUrl);
  const [trackedBranch, setTrackedBranch] = useState(repo.trackedBranch);
  const [localOnly, setLocalOnly] = useState(repo.localOnly);
  const [hasPrompt, setHasPrompt] = useState(repo.reviewPromptUrl !== null);
  const [prompt, setPrompt] = useState(repo.reviewPromptUrl ?? '');
  const [problems, setProblems] = useState<ReturnType<typeof problemsIn>>({});
  const [failure, setFailure] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const id = repo.repoId;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const found = problemsIn({
      repoId: id,
      gitUrl,
      trackedBranch,
      hasPrompt,
      reviewPromptUrl: prompt,
    });
    setProblems(found);
    setFailure(undefined);
    if (Object.keys(found).length > 0) return;
    const change = changesFrom(repo, { gitUrl, trackedBranch, localOnly, hasPrompt, prompt });
    if (Object.keys(change).length === 0) {
      setFailure('Nothing has changed.');
      return;
    }
    setBusy(true);
    const outcome = await update(id, change);
    setBusy(false);
    if (outcome.ok) onSaved();
    else toast.error(outcome.message);
  };

  return (
    <form
      onSubmit={(e) => void submit(e)}
      aria-label={`Edit ${id}`}
      className="flex flex-1 flex-col gap-4"
      noValidate
    >
      <TextField
        label="Clone URL"
        name={`git-url-${id}`}
        autoCapitalize="none"
        spellCheck={false}
        value={gitUrl}
        error={problems.gitUrl}
        onChange={(e) => {
          setGitUrl(e.target.value);
        }}
      />
      <TextField
        label="Tracked branch"
        name={`branch-${id}`}
        autoCapitalize="none"
        spellCheck={false}
        value={trackedBranch}
        error={problems.trackedBranch}
        onChange={(e) => {
          setTrackedBranch(e.target.value);
        }}
      />
      <label className="flex min-h-11 items-start gap-3">
        <input
          type="checkbox"
          checked={localOnly}
          onChange={(e) => {
            setLocalOnly(e.target.checked);
          }}
          className="mt-1 size-5"
        />
        <span>
          Local Only
          <span className="block text-sm text-fg-muted">
            Never send code of this repo to an external model provider, whatever a role is mapped
            to.
          </span>
        </span>
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="font-medium">Does This Repo Have a Review Prompt?</legend>
        {[
          { value: true, label: 'Yes, it has a review prompt' },
          { value: false, label: 'No, skip the repo review' },
        ].map((choice) => (
          <label key={String(choice.value)} className="flex min-h-11 items-center gap-3">
            <input
              type="radio"
              name={`has-prompt-${id}`}
              checked={hasPrompt === choice.value}
              onChange={() => {
                setHasPrompt(choice.value);
              }}
              className="size-5"
            />
            {choice.label}
          </label>
        ))}
      </fieldset>
      {hasPrompt && (
        <TextField
          label="Review prompt address"
          hint="A public https address."
          name={`prompt-${id}`}
          autoCapitalize="none"
          spellCheck={false}
          value={prompt}
          error={problems.reviewPromptUrl}
          onChange={(e) => {
            setPrompt(e.target.value);
          }}
        />
      )}
      {failure !== undefined && (
        <p role="alert" className="text-danger">
          {failure}
        </p>
      )}
      <DialogActions>
        <button type="button" onClick={onCancel} className={cancelButtonClass}>
          Cancel
        </button>
        <Button type="submit" busy={busy} className={buttonClass}>
          {busy ? 'Saving…' : 'Save changes'}
        </Button>
      </DialogActions>
    </form>
  );
}
