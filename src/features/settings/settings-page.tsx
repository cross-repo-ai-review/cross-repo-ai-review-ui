import { useState, type FormEvent } from 'react';
import { ActionsMenu } from '../../components/actions-menu';
import { DataTable, type Column } from '../../components/data-table';
import { Button, buttonClass } from '../../components/form';
import { ErrorState, LoadingState } from '../../components/states';
import { useToast } from '../../components/toast';
import { hasRole } from '../../lib/roles';
import { useQueryView } from '../../lib/use-query-view';
import { useSession } from '../session/session';
import { fieldText, hintOf, parseField, resetsTo, shown, sourceWords, whenApplied } from './format';
import {
  useChangeSettings,
  usePlatformSettings,
  type DeploymentSetting,
  type Setting,
  type SettingGroup,
  type SettingValue,
} from './use-settings';

/** The settings of the hub, each with its default, so a hub can run on them or be changed to fit. */
export function SettingsPage() {
  const session = useSession();
  const canEdit = session.status === 'signed-in' && hasRole(session.role, 'admin');
  const query = usePlatformSettings();
  const view = useQueryView(query);
  const settings = query.data;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">Platform Settings</h1>
        <p className="text-fg-muted">
          Every setting has a default, so the hub runs as it is or you change what your situation
          needs. A value set here beats the environment variable of the same setting, and Reset to
          Default removes it. Most changes apply within a few seconds. A setting that says it
          applies after a restart waits until the hub and the worker restart, and System Status
          shows when one is waiting. {!canEdit && 'Only an admin can change settings.'}
        </p>
      </div>

      {settings === undefined && view.pending && <LoadingState label="Loading the settings…" />}
      {view.failure !== undefined && (
        <ErrorState
          title="Could Not Load the Settings"
          message={view.failure.message}
          onRetry={() => void query.refetch()}
          busy={query.isFetching}
        />
      )}
      {settings !== undefined && (
        <>
          {settings.groups.map((group) => (
            <GroupForm key={group.id} group={group} canEdit={canEdit} />
          ))}
          <Deployment items={settings.deployment} />
        </>
      )}
    </div>
  );
}

function GroupForm({ group, canEdit }: { group: SettingGroup; canEdit: boolean }) {
  const change = useChangeSettings();
  const toast = useToast();
  /** What was typed, by key, for the fields that were touched. */
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState<string | undefined>();

  const textOf = (s: Setting) => typed[s.key] ?? fieldText(s.value);
  const dirty = group.settings.filter(
    (s) => s.key in typed && typed[s.key]?.trim() !== fieldText(s.value),
  );

  const forget = (key: string) => {
    setTyped((t) => Object.fromEntries(Object.entries(t).filter(([k]) => k !== key)));
    setProblems((p) => Object.fromEntries(Object.entries(p).filter(([k]) => k !== key)));
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || dirty.length === 0) return;
    const found: Record<string, string> = {};
    const changes: Record<string, SettingValue> = {};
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
    for (const s of dirty) forget(s.key);
    toast.success(
      `Saved ${String(dirty.length)} ${dirty.length === 1 ? 'setting' : 'settings'} in ${group.label}. ${whenApplied(dirty)}`,
    );
  };

  const reset = async (s: Setting) => {
    setResetting(s.key);
    const outcome = await change({ [s.key]: null });
    setResetting(undefined);
    if (!outcome.ok) {
      toast.error(outcome.message);
      return;
    }
    forget(s.key);
    toast.success(`${s.label} is back to ${resetsTo(s)}. ${whenApplied([s])}`);
  };

  const columns: Column<Setting, never>[] = [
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
        if (!canEdit) return <span>{shown(s, s.value)}</span>;
        const hintId = `${group.id}-${s.key}-hint`;
        const problem = problems[s.key];
        return (
          <div className="flex min-w-48 flex-col gap-1">
            {s.kind === 'choice' ? (
              <select
                aria-label={s.label}
                aria-describedby={hintId}
                value={textOf(s)}
                onChange={(e) => {
                  setTyped((t) => ({ ...t, [s.key]: e.target.value }));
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
                  setTyped((t) => ({ ...t, [s.key]: e.target.value }));
                }}
                className="min-h-11 rounded-md border border-border bg-surface px-3 text-base"
              />
            )}
            <p id={hintId} className="text-sm text-fg-muted">
              {hintOf(s)}
              {s.kind === 'integer' && s.unit === 'milliseconds' && parseField(s, textOf(s)).ok
                ? ` ${shown(s, Number(textOf(s).trim())).replace(/^.*\((.*)\)$/, '= $1')}`
                : ''}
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
    { id: 'default', header: 'Default', render: (s) => shown(s, s.default) },
    {
      id: 'source',
      header: 'Source',
      render: (s) => (
        <span
          data-source={s.source}
          className={s.source === 'custom' ? 'font-medium text-accent' : ''}
        >
          {sourceWords(s)}
        </span>
      ),
    },
    ...(canEdit
      ? [
          {
            id: 'actions',
            header: 'Actions',
            render: (s: Setting) =>
              s.source === 'custom' ? (
                <ActionsMenu
                  label={`Actions for ${s.label}`}
                  busy={resetting === s.key}
                  items={[
                    {
                      id: 'reset',
                      label: 'Reset to Default',
                      onSelect: () => void reset(s),
                    },
                  ]}
                />
              ) : (
                <span className="text-fg-muted">Not customized</span>
              ),
          } satisfies Column<Setting, never>,
        ]
      : []),
  ];

  return (
    <section aria-labelledby={`group-${group.id}`} className="flex flex-col gap-3">
      <div>
        <h2 id={`group-${group.id}`} className="text-lg font-semibold">
          {group.label}
        </h2>
        <p className="text-fg-muted">{group.description}</p>
      </div>
      <form onSubmit={(e) => void save(e)} className="flex flex-col gap-3" noValidate>
        <DataTable
          caption={group.label}
          columns={columns}
          rows={group.settings}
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

function Deployment({ items }: { items: readonly DeploymentSetting[] }) {
  const columns: Column<DeploymentSetting, never>[] = [
    {
      id: 'name',
      header: 'Setting',
      render: (d) => (
        <div>
          <p className="font-medium">{d.label}</p>
          <code className="text-sm">{d.env}</code>
        </div>
      ),
    },
    {
      id: 'value',
      header: 'Value',
      render: (d) => {
        if (d.value !== null)
          return (
            <span className="break-all">
              {d.value}
              {!d.set && <span className="text-fg-muted"> (default)</span>}
            </span>
          );
        return <span className="text-fg-muted">{d.set ? 'Set, never shown' : 'Not set'}</span>;
      },
    },
    {
      id: 'description',
      header: 'What It Is',
      render: (d) => <span className="max-w-md text-sm text-fg-muted">{d.description}</span>,
    },
  ];
  return (
    <section aria-labelledby="group-deployment" className="flex flex-col gap-3">
      <div>
        <h2 id="group-deployment" className="text-lg font-semibold">
          Set by the Deployment
        </h2>
        <p className="text-fg-muted">
          These are needed before the hub can read its database, or would lock everyone out if they
          were wrong, so they are changed where the hub is installed and not here. Secrets are never
          shown.
        </p>
      </div>
      <DataTable
        caption="Set by the deployment"
        columns={columns}
        rows={items}
        rowKey={(d) => d.env}
        busy={false}
      />
    </section>
  );
}
