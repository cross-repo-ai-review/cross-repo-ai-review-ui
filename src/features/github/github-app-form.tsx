import { useState, type ChangeEvent, type FormEvent } from 'react';
import { cancelButtonClass, DialogActions } from '../../components/dialog';
import { buttonClass, Button, TextField } from '../../components/form';
import { useToast } from '../../components/toast';
import { useSaveGitHubApp, type GitHubApp } from './use-github-app';

interface Problems {
  appId?: string;
  privateKey?: string;
  webhookSecret?: string;
}

/** Checks what can be checked without the hub; the hub checks the key for real. */
export function problemsIn(f: {
  appId: string;
  privateKey: string;
  webhookSecret: string;
}): Problems {
  const problems: Problems = {};
  const id = Number(f.appId.trim());
  if (!/^\d+$/.test(f.appId.trim()) || !Number.isSafeInteger(id) || id < 1)
    problems.appId = 'Enter the numeric App ID from the App’s settings page.';
  const key = f.privateKey.trim();
  if (!key.includes('-----BEGIN') || !key.includes('PRIVATE KEY-----'))
    problems.privateKey = 'Paste the whole .pem file, from -----BEGIN to -----END.';
  else if (key.includes('ENCRYPTED'))
    problems.privateKey = 'The key must not be encrypted with a passphrase.';
  const secret = f.webhookSecret.trim();
  if (secret !== '' && (secret.length < 32 || secret.length > 512))
    problems.webhookSecret =
      'The webhook secret is 32 to 512 characters, for example from openssl rand -hex 32.';
  return problems;
}

/** Connects the App, or replaces it. The key and the secret are write-only: the hub never shows them again. */
export function GitHubAppForm({
  saved,
  onSaved,
  onCancel,
}: {
  saved: GitHubApp | null;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const save = useSaveGitHubApp();
  const toast = useToast();
  const [appId, setAppId] = useState(saved === null ? '' : String(saved.appId));
  const [privateKey, setPrivateKey] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [problems, setProblems] = useState<Problems>({});
  const [busy, setBusy] = useState(false);

  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file !== undefined) setPrivateKey(await file.text());
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const found = problemsIn({ appId, privateKey, webhookSecret });
    setProblems(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    const outcome = await save({
      appId: Number(appId.trim()),
      privateKey: privateKey.trim(),
      ...(webhookSecret.trim() !== '' && { webhookSecret: webhookSecret.trim() }),
    });
    setBusy(false);
    if (outcome.ok) {
      // Nothing secret stays in the page once it is saved.
      setPrivateKey('');
      setWebhookSecret('');
      toast.success('GitHub App saved. Test the connection to check it.');
      onSaved();
    } else toast.error(outcome.message);
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-1 flex-col gap-4" noValidate>
      <TextField
        label="App ID"
        hint="The number at the top of the App’s settings page on GitHub."
        name="app-id"
        inputMode="numeric"
        autoComplete="off"
        required
        value={appId}
        error={problems.appId}
        onChange={(e) => {
          setAppId(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor="github-private-key" className="font-medium">
          Private Key
        </label>
        <textarea
          id="github-private-key"
          name="private-key"
          rows={6}
          required
          autoComplete="off"
          spellCheck={false}
          value={privateKey}
          aria-invalid={problems.privateKey !== undefined}
          aria-describedby="github-private-key-hint"
          placeholder="-----BEGIN RSA PRIVATE KEY-----"
          onChange={(e) => {
            setPrivateKey(e.target.value);
          }}
          className="rounded-md border border-border bg-surface px-3 py-2 font-mono text-sm"
        />
        <p id="github-private-key-hint" className="text-sm text-fg-muted">
          Paste the .pem file, or choose it below. It is saved encrypted and never shown again
          {saved !== null && ', saving replaces the key that is saved now, so paste it again'}.
        </p>
        <label className="text-sm">
          <span className="sr-only">Choose the .pem file</span>
          <input type="file" accept=".pem,text/plain" onChange={(e) => void readFile(e)} />
        </label>
        {problems.privateKey !== undefined && (
          <p className="text-sm text-danger">{problems.privateKey}</p>
        )}
      </div>
      <TextField
        label="Webhook secret"
        type="password"
        hint={
          saved?.hasWebhookSecret === true
            ? 'A webhook secret is saved. Leave this empty to keep it, or type a new one.'
            : 'Only if the App’s webhook is Active: the secret you gave GitHub. Leave empty otherwise.'
        }
        name="webhook-secret"
        autoComplete="new-password"
        value={webhookSecret}
        error={problems.webhookSecret}
        onChange={(e) => {
          setWebhookSecret(e.target.value);
        }}
      />
      <DialogActions>
        <button type="button" onClick={onCancel} className={cancelButtonClass}>
          Cancel
        </button>
        <Button type="submit" busy={busy} className={buttonClass}>
          {busy ? 'Saving…' : saved === null ? 'Connect GitHub App' : 'Save changes'}
        </Button>
      </DialogActions>
    </form>
  );
}
