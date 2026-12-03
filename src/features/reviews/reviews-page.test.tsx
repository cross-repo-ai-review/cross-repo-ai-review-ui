import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { error, meAs } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { renderApp } from '../../test/render-app';
import { detail, fakeReviewsHub, review } from '../../test/reviews-hub';

const sha = (n: number) => String(n).repeat(40).slice(0, 40);
const broke = review({ pr: 1, headSha: sha(1), updatedAt: '2026-11-10T12:00:00.000Z' });
const safe = review({
  repo: 'cart',
  pr: 2,
  headSha: sha(2),
  headRef: 'feat/button',
  verdict: 'safe',
  findings: 0,
  updatedAt: '2026-11-10T11:00:00.000Z',
});
const failed = review({
  pr: 3,
  headSha: sha(3),
  headRef: 'feat/three',
  status: 'failed',
  verdict: undefined,
  findings: 0,
  updatedAt: '2026-11-10T10:00:00.000Z',
});

const table = async () => screen.findByRole('table', { name: 'Reviews' });
const prs = async () =>
  within(await table())
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell')[1]?.textContent ?? '');

describe('the Reviews screen', () => {
  it.each(['viewer', 'auditor', 'admin'] as const)(
    'is in the navigation for a %s, and opens',
    async (role) => {
      const user = userEvent.setup();
      server.use(meAs(role));
      fakeReviewsHub([broke]);
      renderApp('/');
      const nav = await screen.findByRole('navigation', { name: 'Main' });
      await user.click(within(nav).getByRole('link', { name: 'Reviews' }));
      expect(await screen.findByRole('heading', { name: 'Reviews' })).toBeInTheDocument();
      expect(await prs()).toEqual(['#1']);
    },
  );

  describe('the table', () => {
    it('shows each review with its PR, branch, commit, state and verdict in words, and findings', async () => {
      fakeReviewsHub([broke, safe, failed]);
      renderApp('/reviews');
      expect(
        within(await table())
          .getAllByRole('columnheader')
          .map((h) => h.textContent),
      ).toEqual([
        'Repo',
        'PR',
        'Branch',
        'Commit',
        'Status',
        'Verdict',
        'Findings',
        'Updated',
        'Actions',
      ]);
      expect(await prs()).toEqual(['#1', '#2', '#3']);
      const rows = within(await table());
      expect(rows.getByText('Breaks now')).toHaveClass('text-danger');
      expect(rows.getByText('Safe')).toHaveClass('text-success');
      expect(rows.getByText('Failed')).toHaveClass('text-danger');
      expect(rows.getByText('None yet')).toBeInTheDocument();
      expect(screen.getByText('Showing 1–3 of 3')).toBeInTheDocument();
    });

    it('links a PR to its review and a repo to its page', async () => {
      fakeReviewsHub([broke]);
      renderApp('/reviews');
      await table();
      expect(screen.getByRole('link', { name: '#1' })).toHaveAttribute(
        'href',
        `/reviews/host/1/${sha(1)}`,
      );
      expect(screen.getByRole('link', { name: 'host' })).toHaveAttribute('href', '/repos/host');
    });

    it('says so when there are no reviews, and when none matches', async () => {
      const user = userEvent.setup();
      fakeReviewsHub([]);
      renderApp('/reviews');
      expect(await screen.findByRole('heading', { name: 'No Reviews Yet' })).toBeInTheDocument();
      await user.type(screen.getByRole('searchbox'), 'zzz');
      expect(await screen.findByRole('heading', { name: 'No Reviews Match' })).toBeInTheDocument();
    });

    it('says so when the hub cannot be read, and tries again', async () => {
      const user = userEvent.setup();
      server.use(http.get('/api/v1/reviews', () => error('INTERNAL', 'Database is down', 500)));
      renderApp('/reviews');
      expect(await screen.findByText('Database is down')).toBeInTheDocument();
      fakeReviewsHub([broke]);
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await prs()).toEqual(['#1']);
    });
  });

  describe('searching, filtering, sorting and paging are done by the hub', () => {
    it('asks for the newest change first, 20 a page', async () => {
      const hub = fakeReviewsHub([broke, safe, failed]);
      renderApp('/reviews');
      await table();
      expect(hub.calls.list[0]).toEqual({ limit: '20', sort: 'updatedAt', order: 'desc' });
      expect(screen.getByRole('columnheader', { name: 'Updated' })).toHaveAttribute(
        'aria-sort',
        'descending',
      );
    });

    it('searches the repo, the branch and the commit', async () => {
      const user = userEvent.setup();
      const hub = fakeReviewsHub([broke, safe, failed]);
      renderApp('/reviews');
      await table();
      await user.type(screen.getByRole('searchbox'), ' button ');
      expect(await screen.findByText('Showing 1–1 of 1')).toBeInTheDocument();
      expect(hub.calls.list.at(-1)).toMatchObject({ q: 'button' });
      expect(await prs()).toEqual(['#2']);
    });

    it('filters by status and by verdict, with the words, and starts again at the first page', async () => {
      const user = userEvent.setup();
      const hub = fakeReviewsHub([broke, safe, failed]);
      renderApp('/reviews');
      await table();
      expect(
        within(screen.getByLabelText('Status'))
          .getAllByRole('option')
          .map((o) => o.textContent),
      ).toEqual([
        'All',
        'Pending',
        'Waiting for the repo to catch up',
        'Running',
        'Succeeded',
        'Failed',
        'Replaced by a newer push',
        'Cancelled, the PR was closed',
        'Skipped',
      ]);
      await user.selectOptions(screen.getByLabelText('Status'), 'failed');
      expect(await screen.findByText('Showing 1–1 of 1')).toBeInTheDocument();
      expect(hub.calls.list.at(-1)).toMatchObject({ status: 'failed' });
      await user.selectOptions(screen.getByLabelText('Status'), '');
      await user.selectOptions(screen.getByLabelText('Verdict'), 'safe');
      await waitFor(() => {
        expect(hub.calls.list.at(-1)).toMatchObject({ verdict: 'safe' });
      });
      expect(await prs()).toEqual(['#2']);
    });

    it('sorts by a column and flips on a second press', async () => {
      const user = userEvent.setup();
      const hub = fakeReviewsHub([broke, safe, failed]);
      renderApp('/reviews');
      await table();
      await user.click(screen.getByRole('button', { name: 'PR' }));
      await waitFor(() => {
        expect(hub.calls.list.at(-1)).toMatchObject({ sort: 'pr', order: 'asc' });
      });
      await user.click(screen.getByRole('button', { name: 'PR' }));
      await waitFor(() => {
        expect(hub.calls.list.at(-1)).toMatchObject({ sort: 'pr', order: 'desc' });
      });
    });

    it('goes to the next page with the cursor the hub gave', async () => {
      const user = userEvent.setup();
      const many = Array.from({ length: 25 }, (_, i) =>
        review({
          pr: i + 1,
          headSha: sha((i % 9) + 1),
          updatedAt: `2026-11-10T10:${String(i).padStart(2, '0')}:00.000Z`,
        }),
      );
      const hub = fakeReviewsHub(many);
      renderApp('/reviews');
      expect(await screen.findByText('Showing 1–20 of 25')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Next' }));
      expect(await screen.findByText('Showing 21–25 of 25')).toBeInTheDocument();
      expect(hub.calls.list.at(-1)).toMatchObject({ cursor: '20' });
    });
  });

  it('opens a review from the row menu', async () => {
    const user = userEvent.setup();
    fakeReviewsHub([broke], [detail({ pr: 1, headSha: sha(1) })]);
    renderApp('/reviews');
    await user.click(await screen.findByRole('button', { name: /Actions for host PR 1/ }));
    await user.click(screen.getByRole('menuitem', { name: 'View Review' }));
    expect(await screen.findByRole('heading', { name: 'Review' })).toBeInTheDocument();
  });
});

