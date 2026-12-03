import { useState, type FormEvent } from 'react';
import { useQueryView } from '../../lib/use-query-view';
import { cancelButtonClass, Dialog, DialogActions } from '../../components/dialog';
import { buttonClass, Button, SelectField } from '../../components/form';
import { ErrorState, LoadingState } from '../../components/states';
import { useToast } from '../../components/toast';
import { DataTable, type Column } from '../../components/data-table';
import {
  roleDetails,
  useProviderActions,
  useProviderOptions,
  useRoles,
  type Provider,
  type RoleName,
  type Roles,
} from './use-providers';

const NONE = '';

function EditRolesForm({
  roles,
  providers,
  onSaved,
  onCancel,
}: {
  roles: Roles;
  providers: readonly Provider[];
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { setRoles } = useProviderActions();
  const toast = useToast();
  const [chosen, setChosen] = useState<Record<RoleName, string>>({
    reasoning: roles.reasoning ?? NONE,
    summary: roles.summary ?? NONE,
    extraction: roles.extraction ?? NONE,
    fallback: roles.fallback ?? NONE,
  });
  const [busy, setBusy] = useState(false);
  const options = [
    { value: NONE, label: 'Not set' },
    ...providers.map((p) => ({
      value: p.name,
      label: `${p.name} (${p.dataLocation}${p.enabled ? '' : ', disabled'})`,
    })),
  ];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    const outcome = await setRoles({
      reasoning: chosen.reasoning === NONE ? null : chosen.reasoning,
      summary: chosen.summary === NONE ? null : chosen.summary,
      extraction: chosen.extraction === NONE ? null : chosen.extraction,
      fallback: chosen.fallback === NONE ? null : chosen.fallback,
    });
    setBusy(false);
    if (outcome.ok) {
      toast.success('Role mapping saved.');
      onSaved();
    } else toast.error(outcome.message);
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-1 flex-col gap-4" noValidate>
      {roleDetails.map(({ role, label, purpose }) => (
        <SelectField
          key={role}
          label={label}
          name={`role-${role}`}
          value={chosen[role]}
          options={options}
          hint={purpose}
          onChange={(e) => {
            setChosen({ ...chosen, [role]: e.target.value });
          }}
        />
      ))}
      <DialogActions>
        <button type="button" onClick={onCancel} className={cancelButtonClass}>
          Cancel
        </button>
        <Button type="submit" busy={busy} className={buttonClass}>
          {busy ? 'Submitting…' : 'Submit'}
        </Button>
      </DialogActions>
    </form>
  );
}

type Row = (typeof roleDetails)[number];

/** Which provider serves each role, and the drawer that changes it. */
export function RolesSection({ canChange }: { canChange: boolean }) {
  const roles = useRoles();
  const providers = useProviderOptions();
  const [editing, setEditing] = useState(false);
  const byName = new Map((providers.data?.items ?? []).map((p) => [p.name, p]));

  const columns: Column<Row, never>[] = [
    { id: 'role', header: 'Role', render: (r) => <span className="font-medium">{r.label}</span> },
    { id: 'purpose', header: 'What it does', render: (r) => r.purpose },
    {
      id: 'provider',
      header: 'Provider',
      render: (r) => {
        const name = roles.data?.[r.role] ?? null;
        if (name === null) return <span className="text-fg-muted">Not set</span>;
        const provider = byName.get(name);
        return (
          <span>
            {name}
            {provider !== undefined && (
              <span className="text-fg-muted">
                {' '}
                ({provider.dataLocation}
                {provider.enabled ? '' : ', disabled'})
              </span>
            )}
          </span>
        );
      },
    },
  ];

  const rolesView = useQueryView(roles);
  return (
    <section aria-labelledby="roles" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="roles" className="text-lg font-semibold">
          Role Mapping
        </h2>
        {canChange && roles.data !== undefined && (
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-md border border-border px-4"
            onClick={() => {
              setEditing(true);
            }}
          >
            Edit roles
          </button>
        )}
      </div>
      {rolesView.pending && <LoadingState label="Loading the roles…" />}
      {rolesView.failure !== undefined && (
        <ErrorState
          title="Could Not Load the Roles"
          message={rolesView.failure.message}
          onRetry={() => void roles.refetch()}
          busy={roles.isFetching}
        />
      )}
      {roles.data !== undefined && (
        <DataTable
          caption="Role mapping"
          columns={columns}
          rows={roleDetails}
          rowKey={(r) => r.role}
          busy={roles.isFetching}
        />
      )}
      {editing && roles.data !== undefined && (
        <Dialog
          title="Edit Roles"
          variant="drawer"
          onClose={() => {
            setEditing(false);
          }}
        >
          <EditRolesForm
            roles={roles.data}
            providers={providers.data?.items ?? []}
            onCancel={() => {
              setEditing(false);
            }}
            onSaved={() => {
              setEditing(false);
            }}
          />
        </Dialog>
      )}
    </section>
  );
}
