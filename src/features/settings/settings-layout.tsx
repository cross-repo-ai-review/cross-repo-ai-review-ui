import { NavLink, Outlet } from 'react-router';
import { hasRole, type Role } from '../../lib/roles';
import { useSession } from '../session/session';

/**
 * The screens under Settings, in the order they are shown: GitHub, Email, System, Platform, People.
 * Their addresses are unchanged. GitHub, Email, System and People are for admins, Platform can be
 * read by every role, so a viewer sees one pill.
 */
export const settingsPills: readonly { to: string; label: string; minRole?: Role }[] = [
  { to: '/settings/github', label: 'GitHub', minRole: 'admin' },
  { to: '/settings/email', label: 'Email', minRole: 'admin' },
  { to: '/system', label: 'System', minRole: 'admin' },
  { to: '/settings/platform', label: 'Platform' },
  { to: '/users', label: 'People', minRole: 'admin' },
];

/** The addresses that belong to Settings, so its menu entry stays lit on any of them. */
export const SETTINGS_AREA = ['/settings', '/system', '/users'] as const;

export const pillsFor = (role: Role | undefined) =>
  settingsPills.filter(
    (pill) => pill.minRole === undefined || (role !== undefined && hasRole(role, pill.minRole)),
  );

/** Where the Settings entry of the menu goes: the first pill the person can open. */
export const settingsLanding = (role: Role | undefined): string =>
  pillsFor(role)[0]?.to ?? '/settings/platform';

const pillClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-11 items-center rounded-full border px-4 ${
    isActive
      ? 'border-accent bg-accent font-medium text-accent-fg'
      : 'border-border hover:bg-surface-muted'
  }`;

/** The pills at the top of every screen under Settings, and the screen below them. */
export function SettingsLayout() {
  const session = useSession();
  const pills = pillsFor(session.status === 'signed-in' ? session.role : undefined);
  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Settings">
        <ul className="flex flex-wrap gap-2">
          {pills.map((pill) => (
            <li key={pill.to}>
              <NavLink to={pill.to} className={pillClass}>
                {pill.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <Outlet />
    </div>
  );
}
