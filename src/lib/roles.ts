export type Role = 'viewer' | 'auditor' | 'admin';

// The hub's roles are cumulative: an auditor can do what a viewer can, and an admin what an auditor can.
const rank: Record<Role, number> = { viewer: 0, auditor: 1, admin: 2 };

export function hasRole(role: Role, atLeast: Role): boolean {
  return rank[role] >= rank[atLeast];
}
