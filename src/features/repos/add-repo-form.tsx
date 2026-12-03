import { useState, type FormEvent } from 'react';
import { cancelButtonClass, DialogActions } from '../../components/dialog';
import { buttonClass, Button, TextField } from '../../components/form';
import { useToast } from '../../components/toast';
import { useAddRepo } from './use-repos';

const REPO_ID = /^[A-Za-z0-9._-]{1,100}$/;

interface Problems {
  repoId?: string;
  gitUrl?: string;
  trackedBranch?: string;
  reviewPromptUrl?: string;
}

/** Checks what can be checked without the hub; the hub still has the last word. */
export function problemsIn(f: {
  repoId: string;
  gitUrl: string;
  trackedBranch: string;
  hasPrompt: boolean;
  reviewPromptUrl: string;
}): Problems {
  const problems: Problems = {};
  if (!REPO_ID.test(f.repoId.trim()))
    problems.repoId = 'Use 1 to 100 letters, digits, dots, underscores or dashes.';
  const url = f.gitUrl.trim();
  if (url === '') problems.gitUrl = 'Enter the clone URL of the repo.';
  else if (/\s/.test(url)) problems.gitUrl = 'The clone URL cannot contain spaces.';
  const branch = f.trackedBranch.trim();
  if (branch === '') problems.trackedBranch = 'Enter the branch to track, for example main.';
  else if (/\s/.test(branch)) problems.trackedBranch = 'A branch name cannot contain spaces.';
  if (f.hasPrompt && !/^https:\/\/\S+$/.test(f.reviewPromptUrl.trim()))
    problems.reviewPromptUrl = 'Enter an https address, for example https://example.com/prompt.md.';
  return problems;
}

/** Registers a repo. Nothing is scanned yet: that starts with a scan or the next push. */
export function AddRepoForm({
  onAdded,
  onCancel,
}: {
  onAdded: (repoId: string) => void;
  onCancel: () => void;
}) {
  const add = useAddRepo();
  const toast = useToast();
  const [repoId, setRepoId] = useState('');
  const [gitUrl, setGitUrl] = useState('');
  const [trackedBranch, setTrackedBranch] = useState('main');
  const [hasPrompt, setHasPrompt] = useState(false);
  const [reviewPromptUrl, setReviewPromptUrl] = useState('');
  const [problems, setProblems] = useState<Problems>({});
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const found = problemsIn({ repoId, gitUrl, trackedBranch, hasPrompt, reviewPromptUrl });
    setProblems(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    const id = repoId.trim();
    const outcome = await add({
      repoId: id,
      gitUrl: gitUrl.trim(),
      trackedBranch: trackedBranch.trim(),
      ...(hasPrompt && { reviewPromptUrl: reviewPromptUrl.trim() }),
    });
    setBusy(false);
    if (!outcome.ok) {
      toast.error(outcome.message);
      return;
    }
    toast.success(
      `Added ${id}. Nothing is scanned yet, the first scan starts when a scan is queued or a push arrives.`,
    );
    onAdded(id);
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-1 flex-col gap-4" noValidate>
      <TextField
        label="Repo id"
        hint="The name the hub knows it by. Letters, digits, dots, underscores and dashes, it cannot be changed later."
        name="repo-id"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={repoId}
        error={problems.repoId}
        onChange={(e) => {
          setRepoId(e.target.value);
        }}
      />
      <TextField
        label="Clone URL"
        hint="For example https://github.com/acme/host.git, with no login in it. The host must be one the hub allows."
        name="git-url"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={gitUrl}
        error={problems.gitUrl}
        onChange={(e) => {
          setGitUrl(e.target.value);
        }}
      />
      <TextField
        label="Tracked branch"
        hint="The branch the hub keeps its map of this repo from."
        name="tracked-branch"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={trackedBranch}
        error={problems.trackedBranch}
        onChange={(e) => {
          setTrackedBranch(e.target.value);
        }}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="font-medium">Does This Repo Have a Review Prompt?</legend>
        {[
          { value: true, label: 'Yes, it has a review prompt' },
          { value: false, label: 'No, skip the repo review for now' },
        ].map((choice) => (
          <label key={String(choice.value)} className="flex min-h-11 items-center gap-3">
            <input
              type="radio"
              name="has-prompt"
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
      {hasPrompt ? (
        <TextField
          label="Review prompt address"
          hint="A public https address, for example a file in the repo's raw view."
          name="review-prompt-url"
          autoCapitalize="none"
          spellCheck={false}
          required
          value={reviewPromptUrl}
          error={problems.reviewPromptUrl}
          onChange={(e) => {
            setReviewPromptUrl(e.target.value);
          }}
        />
      ) : (
        <p className="text-sm text-fg-muted">
          Without a prompt the repo review is skipped and the PR summary says so. A prompt can be
          added later.
        </p>
      )}
      <DialogActions>
        <button type="button" onClick={onCancel} className={cancelButtonClass}>
          Cancel
        </button>
        <Button type="submit" busy={busy} className={buttonClass}>
          {busy ? 'Adding…' : 'Add repo'}
        </Button>
      </DialogActions>
    </form>
  );
}
