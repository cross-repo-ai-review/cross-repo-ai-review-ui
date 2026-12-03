import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { ActionsMenu } from '../../components/actions-menu';
import { DataTable, type Column } from '../../components/data-table';
import { Button, buttonClass } from '../../components/form';
import { ErrorState, LoadingState } from '../../components/states';
import { useToast } from '../../components/toast';
import { hasRole } from '../../lib/roles';
import { useQueryView } from '../../lib/use-query-view';
import { fieldText, parseField } from '../settings/format';
import { NoticeChannelSection } from './notice-channel-section';
import { useSession } from '../session/session';
import {
  useChangeRepoConfig,
  useRepoConfig,
  type RepoConfig,
  type RepoSetting,
  type OverrideValue,
  type RepoSettingValue,
} from './use-repo-config';

const when = (iso: string) => new Date(iso).toLocaleString();
const shown = (value: RepoSettingValue) =>
  Array.isArray(value)
    ? value.length === 0
      ? 'None'
      : value.join(', ')
    : typeof value === 'number'
      ? value.toLocaleString('en-US')
      : value;

/** A hard limit's value in words: what an empty list or a zero means is part of the answer. */
export function limitShown(key: string, value: RepoSettingValue): string {
  if (key === 'limits.maxTokensPerRun' && typeof value === 'number')
    return value === 0 ? 'No limit' : `${value.toLocaleString('en-US')} tokens`;
  if (key === 'limits.allowedModels' && Array.isArray(value) && value.length === 0)
    return 'Any model';
  return shown(value);
}

/** Where the platform value of a hard limit comes from, in words. */
const limitOrigin = (source: RepoSetting['platformSource']) =>
  source === 'custom'
    ? 'Set in Settings'
    : source === 'deployment'
      ? 'From the environment'
      : 'Default';

/** Where a value comes from, in words (never colour alone). */
export function repoSourceWords(source: RepoSetting['source']): string {
  switch (source) {
    case 'hard-limit':
      return 'Hard limit, set for the whole hub';
    case 'repo-override':
      return 'Repo override, set by an admin';
    case 'repo-file':
      return 'Repo file, from the tracked branch';
    case 'custom':
      return 'Platform, set in Settings';
    case 'deployment':
      return 'Platform, from the environment';
    case 'default':
      return 'Default';
  }
}

const hintOf = (s: RepoSetting) =>
  s.kind === 'list'
    ? 'Separate items with commas.'
    : s.kind === 'text'
      ? 'A short text.'
      : s.kind === 'integer'
        ? 'A whole number. The hub says if it is outside the limits.'
        : '';

/**
 * The review settings of one repo: the value reviews use, where it comes from
 * (the admin's override for the repo, the repo file on the tracked branch, then the platform), what
 * the repo file said, and for an admin the override.
 */
export function RepoConfigPage() {
  const { repoId = '' } = useParams();
  const session = useSession();
  const canEdit = session.status === 'signed-in' && hasRole(session.role, 'admin');
  const query = useRepoConfig(repoId);
  const view = useQueryView(query);
  const config = query.data;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <p>
          <Link to={`/repos/${encodeURIComponent(repoId)}`} className="underline">
            Back to the repo
          </Link>
        </p>
        <h1 className="text-2xl font-semibold">Repo Config</h1>
        <p className="text-fg-muted">
          How reviews treat {repoId}. A value an admin sets for this repo beats the repo file on the
          tracked branch, which beats the platform value from Settings.{' '}
          {!canEdit && 'Only an admin can set a value for a repo.'}
        </p>
      </div>

      {config === undefined && view.pending && <LoadingState label="Loading the repo config…" />}
      {view.failure !== undefined && (
        <ErrorState
          title="Could Not Load the Repo Config"
          message={view.failure.message}
          onRetry={() => void query.refetch()}
          busy={query.isFetching}
        />
      )}
      {config !== undefined && (
        <>
          <RepoFile file={config.file} />
          <SettingsForm repoId={repoId} config={config} canEdit={canEdit} />
          <NoticeChannelSection repoId={repoId} canEdit={canEdit} />
          <HardLimits settings={config.settings.filter((s) => s.source === 'hard-limit')} />
        </>
      )}
    </div>
  );
}

