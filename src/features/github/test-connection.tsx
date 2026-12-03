import { useState, type FormEvent } from 'react';
import { buttonClass, Button, TextField } from '../../components/form';
import { useToast } from '../../components/toast';
import { useTestGitHubApp, type TestOutcome } from './use-github-app';

/** Signs in to GitHub as the saved App, and shows where it is installed. */
export function TestConnection() {
  const test = useTestGitHubApp();
  const toast = useToast();
  const [gitUrl, setGitUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<TestOutcome | undefined>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setOutcome(undefined);
    const url = gitUrl.trim();
    const result = await test(url === '' ? undefined : url);
    setBusy(false);
    // What it found is shown below, only the failure's reason is a message.
    if (result.ok) {
      setOutcome(result);
      toast.success(
        `Connected as ${result.result.app?.name ?? 'the App'} (${result.result.app?.slug ?? ''}).`,
      );
    } else toast.error(result.message);
  };

  return (
    <section aria-labelledby="test-github" className="flex flex-col gap-3">
      <h2 id="test-github" className="text-lg font-semibold">
        Test the Connection
      </h2>
      <form onSubmit={(e) => void submit(e)} className="flex max-w-xl flex-col gap-3" noValidate>
        <TextField
          label="Check one repo (optional)"
          hint="A clone URL such as https://github.com/acme/host.git: the test also proves the App is installed on it and can read it."
          name="test-git-url"
          autoCapitalize="none"
          spellCheck={false}
          value={gitUrl}
          onChange={(e) => {
            setGitUrl(e.target.value);
          }}
        />
        <Button type="submit" busy={busy} className={`${buttonClass} self-start`}>
          {busy ? 'Testing…' : 'Test connection'}
        </Button>
      </form>

      {outcome?.ok === true && (
        <div role="status" className="flex flex-col gap-2 rounded-lg border border-border p-3">
          {outcome.result.repo !== undefined && (
            <p>The App is installed on {outcome.result.repo} and can read it.</p>
          )}
          {(outcome.result.installations ?? []).length === 0 ? (
            <p>The App is not installed on any account yet. Install it on your organisation.</p>
          ) : (
            <>
              <p>Installed on:</p>
              <ul className="list-disc pl-6">
                {outcome.result.installations?.map((i) => (
                  <li key={i.account}>
                    {i.account} ({i.accountType}):{' '}
                    {i.repositories === 'all' ? 'all repositories' : 'selected repositories'}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}
