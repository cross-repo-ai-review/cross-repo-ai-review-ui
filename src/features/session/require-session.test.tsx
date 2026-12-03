import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { error, meAs, signedInAdmin, unauthenticated } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { renderApp } from '../../test/render-app';

describe('RequireSession', () => {
  it('shows the page to a signed-in person, inside the shell', async () => {
    renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });

  it('shows a status while it checks the session', () => {
    renderApp('/');
    expect(screen.getByRole('status')).toHaveTextContent('Checking your session…');
  });

  it('sends a signed-out visitor to the sign-in form, outside the shell', async () => {
    server.use(unauthenticated);
    renderApp('/anywhere?x=1');
    expect(await screen.findByRole('heading', { name: 'Login' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('sends a person who must choose a password to that page, whatever they asked for', async () => {
    server.use(meAs('admin', { mustChangePassword: true }));
    renderApp('/anywhere');
    expect(
      await screen.findByRole('heading', { name: 'Choose Your Own Password' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('lets a person who chose their password reach the app', async () => {
    renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument();
  });

  it('shows an error with a retry when the hub fails, and recovers on retry', async () => {
    server.use(http.get('/api/v1/me', () => error('INTERNAL', 'Boom', 500), { once: true }));
    const { default: userEvent } = await import('@testing-library/user-event');
    renderApp('/');
    expect(await screen.findByRole('alert')).toHaveTextContent('Boom');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument();
  });

  it('keeps the error with a disabled, spinning Try again until the hub answers', async () => {
    const { default: userEvent } = await import('@testing-library/user-event');
    server.use(http.get('/api/v1/me', () => error('INTERNAL', 'Boom', 500), { once: true }));
    renderApp('/');
    await screen.findByRole('alert');
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get('/api/v1/me', async () => {
        await gate;
        return HttpResponse.json(signedInAdmin);
      }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    const retry = await screen.findByRole('button', { name: 'Try again' });
    await waitFor(() => {
      expect(retry).toBeDisabled();
    });
    expect(retry.querySelector('[data-testid="spinner"]')).not.toBeNull();
    release();
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument();
  });
});
