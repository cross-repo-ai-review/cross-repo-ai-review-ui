import type { ReactNode } from 'react';
import { EmptyState } from '../../components/states';
import { hasRole, type Role } from '../../lib/roles';
import { useSession } from './session';

// For a screen that only some roles may open. The hub enforces the same rule; this only avoids
// showing a screen that would answer 403.
export function RequireRole({ atLeast, children }: { atLeast: Role; children: ReactNode }) {
  const session = useSession();
  if (session.status !== 'signed-in' || !hasRole(session.role, atLeast)) {
    return (
      <EmptyState title="You Do Not Have Access to This Page">
        This page needs the {atLeast} role.
      </EmptyState>
    );
  }
  return children;
}
