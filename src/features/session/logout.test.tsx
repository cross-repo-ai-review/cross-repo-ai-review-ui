import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { error } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { renderApp } from '../../test/render-app';

const logout = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: 'Ada Admin' }));
  await user.click(screen.getByRole('menuitem', { name: 'Logout' }));
};

describe('logout', () => {
  it('posts with the CSRF token from /me, then shows the login page', async () => {
    const user = userEvent.setup();
    let sentToken: string | null = null;
    server.use(
      http.post('/auth/sign-out', ({ request }) => {
        sentToken = request.headers.get('X-CSRF-Token');
        return new Response(null, { status: 204 });
      }),
    );
    renderApp('/');
    await logout(user);
    expect(await screen.findByRole('heading', { name: 'Login' })).toBeInTheDocument();
    expect(sentToken).toBe('csrf-test-token');
    expect(screen.queryByText(/session ended/)).not.toBeInTheDocument();
  });

  it('stays logged in and shows the hub message when it is refused', async () => {
    const user = userEvent.setup();
    server.use(http.post('/auth/sign-out', () => error('CSRF_REJECTED', 'Wrong CSRF token', 403)));
    renderApp('/');
    await logout(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong CSRF token');
    expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument();
  });

  it('counts a 401 from the hub as already logged out', async () => {
    const user = userEvent.setup();
    server.use(http.post('/auth/sign-out', () => error('UNAUTHENTICATED', 'Not signed in', 401)));
    renderApp('/');
    await logout(user);
    expect(await screen.findByRole('heading', { name: 'Login' })).toBeInTheDocument();
  });
});
