import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { makeRoutes } from '../../app/routes';
import { api } from '../../api/client';
import { error } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { renderApp } from '../../test/render-app';

// No screen calls the hub yet, so a probe page makes the call that the real screens will.
function Probe() {
  return (
    <button type="button" onClick={() => void api.GET('/api/v1/repos')}>
      Load repos
    </button>
  );
}

describe('a session that ends while the page is open', () => {
  it('sends the person to the login page with a message', async () => {
    const user = userEvent.setup();
    server.use(http.get('/api/v1/repos', () => error('UNAUTHENTICATED', 'Session ended', 401)));
    renderApp('/', makeRoutes([{ index: true, element: <Probe /> }]));
    await user.click(await screen.findByRole('button', { name: 'Load repos' }));
    expect(await screen.findByRole('heading', { name: 'Login' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Your session ended');
  });

  it('does not treat a 500 as the end of the session', async () => {
    const user = userEvent.setup();
    server.use(http.get('/api/v1/repos', () => error('INTERNAL', 'Boom', 500)));
    renderApp('/', makeRoutes([{ index: true, element: <Probe /> }]));
    await user.click(await screen.findByRole('button', { name: 'Load repos' }));
    await screen.findByRole('button', { name: 'Ada Admin' });
    expect(screen.queryByText(/session ended/)).not.toBeInTheDocument();
  });
});