describe('the gate on the Reviews screen', () => {
  const overridden = review({
    pr: 5,
    headSha: sha(5),
    blockedBy: ['breaks_now'],
    override: {
      by: 'alice',
      at: '2026-11-10T10:30:00.000Z',
      label: 'allow-break',
      allowed: true,
    },
  });
  const refused = review({
    pr: 6,
    headSha: sha(6),
    override: {
      by: 'bob',
      at: '2026-11-10T10:30:00.000Z',
      label: 'allow-break',
      allowed: false,
      reason: 'Bob has read access only.',
    },
  });
  const timedOut = review({
    pr: 8,
    headSha: sha(8),
    status: 'running',
    verdict: undefined,
    timedOutAt: '2026-11-10T10:20:00.000Z',
  });

  it('says in words, with an icon, that a check was overridden, an override was refused, or the wait ran out', async () => {
    fakeReviewsHub([overridden, refused, timedOut, safe]);
    renderApp('/reviews');
    const rows = within(await table())
      .getAllByRole('row')
      .slice(1);
    const gateOf = (pr: string) =>
      rows
        .find((r) => within(r).getAllByRole('cell')[1]?.textContent?.includes(pr))
        ?.querySelector('[data-gate]');
    expect(gateOf('#5')).toHaveTextContent('Overridden by alice');
    expect(gateOf('#6')).toHaveTextContent('Override refused');
    expect(gateOf('#8')).toHaveTextContent('Not reviewed in time');
    expect(gateOf('#5')?.querySelector('svg')).toBeInTheDocument();
    expect(gateOf('#2') ?? null).toBeNull();
  });
});
