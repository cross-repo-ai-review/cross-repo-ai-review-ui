import { useState, type FormEvent } from 'react';
import { cancelButtonClass, DialogActions } from '../../components/dialog';
import { buttonClass, Button, SelectField, TextField } from '../../components/form';
import { useToast } from '../../components/toast';
import {
  useProviderActions,
  typeWords,
  type NewProvider,
  type ProviderType,
} from './use-providers';

const NAME = /^[A-Za-z][A-Za-z0-9-]{0,54}$/;

interface Fields {
  name: string;
  type: ProviderType;
  model: string;
  baseUrl: string;
  apiVersion: string;
  command: string;
  contextWindow: string;
  maxOutputTokens: string;
  temperature: string;
  timeoutMs: string;
  maxConcurrency: string;
  supportsJsonOutput: boolean;
  dataLocation: 'local' | 'external';
  credential: string;
  acknowledge: boolean;
}

type Problems = Partial<Record<keyof Fields, string>>;

const typeOptions = (Object.keys(typeWords) as ProviderType[]).map((value) => ({
  value,
  label: typeWords[value],
}));

const isUrl = (text: string) => {
  try {
    const url = new URL(text);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
};
const wholeNumber = (text: string, min: number) => {
  const n = Number(text);
  return text.trim() !== '' && Number.isInteger(n) && n >= min;
};

/** Checks what can be checked without the hub; the hub still has the last word. */
export function problemsIn(f: Fields): Problems {
  const problems: Problems = {};
  if (!NAME.test(f.name.trim()))
    problems.name = 'Start with a letter, then letters, digits or dashes, up to 55 characters.';
  if (f.model.trim() === '') problems.model = 'Enter the name of the model.';
  const url = f.baseUrl.trim();
  if (f.type === 'openai-compatible' && url === '')
    problems.baseUrl = 'Enter the address of the server, for example http://gpu-box:11434/v1.';
  else if (url !== '' && !isUrl(url)) problems.baseUrl = 'Enter an http or https address.';
  if (!wholeNumber(f.contextWindow, 1)) problems.contextWindow = 'Enter a whole number above 0.';
  if (!wholeNumber(f.maxOutputTokens, 1))
    problems.maxOutputTokens = 'Enter a whole number above 0.';
  const temperature = Number(f.temperature);
  if (f.temperature.trim() === '' || !Number.isFinite(temperature) || temperature < 0)
    problems.temperature = 'Enter a number, 0 or more.';
  if (!wholeNumber(f.timeoutMs, 1)) problems.timeoutMs = 'Enter the time in milliseconds.';
  if (!wholeNumber(f.maxConcurrency, 1)) problems.maxConcurrency = 'Enter a whole number above 0.';
  if (f.dataLocation === 'external' && !f.acknowledge)
    problems.acknowledge = 'Tick the box to agree that code may leave the network.';
  return problems;
}

/** Adds a model provider. Its settings cannot be changed later, so a mistake means remove and add again. */
export function AddProviderForm({
  onAdded,
  onCancel,
}: {
  onAdded: (name: string) => void;
  onCancel: () => void;
}) {
  const { add } = useProviderActions();
  const toast = useToast();
  const [f, setF] = useState<Fields>({
    name: '',
    type: 'openai-compatible',
    model: '',
    baseUrl: '',
    apiVersion: '',
    command: '',
    contextWindow: '32000',
    maxOutputTokens: '4096',
    temperature: '0',
    timeoutMs: '120000',
    maxConcurrency: '1',
    supportsJsonOutput: true,
    dataLocation: 'local',
    credential: '',
    acknowledge: false,
  });
  const [problems, setProblems] = useState<Problems>({});
  const [busy, setBusy] = useState(false);

  const set =
    <K extends keyof Fields>(key: K) =>
    (value: Fields[K]) => {
      setF((current) => ({ ...current, [key]: value }));
    };
  const text = (key: keyof Fields) => ({
    value: String(f[key]),
    error: problems[key],
    onChange: (e: { target: { value: string } }) => {
      set(key)(e.target.value as never);
    },
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const found = problemsIn(f);
    setProblems(found);
    if (Object.keys(found).length > 0) return;

    const body: NewProvider = {
      name: f.name.trim(),
      type: f.type,
      model: f.model.trim(),
      contextWindow: Number(f.contextWindow),
      maxOutputTokens: Number(f.maxOutputTokens),
      supportsJsonOutput: f.supportsJsonOutput,
      temperature: Number(f.temperature),
      timeoutMs: Number(f.timeoutMs),
      maxConcurrency: Number(f.maxConcurrency),
      dataLocation: f.dataLocation,
      ...(f.type !== 'agent-cli' && f.baseUrl.trim() !== '' && { baseUrl: f.baseUrl.trim() }),
      ...(f.type === 'anthropic' &&
        f.apiVersion.trim() !== '' && { apiVersion: f.apiVersion.trim() }),
      ...(f.type === 'agent-cli' && f.command.trim() !== '' && { command: f.command.trim() }),
      ...(f.credential !== '' && { credential: f.credential }),
      ...(f.dataLocation === 'external' && { acknowledgeExternal: true }),
    };
    setBusy(true);
    const outcome = await add(body);
    setBusy(false);
    if (!outcome.ok) {
      toast.error(outcome.message);
      return;
    }
    toast.success(`Provider ${body.name} added. Test the connection to check it.`);
    onAdded(body.name);
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-1 flex-col gap-4" noValidate>
      <TextField
        label="Name"
        hint="A letter, then letters, digits or dashes. It cannot be changed later."
        name="provider-name"
        autoCapitalize="none"
        spellCheck={false}
        required
        {...text('name')}
      />
      <SelectField
        label="Type"
        name="provider-type"
        value={f.type}
        options={typeOptions}
        hint={
          f.type === 'openai-compatible'
            ? 'Ollama, vLLM, LM Studio and gateways.'
            : f.type === 'anthropic'
              ? 'The Anthropic API, or a gateway in front of it.'
              : 'Claude Code run headless on the worker.'
        }
        onChange={(e) => {
          set('type')(e.target.value as ProviderType);
        }}
      />
      <TextField
        label="Model"
        name="provider-model"
        autoCapitalize="none"
        spellCheck={false}
        required
        {...text('model')}
      />
      {f.type !== 'agent-cli' && (
        <TextField
          label="Base URL"
          hint={
            f.type === 'openai-compatible'
              ? 'The server address, ending in /v1.'
              : 'Leave empty for the public Anthropic API, or give a gateway.'
          }
          name="provider-base-url"
          autoCapitalize="none"
          spellCheck={false}
          required={f.type === 'openai-compatible'}
          {...text('baseUrl')}
        />
      )}
      {f.type === 'anthropic' && (
        <TextField
          label="API Version"
          hint="The anthropic-version header. Leave empty for the default."
          name="provider-api-version"
          autoCapitalize="none"
          spellCheck={false}
          {...text('apiVersion')}
        />
      )}
      {f.type === 'agent-cli' && (
        <TextField
          label="Command"
          hint="The program to run. Leave empty for claude."
          name="provider-command"
          autoCapitalize="none"
          spellCheck={false}
          {...text('command')}
        />
      )}
      {f.type !== 'agent-cli' && (
        <TextField
          label="API Key"
          type="password"
          hint="Saved encrypted and never shown again. Leave empty if the server needs none."
          name="provider-credential"
          autoComplete="new-password"
          {...text('credential')}
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Context Window"
          hint="In tokens."
          name="provider-context"
          inputMode="numeric"
          required
          {...text('contextWindow')}
        />
        <TextField
          label="Max Output Tokens"
          name="provider-max-output"
          inputMode="numeric"
          required
          {...text('maxOutputTokens')}
        />
        <TextField
          label="Temperature"
          name="provider-temperature"
          inputMode="decimal"
          {...text('temperature')}
        />
        <TextField
          label="Timeout"
          hint="In milliseconds."
          name="provider-timeout"
          inputMode="numeric"
          {...text('timeoutMs')}
        />
        <TextField
          label="Max Concurrency"
          hint="Calls at the same time."
          name="provider-concurrency"
          inputMode="numeric"
          {...text('maxConcurrency')}
        />
      </div>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          checked={f.supportsJsonOutput}
          onChange={(e) => {
            set('supportsJsonOutput')(e.target.checked);
          }}
          className="size-5"
        />
        Supports JSON Output
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="font-medium">Where Does the Data Go?</legend>
        {(
          [
            { value: 'local', label: 'Local: code stays on your network' },
            { value: 'external', label: 'External: code may be sent outside your network' },
          ] as const
        ).map((choice) => (
          <label key={choice.value} className="flex min-h-11 items-center gap-3">
            <input
              type="radio"
              name="provider-data-location"
              checked={f.dataLocation === choice.value}
              onChange={() => {
                set('dataLocation')(choice.value);
              }}
              className="size-5"
            />
            {choice.label}
          </label>
        ))}
      </fieldset>
      {f.dataLocation === 'external' && (
        <div className="flex flex-col gap-1">
          <label className="flex min-h-11 items-start gap-3">
            <input
              type="checkbox"
              checked={f.acknowledge}
              onChange={(e) => {
                set('acknowledge')(e.target.checked);
              }}
              aria-invalid={problems.acknowledge !== undefined}
              className="mt-1 size-5"
            />
            <span>
              I agree that code of repos that are not marked local only may be sent to this provider
              <span className="block text-sm text-fg-muted">
                You are recorded as having agreed, with the time.
              </span>
            </span>
          </label>
          {problems.acknowledge !== undefined && (
            <p className="text-sm text-danger">{problems.acknowledge}</p>
          )}
        </div>
      )}
      <DialogActions>
        <button type="button" onClick={onCancel} className={cancelButtonClass}>
          Cancel
        </button>
        <Button type="submit" busy={busy} className={buttonClass}>
          {busy ? 'Adding…' : 'Add provider'}
        </Button>
      </DialogActions>
    </form>
  );
}