function RepoFile({ file }: { file: RepoConfig['file'] }) {
  return (
    <section aria-labelledby="repo-file" className="flex flex-col gap-3">
      <h2 id="repo-file" className="text-lg font-semibold">
        Repo File
      </h2>
      {file === null ? (
        <p className="text-fg-muted">
          The file has not been read yet. It is read from the tracked branch after each scan.
        </p>
      ) : (
        <>
          <p>
            {file.state === 'absent' &&
              'There is no .cross-repo-ai-review.yml on the tracked branch, so the platform values apply.'}
            {file.state === 'valid' && 'The file is valid and its values are in use.'}
            {file.state === 'invalid' &&
              'The file has errors, so none of it is used and the platform values apply.'}{' '}
            <span className="text-fg-muted">
              Read at <code>{file.commitSha.slice(0, 7)}</code> on{' '}
              <time dateTime={file.readAt}>{when(file.readAt)}</time>.
            </span>
          </p>
          <Issues title="Errors" items={file.errors} />
          <Issues title="Warnings" items={file.warnings} />
        </>
      )}
    </section>
  );
}

function Issues({ title, items }: { title: string; items: { path: string; message: string }[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h3 className="font-medium">{title}</h3>
      <ul className="list-disc pl-6">
        {items.map((i) => (
          <li key={`${i.path}:${i.message}`}>
            {i.path !== '' && <code>{i.path}</code>}
            {i.path !== '' && ': '}
            {i.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

function SettingsForm({
  repoId,
  config,
  canEdit,
}: {
  repoId: string;
  config: RepoConfig;
  canEdit: boolean;
}) {
  const change = useChangeRepoConfig(repoId);
  const toast = useToast();
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState<string | undefined>();

  const textOf = (s: RepoSetting) => typed[s.key] ?? fieldText(s.value);
  const rows = config.settings.filter((s) => s.source !== 'hard-limit');
  const mode = rows.find((s) => s.key === 'gate.mode');
  // Counts what is typed too, so the reminder shows before a person saves blocking.
  const blocking = mode !== undefined && textOf(mode).trim() === 'blocking';
  const dirty = rows.filter((s) => s.key in typed && typed[s.key]?.trim() !== fieldText(s.value));
  const forget = (keys: readonly string[]) => {
    const drop = <T,>(from: Record<string, T>) =>
      Object.fromEntries(Object.entries(from).filter(([k]) => !keys.includes(k)));
    setTyped(drop);
    setProblems(drop);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || dirty.length === 0) return;
    const found: Record<string, string> = {};
    const changes: Record<string, OverrideValue> = {};
    for (const s of dirty) {
      const parsed = parseField(s, textOf(s));
      if (parsed.ok) changes[s.key] = parsed.value;
      else found[s.key] = parsed.problem;
    }
    setProblems(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    const outcome = await change(changes);
    setSaving(false);
    if (!outcome.ok) {
      toast.error(outcome.message);
      return;
    }
    forget(dirty.map((s) => s.key));
    toast.success(
      `Saved ${String(dirty.length)} ${dirty.length === 1 ? 'setting' : 'settings'} for ${repoId}.`,
    );
  };

  const removeOverride = async (s: RepoSetting) => {
    setResetting(s.key);
    const outcome = await change({ [s.key]: null });
    setResetting(undefined);
    if (!outcome.ok) {
      toast.error(outcome.message);
      return;
    }
    forget([s.key]);
    toast.success(`The override of ${s.label} is removed for ${repoId}.`);
  };

  const columns: Column<RepoSetting, never>[] = [
    {
      id: 'setting',
      header: 'Setting',
      render: (s) => (
        <div className="min-w-56 max-w-md">
          <p className="font-medium">{s.label}</p>
          <p className="text-sm text-fg-muted">{s.description}</p>
        </div>
      ),
    },
    {
      id: 'value',
      header: 'Value',
      render: (s) => {
        if (!canEdit) return <span>{shown(s.value)}</span>;
        const hintId = `${s.key}-hint`;
        const problem = problems[s.key];
        const onChange = (text: string) => {
          setTyped((t) => ({ ...t, [s.key]: text }));
        };
        return (
          <div className="flex min-w-48 flex-col gap-1">
            {s.kind === 'choice' ? (
              <select
                aria-label={s.label}
                aria-describedby={hintId}
                value={textOf(s)}
                onChange={(e) => {
                  onChange(e.target.value);
                }}
                className="min-h-11 rounded-md border border-border bg-surface px-3 text-base"
              >
                {(s.options ?? []).map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            ) : (
              <input
                aria-label={s.label}
                aria-describedby={hintId}
                aria-invalid={problem === undefined ? undefined : true}
                inputMode={s.kind === 'integer' ? 'numeric' : undefined}
                value={textOf(s)}
                onChange={(e) => {
                  onChange(e.target.value);
                }}
                className="min-h-11 rounded-md border border-border bg-surface px-3 text-base"
              />
            )}
            <p id={hintId} className="text-sm text-fg-muted">
              {hintOf(s)}
            </p>
            {problem !== undefined && (
              <p role="alert" className="text-sm text-danger">
                {problem}
              </p>
            )}
          </div>
        );
      },
    },
    { id: 'platform', header: 'Platform Value', render: (s) => shown(s.platformValue) },
    {
      id: 'source',
      header: 'Source',
      render: (s) => (
        <span
          data-source={s.source}
          className={s.source === 'repo-override' ? 'font-medium text-accent' : ''}
        >
          {repoSourceWords(s.source)}
        </span>
      ),
    },
    ...(canEdit
      ? [
          {
            id: 'actions',
            header: 'Actions',
            render: (s: RepoSetting) =>
              s.source === 'repo-override' ? (
                <ActionsMenu
                  label={`Actions for ${s.label}`}
                  busy={resetting === s.key}
                  items={[
                    {
                      id: 'remove',
                      label: 'Remove Override',
                      onSelect: () => void removeOverride(s),
                    },
                  ]}
                />
              ) : (
                <span className="text-fg-muted">No override</span>
              ),
          } satisfies Column<RepoSetting, never>,
        ]
      : []),
  ];

  return (
    <section aria-labelledby="review-settings" className="flex flex-col gap-3">
      <div>
        <h2 id="review-settings" className="text-lg font-semibold">
          Review Settings
        </h2>
        <p className="text-fg-muted">
          {config.override === null
            ? 'No admin has set a value for this repo.'
            : `Last override change by ${config.override.updatedBy} on ${when(config.override.updatedAt)}.`}
        </p>
      </div>
      {blocking && <BlockingReminder />}
      <form onSubmit={(e) => void save(e)} className="flex flex-col gap-3" noValidate>
        <DataTable
          caption="Review settings"
          columns={columns}
          rows={rows}
          rowKey={(s) => s.key}
          busy={saving}
        />
        {canEdit && (
          <Button
            type="submit"
            busy={saving}
            disabled={dirty.length === 0}
            className={`${buttonClass} self-end`}
          >
            Save Changes
          </Button>
        )}
      </form>
    </section>
  );
}

/**
 * Blocking only fails the check. GitHub merges stop when the check is marked required, and the hub
 * cannot see branch protection, so this says so.
 */
function BlockingReminder() {
  return (
    <div role="note" className="rounded-md border border-border bg-surface p-4">
      <p className="font-medium">Mark the Check as Required</p>
      <p className="text-fg-muted">
        In blocking mode a failed review fails its check, but GitHub only stops the merge when the
        check is required. The hub cannot see branch protection, so in the repo's GitHub settings
        add the check to the required status checks of the protected branch. A person with write
        access can still let a break through with the override label, and an outage never stops
        merges, because a check that waits too long ends as not reviewed.
      </p>
    </div>
  );
}

/** The hub's hard limits as this repo sees them: the same for every repo, and nothing here can change them. */
function HardLimits({ settings }: { settings: readonly RepoSetting[] }) {
  if (settings.length === 0) return null;
  const columns: Column<RepoSetting, never>[] = [
    {
      id: 'limit',
      header: 'Limit',
      render: (s) => (
        <div className="min-w-56 max-w-md">
          <p className="font-medium">{s.label}</p>
          <p className="text-sm text-fg-muted">{s.description}</p>
        </div>
      ),
    },
    { id: 'value', header: 'Value', render: (s) => limitShown(s.key, s.value) },
    { id: 'origin', header: 'Set', render: (s) => limitOrigin(s.platformSource) },
  ];
  return (
    <section aria-labelledby="hard-limits" className="flex flex-col gap-3">
      <div>
        <h2 id="hard-limits" className="text-lg font-semibold">
          Hard Limits
        </h2>
        <p className="text-fg-muted">
          Set for the whole hub, so they are the same for every repo. Neither the repo file nor an
          override here can change them. An admin changes them in{' '}
          <Link to="/settings/platform" className="underline">
            Settings
          </Link>
          .
        </p>
      </div>
      <DataTable
        caption="Hard limits"
        columns={columns}
        rows={[...settings]}
        rowKey={(s) => s.key}
        busy={false}
      />
    </section>
  );
}
