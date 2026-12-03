import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { error, meAs, signedInAdmin } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { renderApp } from '../../test/render-app';
import { detail, fakeReviewsHub, finding, SHA } from '../../test/reviews-hub';

const path = `/reviews/host/7/${SHA}`;

describe('the Review screen', () => {
  it('says how the review went: repo, PR, branches, commit, state, verdict and time', async () => {
    fakeReviewsHub([], [detail()]);
    renderApp(path);
    const facts = within(await screen.findByLabelText('The review'));
    expect(facts.getByRole('link', { name: 'host' })).toHaveAttribute('href', '/repos/host');
    expect(facts.getByText(/#7/)).toBeInTheDocument();
    expect(facts.getByText('feat/remove-card')).toBeInTheDocument();
    expect(facts.getByText(SHA)).toBeInTheDocument();
    expect(facts.getByText('Succeeded')).toHaveClass('text-success');
    expect(facts.getByText('Breaks now')).toHaveClass('text-danger');
    expect(facts.getByText('4.0 s')).toBeInTheDocument();
  });

  it('lists the findings worst first, each with the places, who is affected, the checks and the fix', async () => {
    fakeReviewsHub([], [detail()]);
    renderApp(path);
    const findings = within(await screen.findByLabelText('Findings'));
    const items = findings
      .getAllByRole('listitem')
      .filter((li) => li.hasAttribute('data-severity'));
    expect(items.map((li) => li.getAttribute('data-severity'))).toEqual(['high', 'low']);
    const first = within(items[0] as HTMLElement);
    expect(first.getByText('Card was removed')).toBeInTheDocument();
    expect(first.getByText('High')).toHaveClass('text-danger');
    expect(first.getByText('Breaks another repo')).toBeInTheDocument();
    expect(first.getByText('The PR removes Card and cart still uses it.')).toBeInTheDocument();
    expect(first.getByText('host/src/ui.jsx:12')).toBeInTheDocument();
    expect(first.getByText('cart/src/App.jsx:3')).toBeInTheDocument();
    expect(first.getByText(/Card is rendered here/)).toBeInTheDocument();
    expect(first.getByText('export { Card } from "./Card"')).toBeInTheDocument();
    expect(first.getByText(/Checked by a second look/)).toBeInTheDocument();
    expect(first.getByText(/Commented on the PR/)).toBeInTheDocument();
  });

  it('marks a use whose break a compiler confirmed, with its message, and only that one', async () => {
    const verified = finding({
      consumers: [
        {
          repo: 'cart',
          path: 'src/App.tsx',
          line: 9,
          verdict: 'breaks-now',
          verified: {
            by: 'tsc',
            message: "TS2322: Type 'number' is not assignable to type 'string'.",
          },
        },
        {
          repo: 'shop',
          path: 'app/main.py',
          line: 4,
          verdict: 'breaks-now',
          verified: {
            by: 'mypy',
            message: 'mypy [call-arg]: Unexpected keyword argument "strict"',
          },
        },
        { repo: 'blog', path: 'src/Page.tsx', line: 2, verdict: 'at-risk' },
      ],
    });
    fakeReviewsHub([], [detail({ findings: [verified] })]);
    renderApp(path);
    const findings = within(await screen.findByLabelText('Findings'));
    expect(findings.getByText('Verified by the TypeScript compiler')).toHaveClass('text-success');
    expect(
      findings.getByText("TS2322: Type 'number' is not assignable to type 'string'."),
    ).toBeInTheDocument();
    expect(findings.getByText('Verified by mypy')).toBeInTheDocument();
    expect(findings.getAllByText(/^Verified by/)).toHaveLength(2);
  });

  it('says so when a review that succeeded found nothing, and when a failed one kept nothing', async () => {
    fakeReviewsHub([], [detail({ findings: [] })]);
    const first = renderApp(path);
    expect(await screen.findByText('The review found nothing to report.')).toBeInTheDocument();
    first.unmount();
    fakeReviewsHub(
      [],
      [
        detail({
          findings: [],
          status: 'failed',
          reason: { code: 'CLONE_FAILED', message: 'Could not clone' },
        }),
      ],
    );
    renderApp(path);
    expect(await screen.findByText('No findings were kept for this review.')).toBeInTheDocument();
    expect(screen.getByText(/Could not clone/)).toBeInTheDocument();
    expect(screen.getByText('CLONE_FAILED')).toBeInTheDocument();
  });

  it('shows the contracts the PR changes, the brain versions it read, and the model calls with their cost', async () => {
    fakeReviewsHub([], [detail()]);
    renderApp(path);
    const changes = within(await screen.findByRole('table', { name: 'Changed contracts' }));
    expect(changes.getByText('host:component:./ui#Card')).toBeInTheDocument();
    expect(changes.getByText('Removed')).toBeInTheDocument();
    expect(changes.getByText('Breaking')).toBeInTheDocument();
    const evidence = within(screen.getByLabelText('Evidence'));
    expect(evidence.getByText(/version 3/)).toBeInTheDocument();
    expect(evidence.getByText(/version 2/)).toBeInTheDocument();
    const calls = within(screen.getByRole('table', { name: 'Model calls' }));
    expect(calls.getByText('impact-analyser@1')).toBeInTheDocument();
    expect(calls.getByText('local-ollama llama')).toBeInTheDocument();
    expect(screen.getByText('100 tokens in and 20 tokens out, in all.')).toBeInTheDocument();
  });

  it('warns when the brain had not caught up, and links the PRs it conflicts with or depends on', async () => {
    fakeReviewsHub(
      [],
      [
        detail({
          brainBehind: true,
          conflictsWith: [{ repo: 'cart', pr: 9, headSha: 'b'.repeat(40) }],
          dependsOn: [{ repo: 'catalog', pr: 4, headSha: 'c'.repeat(40) }],
        }),
      ],
    );
    renderApp(path);
    expect(await screen.findByText(/had not reached the base commit/)).toBeInTheDocument();
    const related = within(screen.getByLabelText('Related pull requests'));
    expect(related.getByRole('link', { name: 'cart #9' })).toHaveAttribute(
      'href',
      `/reviews/cart/9/${'b'.repeat(40)}`,
    );
    expect(related.getByRole('link', { name: 'catalog #4' })).toBeInTheDocument();
  });

  it('shows a finding the second look could not confirm, and one nobody commented on', async () => {
    fakeReviewsHub(
      [],
      [
        detail({
          findings: [finding({ verified: false, check: 'unconfirmed', commented: false })],
        }),
      ],
    );
    renderApp(path);
    expect(await screen.findByText(/Not checked by a second look/)).toBeInTheDocument();
    expect(screen.getByText(/could not confirm it/)).toBeInTheDocument();
    expect(screen.getByText(/Not commented on the PR/)).toBeInTheDocument();
  });

  it("shows the hub's reason when there is no such review, and links back", async () => {
    fakeReviewsHub([], []);
    renderApp(path);
    expect(await screen.findByText(/No review of host#7/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Reviews' })).toHaveAttribute(
      'href',
      '/reviews',
    );
  });
});

describe('the gate on the Review screen', () => {
  const at = '2026-11-10T10:30:00.000Z';
  const facts = async () => within(await screen.findByLabelText('The review'));

  it('says nothing about the gate for a review the gate did not touch', async () => {
    fakeReviewsHub([], [detail()]);
    renderApp(path);
    expect((await facts()).queryByText('Gate')).not.toBeInTheDocument();
  });

  it('explains an override: who, what would have failed, and that the check was let through', async () => {
    fakeReviewsHub(
      [],
      [
        detail({
          blockedBy: ['breaks_now', 'at_risk'],
          override: { by: 'alice', at, label: 'allow-break', allowed: true },
        }),
      ],
    );
    renderApp(path);
    const f = await facts();
    expect(f.getByText('Gate')).toBeInTheDocument();
    expect(f.getByText('Overridden by alice.')).toBeInTheDocument();
    expect(f.getByText(/would have failed on: breaks now, at risk/)).toBeInTheDocument();
    expect(f.getByText(/let through/)).toBeInTheDocument();
  });

  it('says an override label did nothing when nothing was blocking', async () => {
    fakeReviewsHub(
      [],
      [detail({ override: { by: 'alice', at, label: 'allow-break', allowed: true } })],
    );
    renderApp(path);
    const f = await facts();
    expect(f.getByText('Override label added by alice.')).toBeInTheDocument();
    expect(f.getByText(/nothing was blocking/)).toBeInTheDocument();
  });

  it('gives the reason an override did not count', async () => {
    fakeReviewsHub(
      [],
      [
        detail({
          override: {
            by: 'bob',
            at,
            label: 'allow-break',
            allowed: false,
            reason: 'Bob has read access only.',
          },
        }),
      ],
    );
    renderApp(path);
    const f = await facts();
    expect(f.getByText('Override refused.')).toBeInTheDocument();
    expect(f.getByText(/Bob has read access only\./)).toBeInTheDocument();
  });

  it('says a review was not reviewed in time while it is open, and that the real result replaced it once it finished', async () => {
    fakeReviewsHub([], [detail({ status: 'running', timedOutAt: at })]);
    const first = renderApp(path);
    expect(await screen.findByText('Not reviewed in time.')).toBeInTheDocument();
    expect(screen.getByText(/its own result replaces it/)).toBeInTheDocument();
    first.unmount();
    fakeReviewsHub([], [detail({ status: 'succeeded', timedOutAt: at })]);
    renderApp(path);
    expect(await screen.findByText('Finished after the wait ran out.')).toBeInTheDocument();
  });

  describe('Re-run review', () => {
    const rerunButton = () => screen.findByRole('button', { name: 'Re-run review' });

    it('runs a finished review again, with the CSRF token, says so in a toast and follows the run', async () => {
      const user = userEvent.setup();
      const hub = fakeReviewsHub([], [detail()]);
      renderApp(path);
      await user.click(await rerunButton());
      expect(await screen.findByText('The review of host #7 is queued again.')).toBeInTheDocument();
      expect(hub.calls.rerun).toEqual([`host#7#${SHA}`]);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
      // The review is read again, so its new state shows.
      await waitFor(() => {
        expect(hub.calls.opened.length).toBeGreaterThan(1);
      });
    });

    it.each(['skipped', 'failed'] as const)('is offered for a %s review', async (status) => {
      fakeReviewsHub([], [detail({ status })]);
      renderApp(path);
      expect(await rerunButton()).toBeEnabled();
    });

    it.each(['running', 'pending', 'superseded', 'cancelled'] as const)(
      'is not offered for a %s review',
      async (status) => {
        fakeReviewsHub([], [detail({ status })]);
        renderApp(path);
        await screen.findByLabelText('The review');
        expect(screen.queryByRole('button', { name: 'Re-run review' })).not.toBeInTheDocument();
      },
    );

    it('is not offered once the PR is closed', async () => {
      fakeReviewsHub([], [detail({ prClosedAt: '2026-11-20T10:00:00.000Z' })]);
      renderApp(path);
      await screen.findByLabelText('The review');
      expect(screen.queryByRole('button', { name: 'Re-run review' })).not.toBeInTheDocument();
    });

    it.each(['viewer', 'auditor'] as const)('is not offered to a %s', async (role) => {
      server.use(meAs(role));
      fakeReviewsHub([], [detail()]);
      renderApp(path);
      await screen.findByLabelText('The review');
      expect(screen.queryByRole('button', { name: 'Re-run review' })).not.toBeInTheDocument();
    });

    it("shows the hub's refusal in a toast", async () => {
      const user = userEvent.setup();
      fakeReviewsHub([], [detail()], {
        rerun: () =>
          error('REVIEW_NOT_RERUNNABLE', 'A newer push of this PR has its own review', 409),
      });
      renderApp(path);
      await user.click(await rerunButton());
      expect(
        await screen.findByText('A newer push of this PR has its own review'),
      ).toBeInTheDocument();
    });

    it('is disabled with a loader until the hub answers', async () => {
      const user = userEvent.setup();
      fakeReviewsHub([], [detail()]);
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      server.use(
        http.post('/api/v1/reviews/:repo/:pr/:headSha/rerun', async () => {
          await gate;
          return HttpResponse.json(
            { repo: 'host', pr: 7, headSha: SHA, status: 'pending', reruns: 1 },
            { status: 202 },
          );
        }),
      );
      renderApp(path);
      const button = await rerunButton();
      await user.click(button);
      await waitFor(() => {
        expect(button).toBeDisabled();
      });
      expect(button.querySelector('[data-testid="spinner"]')).not.toBeNull();
      release();
      await waitFor(() => {
        expect(button).toBeEnabled();
      });
    });
  });
});
