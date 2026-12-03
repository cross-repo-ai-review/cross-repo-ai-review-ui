import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderApp, signedIn } from '../test/render-app';
import { makeRoutes } from './routes';

describe('routes', () => {
  it('shows the not-found page inside the shell for an unknown address', async () => {
    renderApp('/nothing-here');
    await signedIn();
    expect(await screen.findByRole('heading', { name: 'Page Not Found' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to overview' })).toHaveAttribute('href', '/');
  });

  it('shows the error page, with the shell still around it, when a page throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const Broken = () => {
      throw new Error('Render failed');
    };
    renderApp('/', makeRoutes([{ index: true, element: <Broken /> }]));
    expect(await screen.findByRole('alert')).toHaveTextContent('Render failed');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});
