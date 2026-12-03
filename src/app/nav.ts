import { SETTINGS_AREA, settingsLanding } from '../features/settings/settings-layout';
import type { Role } from '../lib/roles';

export type NavIcon =
  | 'home'
  | 'repos'
  | 'scans'
  | 'providers'
  | 'audit'
  | 'uses'
  | 'reviews'
  | 'analytics'
  | 'settings';

export interface NavItem {
  to: string;
  label: string;
  icon: NavIcon;
  end?: boolean;
  /** Shown only to this role and above; the screen itself checks it too. */
  minRole?: Role;
  /** Where it goes for a role, when that is not always the same screen (Settings opens its first pill). */
  landing?: (role: Role | undefined) => string;
  /** Address prefixes that keep it lit besides its own, for an entry that groups several screens. */
  area?: readonly string[];
}

// One line per screen. A screen is added here in the same PR that adds its route.
export const navItems: readonly NavItem[] = [
  { to: '/', label: 'Overview', icon: 'home', end: true },
  { to: '/repos', label: 'Repos', icon: 'repos' },
  { to: '/scans', label: 'Scans', icon: 'scans' },
  { to: '/reviews', label: 'Reviews', icon: 'reviews' },
  { to: '/analytics', label: 'Analytics', icon: 'analytics' },
  { to: '/uses', label: 'Who Uses This', icon: 'uses' },
  { to: '/providers', label: 'AI Providers', icon: 'providers' },
  { to: '/audit', label: 'Audit Log', icon: 'audit', minRole: 'auditor' },
  // Settings holds GitHub, Email, System, Platform and People as pills, so the menu stays short. A screen of
  // that kind is added to `settingsPills`, not here.
  {
    to: '/settings/github',
    label: 'Settings',
    icon: 'settings',
    landing: settingsLanding,
    area: SETTINGS_AREA,
  },
];
