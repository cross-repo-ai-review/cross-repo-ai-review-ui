import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Providers, makeQueryClient } from '../../app/providers';
import { meAs } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import type { Role } from '../../lib/roles';
import { RequireRole } from './require-role';
import { useSession } from './session';

// Waits for the session before RequireRole is shown, as the real routes do.
function Gate({ atLeast }: { atLeast: Role }) {
  const session = useSession();
  if (session.status !== 'signed-in') return <p>waiting</p>;
  return (
    <RequireRole atLeast={atLeast}>
      <p>secret page</p>
    </RequireRole>
  );
}

function renderGate(role: Role, atLeast: Role) {
  server.use(meAs(role));
  return render(
    <Providers client={makeQueryClient()}>
      <Gate atLeast={atLeast} />
    </Providers>,
  );
}

describe('RequireRole', () => {
  it('shows the page to a role that is high enough', async () => {
    renderGate('auditor', 'viewer');
    expect(await screen.findByText('secret page')).toBeInTheDocument();
  });

  it('shows an explanation, not the page, to a role that is too low', async () => {
    renderGate('viewer', 'admin');
    expect(await screen.findByRole('heading', { name: /do not have access/i })).toBeInTheDocument();
    expect(screen.getByText('This page needs the admin role.')).toBeInTheDocument();
    expect(screen.queryByText('secret page')).not.toBeInTheDocument();
  });
});
