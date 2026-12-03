import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { meAs } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { renderApp } from '../../test/render-app';
import { fakeSystemHub, healthy, noWorker, part, restartNeeded } from '../../test/system-hub';

describe('the system banner', () => {
  it('tells an admin, on any page, that no worker is running, and links to the screen', async () => {
    const hub = fakeSystemHub(noWorker);
    renderApp('/repos');
    const banner = await screen.findByText(/Something is down/);
    const bar = banner.closest('[data-overall]') as HTMLElement;
    expect(bar).toHaveAttribute('data-overall', 'down');
    expect(bar).toHaveTextContent('Something is down: Worker, no worker is running (and 2 more).');
    expect(bar).toHaveClass('bg-gradient-to-r', 'from-red-800', 'text-white');
    expect(within(bar).getByRole('link', { name: 'Open System Status' })).toHaveAttribute(
      'href',
      '/system',
    );
    expect(hub.calls.status).toBeGreaterThan(0);
  });

  it('is amber for something late, and names it', async () => {
    fakeSystemHub({
      ...healthy,
      overall: 'degraded',
      components: healthy.components.map((c) =>
        c.id === 'queue'
          ? part({
              id: 'queue',
              name: 'Queue',
              status: 'degraded',
              summary: '3 jobs are waiting, the oldest for 11 minutes',
            })
          : c,
      ),
    });
    renderApp('/');
    const bar = (await screen.findByText(/Something is late/)).closest(
      '[data-overall]',
    ) as HTMLElement;
    expect(bar).toHaveClass('from-amber-800');
    expect(bar).toHaveTextContent('Queue, 3 jobs are waiting, the oldest for 11 minutes.');
  });

  it('says a restart is needed in its own words, not that something is late, and is amber', async () => {
    fakeSystemHub(restartNeeded);
    renderApp('/');
    const bar = (await screen.findByText(/A restart is needed to apply 2 settings/)).closest(
      '[data-overall]',
    ) as HTMLElement;
    expect(bar).toHaveClass('from-amber-800');
    expect(bar).toHaveTextContent('A restart is needed to apply 2 settings.');
    expect(bar).not.toHaveTextContent('Something is late');
  });

  it('keeps the usual words, and counts the others, when something else is wrong as well', async () => {
    fakeSystemHub({
      ...restartNeeded,
      components: restartNeeded.components.map((c) =>
        c.id === 'queue'
          ? part({
              id: 'queue',
              name: 'Queue',
              status: 'degraded',
              summary: '3 jobs are waiting, the oldest for 11 minutes',
            })
          : c,
      ),
    });
    renderApp('/');
    const bar = (await screen.findByText(/Something is late/)).closest(
      '[data-overall]',
    ) as HTMLElement;
    expect(bar).toHaveTextContent('Something is late: Queue, 3 jobs are waiting');
    expect(bar).toHaveTextContent('(and 1 more)');
  });

  it('is not there when everything works', async () => {
    const hub = fakeSystemHub(healthy);
    renderApp('/');
    await screen.findByRole('heading', { name: 'Overview' });
    await waitFor(() => {
      expect(hub.calls.status).toBeGreaterThan(0);
    });
    expect(screen.queryByRole('link', { name: 'Open System Status' })).not.toBeInTheDocument();
  });

  it('is not repeated on the System screen itself', async () => {
    fakeSystemHub(noWorker);
    renderApp('/system');
    await screen.findByRole('table', { name: 'System parts' });
    expect(screen.queryByRole('link', { name: 'Open System Status' })).not.toBeInTheDocument();
  });

  it('opens the System screen from its link', async () => {
    const user = userEvent.setup();
    fakeSystemHub(noWorker);
    renderApp('/');
    await user.click(await screen.findByRole('link', { name: 'Open System Status' }));
    expect(await screen.findByRole('heading', { name: 'System Status' })).toBeInTheDocument();
  });

  it.each(['viewer', 'auditor'] as const)(
    'is never shown to a %s, and the status is never asked for',
    async (role) => {
      server.use(meAs(role));
      const hub = fakeSystemHub(noWorker);
      renderApp('/');
      await screen.findByRole('heading', { name: 'Overview' });
      await new Promise((r) => setTimeout(r, 100));
      expect(screen.queryByRole('link', { name: 'Open System Status' })).not.toBeInTheDocument();
      expect(hub.calls.status).toBe(0);
    },
  );
});
