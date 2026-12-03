import { useState } from 'react';
import { ActionsMenu, type ActionItem } from '../../components/actions-menu';
import { DataTable, type Column, type SortOrder } from '../../components/data-table';
import { ConfirmDialog, Dialog } from '../../components/dialog';
import { useToast } from '../../components/toast';
import { useSession } from '../session/session';
import { EditUserForm } from './edit-user-form';
import { useUserActions, type Outcome, type User, type UserSort } from './use-users';

const when = (iso: string) => new Date(iso).toLocaleString();

/** What the account's state means for the admin, in words (never colour alone). */
export function status(user: User): string {
  if (!user.enabled) return 'Disabled: cannot log in';
  if (user.mustChangePassword)
    return user.tempPasswordExpiresAt === undefined
      ? 'Has not chosen a password yet'
      : `Temporary Password expires ${when(user.tempPasswordExpiresAt)}`;
  return 'Active';
}

export function UsersTable({
  users,
  sort,
  order,
  onSort,
  busy,
}: {
  users: readonly User[];
  sort: UserSort;
  order: SortOrder;
  onSort: (key: UserSort) => void;
  busy: boolean;
}) {
  const session = useSession();
  const toast = useToast();
  const { change, remove, sendNewPassword } = useUserActions();
  const [working, setWorking] = useState(false);
  const [editing, setEditing] = useState<User | undefined>();
  const [disabling, setDisabling] = useState<User | undefined>();
  const [deleting, setDeleting] = useState<User | undefined>();
  const own = session.status === 'signed-in' ? session.username : undefined;
  const label = (user: User) => user.name ?? user.email ?? user.username;

  // One place for the busy flag and for turning the hub's answer into a toast.
  const run = async (action: () => Promise<Outcome>, success: string) => {
    setWorking(true);
    const outcome = await action();
    setWorking(false);
    setDisabling(undefined);
    setDeleting(undefined);
    if (outcome.ok) toast.success(success);
    else toast.error(outcome.message);
  };

  const actionsOf = (user: User): ActionItem[] => [
    {
      id: 'edit',
      label: 'Edit',
      onSelect: () => {
        setEditing(user);
      },
    },
    ...(user.enabled && user.email !== undefined
      ? [
          {
            id: 'reset',
            label: 'Reset password',
            onSelect: () =>
              void run(
                () => sendNewPassword(user.id),
                `A new password was emailed to ${user.email ?? ''}.`,
              ),
          },
        ]
      : []),
    user.enabled
      ? {
          id: 'disable',
          label: 'Disable',
          onSelect: () => {
            setDisabling(user);
          },
        }
      : {
          id: 'enable',
          label: 'Enable',
          onSelect: () =>
            void run(() => change(user.id, { enabled: true }), `${label(user)} enabled.`),
        },
    {
      id: 'delete',
      label: 'Delete',
      danger: true,
      separatorBefore: true,
      onSelect: () => {
        setDeleting(user);
      },
    },
  ];

  const columns: Column<User, UserSort>[] = [
    {
      id: 'name',
      header: 'Name',
      sortKey: 'name',
      render: (user) => (
        <span className="font-medium">
          {user.name ?? <span className="font-normal text-fg-muted">No name</span>}
          {user.username === own && <span className="ml-2 font-normal text-fg-muted">(you)</span>}
        </span>
      ),
    },
    {
      id: 'email',
      header: 'Email',
      sortKey: 'username',
      // The default admin has no address, it logs in as `admin`.
      render: (user) => <span className="break-all">{user.email ?? user.username}</span>,
    },
    {
      id: 'status',
      header: 'Status',
      sortKey: 'status',
      render: (user) => <span>{status(user)}</span>,
    },
    {
      id: 'role',
      header: 'Role',
      sortKey: 'role',
      render: (user) => user.role.charAt(0).toUpperCase() + user.role.slice(1),
    },
    {
      id: 'lastLogin',
      header: 'Last login',
      sortKey: 'lastSignInAt',
      render: (user) =>
        user.lastSignInAt === undefined ? (
          <span className="text-fg-muted">Never</span>
        ) : (
          <time dateTime={user.lastSignInAt}>{when(user.lastSignInAt)}</time>
        ),
    },
    {
      id: 'added',
      header: 'Added',
      sortKey: 'createdAt',
      render: (user) => (
        <time dateTime={user.createdAt}>{new Date(user.createdAt).toLocaleDateString()}</time>
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      render: (user) =>
        user.username === own ? (
          <span className="text-sm text-fg-muted">You cannot change your own account.</span>
        ) : (
          <ActionsMenu
            label={`Actions for ${label(user)}`}
            items={actionsOf(user)}
            busy={working}
          />
        ),
    },
  ];

  return (
    <>
      <DataTable
        caption="People"
        columns={columns}
        rows={users}
        rowKey={(user) => user.id}
        sort={sort}
        order={order}
        onSort={onSort}
        busy={busy}
      />
      {editing !== undefined && (
        <Dialog
          title="Edit Person"
          variant="drawer"
          onClose={() => {
            setEditing(undefined);
          }}
        >
          <EditUserForm
            user={editing}
            onCancel={() => {
              setEditing(undefined);
            }}
            onSaved={() => {
              setEditing(undefined);
            }}
          />
        </Dialog>
      )}
      {disabling !== undefined && (
        <ConfirmDialog
          title={`Disable ${label(disabling)}`}
          confirmLabel="Yes, disable"
          busy={working}
          onCancel={() => {
            setDisabling(undefined);
          }}
          onConfirm={() =>
            void run(
              () => change(disabling.id, { enabled: false }),
              `${label(disabling)} disabled.`,
            )
          }
        >
          {label(disabling)} is logged out at once and cannot log in until you enable them again.
        </ConfirmDialog>
      )}
      {deleting !== undefined && (
        <ConfirmDialog
          title={`Delete ${label(deleting)}`}
          confirmLabel="Yes, delete"
          busy={working}
          onCancel={() => {
            setDeleting(undefined);
          }}
          onConfirm={() => void run(() => remove(deleting.id), `${label(deleting)} deleted.`)}
        >
          {label(deleting)} is deleted for good and logged out at once. Their earlier entries in the
          audit log stay. To stop someone logging in but keep the account, disable it instead.
        </ConfirmDialog>
      )}
    </>
  );
}
