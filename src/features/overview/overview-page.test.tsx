import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { error } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { renderApp, signedIn } from '../../test/render-app';

const page = (items: unknown[], total = items.length) =>
  HttpResponse.json({ items, nextCursor: null, total });
const repo = (repoId: string, enabled: boolean, state: string) => ({
  repoId,
  enabled,
  brain: { state, version: 1, commitSha: null, updatedAt: null },
});

/** The numbers of one card, by label. */
const card = async (name: string) => {
  const heading = await screen.findByRole('heading', { name, level: 2 });
  const section = heading.closest('section');
  if (section === null) throw new Error(`No card for ${name}`);
  return within(section);
};
const figure = (c: ReturnType<typeof within>, label: string) =>
  c.getByText(label, { selector: 'dt' }).nextElementSibling?.textContent;

describe('the Overview screen', () => {
  it('does not say who is signed in, the user menu does', async () => {
    renderApp('/');
    await screen.findByRole('heading', { name: 'Overview', level: 1 });
    expect(screen.queryByText(/Logged in as/)).not.toBeInTheDocument();
  });

  it('has one card for each screen of the menu but Settings and the Audit Log, and a link on each', async () => {
    renderApp('/');
    await signedIn();
    const titles = await screen.findAllByRole('heading', { level: 2 });
    expect(titles.map((h) => h.textContent)).toEqual([
      'Repos',
      'Scans',
      'Reviews',
      'Analytics',
      'Who Uses This',
      'AI Providers',
      'Cost Estimator',
    ]);
    const to: Record<string, string> = {
      Repos: '/repos',
      Scans: '/scans',
      Reviews: '/reviews',
      Analytics: '/analytics',
      'Who Uses This': '/uses',
      'AI Providers': '/providers',
    };
    for (const [name, href] of Object.entries(to)) {
      const link = within(screen.getByRole('main')).getByRole('link', { name });
      expect(link).toHaveAttribute('href', href);
    }
    const main = within(screen.getByRole('main'));
    expect(main.queryByRole('link', { name: /Settings|Audit/ })).not.toBeInTheDocument();
    // The Cost Estimator has no screen yet, so its card is not a link.
    expect(main.queryByRole('link', { name: 'Cost Estimator' })).not.toBeInTheDocument();
    expect(main.getByText('Coming in a later release')).toBeInTheDocument();
  });

  it('lays the cards out in a grid that stacks on a small screen and has three columns on a wide one', async () => {
    renderApp('/');
    const first = await screen.findByRole('heading', { name: 'Repos', level: 2 });
    const grid = first.closest('section')?.parentElement;
    expect(grid?.className).toContain('grid-cols-1');
    expect(grid?.className).toContain('xl:grid-cols-3');
  });

  it('opens a screen when its card is clicked', async () => {
    const user = userEvent.setup();
    renderApp('/');
    const scans = await card('Scans');
    await user.click(scans.getByRole('link', { name: 'Scans' }));
    expect(await screen.findByRole('heading', { name: 'Scans', level: 1 })).toBeInTheDocument();
  });

  it('counts the repos, and the scans, reviews, providers and contracts', async () => {
    server.use(
      http.get('/api/v1/repos', ({ request }) => {
        const url = new URL(request.url);
        if (url.searchParams.get('deleted') === 'true') return page([], 2);
        return page(
          [repo('a', true, 'fresh'), repo('b', true, 'stale'), repo('c', false, 'unscanned')],
          3,
        );
      }),
      http.get('/api/v1/scans', ({ request }) => {
        const status = new URL(request.url).searchParams.get('status');
        return page([], { queued: 1, running: 2, succeeded: 10, dead: 3 }[status ?? ''] ?? 0);
      }),
      http.get('/api/v1/reviews', ({ request }) => {
        const q = new URL(request.url).searchParams;
        if (q.get('verdict') === 'breaks-now') return page([], 4);
        if (q.get('verdict') === 'at-risk') return page([], 5);
        if (q.get('status') === 'failed') return page([], 1);
        return page([], 40);
      }),
      http.get('/api/v1/contracts', () => page([], 120)),
      http.get('/api/v1/providers', () =>
        page([
          { name: 'a', enabled: true, dataLocation: 'local' },
          { name: 'b', enabled: false, dataLocation: 'external' },
        ]),
      ),
      http.get('/api/v1/analytics', () =>
        HttpResponse.json({
          dataAsOf: '2026-11-20T04:00:00.000Z',
          caught: 7,
          byConfidence: {},
          byOutcome: { open: 3, fixed: 2, overridden: 1 },
          byStage: [],
          trend: [],
          byRepo: [],
          agentQuality: { byRepo: [], byCategory: [] },
        }),
      ),
    );
    renderApp('/');
    const repos = await card('Repos');
    await waitFor(() => expect(figure(repos, 'Registered')).toBe('3'));
    expect(figure(repos, 'Enabled')).toBe('2');
    expect(figure(repos, 'Disabled')).toBe('1');
    expect(figure(repos, 'Deleted')).toBe('2');
    expect(repos.getByText(/1 fresh, 1 stale, 0 updating, 1 not scanned yet/)).toBeInTheDocument();

    const scans = await card('Scans');
    await waitFor(() => expect(figure(scans, 'Dead')).toBe('3'));
    expect(figure(scans, 'Queued')).toBe('1');
    expect(figure(scans, 'Succeeded')).toBe('10');
    expect(scans.getByText('16 scans in total.')).toBeInTheDocument();

    const reviews = await card('Reviews');
    await waitFor(() => expect(figure(reviews, 'Reviews')).toBe('40'));
    expect(figure(reviews, 'Breaks now')).toBe('4');
    expect(figure(reviews, 'At risk')).toBe('5');
    expect(figure(reviews, 'Failed')).toBe('1');

    const analytics = await card('Analytics');
    await waitFor(() => expect(figure(analytics, 'Caught')).toBe('7'));
    expect(figure(analytics, 'Overridden')).toBe('1');
    expect(analytics.getByText('Data as of 2026-11-20.')).toBeInTheDocument();

    const uses = await card('Who Uses This');
    await waitFor(() => expect(figure(uses, 'Contracts tracked')).toBe('120'));

    const providers = await card('AI Providers');
    await waitFor(() => expect(figure(providers, 'Providers')).toBe('2'));
    expect(figure(providers, 'Enabled')).toBe('1');
    expect(figure(providers, 'External')).toBe('1');
  });

  it('says when the repos are more than one page, and keeps the other cards when one fails', async () => {
    server.use(
      http.get('/api/v1/scans', () => error('INTERNAL', 'The queue is down', 500)),
      http.get('/api/v1/repos', ({ request }) =>
        new URL(request.url).searchParams.get('deleted') === 'true'
          ? page([], 0)
          : page([repo('a', true, 'fresh')], 250),
      ),
    );
    renderApp('/');
    const scans = await card('Scans');
    expect(await scans.findByRole('alert')).toHaveTextContent('The queue is down');
    expect(scans.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    const repos = await card('Repos');
    await waitFor(() => expect(figure(repos, 'Registered')).toBe('250'));
    expect(repos.getByText(/cover the first 200 repos/)).toBeInTheDocument();
  });

  it('goes back to the Overview from the logo and the name', async () => {
    const user = userEvent.setup();
    renderApp('/repos');
    await signedIn();
    const header = screen.getByRole('banner');
    await user.click(within(header).getByRole('link', { name: 'Cross-Repo AI Review' }));
    expect(await screen.findByRole('heading', { name: 'Overview', level: 1 })).toBeInTheDocument();
  });
});
