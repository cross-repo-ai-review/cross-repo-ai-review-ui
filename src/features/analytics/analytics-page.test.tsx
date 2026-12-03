import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { error } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { analyticsReport, fakeAnalyticsHub } from '../../test/analytics-hub';
import { renderApp } from '../../test/render-app';

describe('the Analytics screen', () => {
  it('is in the main menu for every role, and opens', async () => {
    const user = userEvent.setup();
    fakeAnalyticsHub();
    renderApp('/');
    const nav = within(await screen.findByRole('navigation', { name: 'Main' }));
    await user.click(nav.getByRole('link', { name: 'Analytics' }));
    expect(await screen.findByRole('heading', { name: 'Analytics', level: 1 })).toBeInTheDocument();
  });

  describe('with findings', () => {
    it('says what was caught, what was fixed, overridden and merged unresolved, and when the numbers are from', async () => {
      fakeAnalyticsHub();
      renderApp('/analytics');
      const summary = within(await screen.findByLabelText('Summary'));
      expect(summary.getByText('Caught').nextElementSibling).toHaveTextContent('10');
      expect(summary.getByText('Fixed Before Merge').nextElementSibling).toHaveTextContent('4');
      expect(summary.getByText('40% of what was caught')).toBeInTheDocument();
      expect(summary.getByText('Overridden').nextElementSibling).toHaveTextContent('1');
      expect(summary.getByText('Merged Unresolved').nextElementSibling).toHaveTextContent('2');
      expect(screen.getByText(/The numbers are as of/)).toBeInTheDocument();
    });

    it('shows the confidence, with a legend that has the counts, in words', async () => {
      fakeAnalyticsHub();
      renderApp('/analytics');
      const bar = await screen.findByRole('img', {
        name: /Caught by confidence: High 6, Possible 3, Not Recorded 1/,
      });
      expect(bar).toBeInTheDocument();
      const legend = within(screen.getAllByRole('list', { name: 'Confidence' })[0] as HTMLElement);
      expect(legend.getByText(/High/)).toHaveTextContent('High 6');
      expect(legend.getByText(/Possible/)).toHaveTextContent('Possible 3');
    });

    it('shows one labelled bar per outcome, with its count, its share and what it means', async () => {
      fakeAnalyticsHub();
      renderApp('/analytics');
      await screen.findByLabelText('Summary');
      const fixed = document.querySelector('li[data-outcome="fixed"]') as HTMLElement;
      expect(fixed).toHaveAttribute('data-outcome', 'fixed');
      expect(fixed).toHaveTextContent('4, 40%');
      expect(fixed).toHaveTextContent('A later push no longer had the finding.');
      const outcomes = document.querySelectorAll('li[data-outcome]');
      expect([...outcomes].map((o) => o.getAttribute('data-outcome'))).toEqual([
        'open',
        'fixed',
        'overridden',
        'merged_unresolved',
      ]);
    });

    it('shows each estimated stage with its confidence, and says it is an estimate', async () => {
      fakeAnalyticsHub();
      renderApp('/analytics');
      expect(await screen.findByText(/An estimate from the kind of contract/)).toBeInTheDocument();
      const stages = [...document.querySelectorAll('li[data-stage]')];
      expect(stages.map((s) => s.getAttribute('data-stage'))).toEqual([
        'consumer-build',
        'deploy',
        'none',
      ]);
      expect(stages[0]).toHaveTextContent('Consumer build');
      expect(stages[0]).toHaveTextContent('6');
      expect(stages[1]).toHaveTextContent('Deploy or migration');
    });

    it('draws the weeks, and says them in words for a screen reader', async () => {
      fakeAnalyticsHub();
      renderApp('/analytics');
      const chart = await screen.findByRole('img', { name: /Caught per week/ });
      expect(chart.getAttribute('aria-label')).toMatch(/week of Nov 2: 4, week of Nov 9: 6/);
      expect(chart.children).toHaveLength(2);
    });

    it('gives the numbers behind every chart as a table', async () => {
      const user = userEvent.setup();
      fakeAnalyticsHub();
      renderApp('/analytics');
      await screen.findByLabelText('Summary');
      const summaries = await screen.findAllByText('Show the numbers');
      expect(summaries).toHaveLength(4);
      await user.click(summaries[1] as HTMLElement);
      const table = screen.getByRole('table', { name: 'Caught by outcome' });
      expect(within(table).getByText('Fixed before merge')).toBeInTheDocument();
      expect(within(table).getAllByText('40%')).not.toHaveLength(0);
    });

    it('lists the repos, linked, with where findings were caught and which repo they were about', async () => {
      fakeAnalyticsHub();
      renderApp('/analytics');
      const table = await screen.findByRole('table', { name: 'Caught by repo' });
      const rows = within(table).getAllByRole('row').slice(1);
      expect(rows.map((r) => r.textContent)).toEqual(['cart70', 'host310']);
      expect(within(table).getByRole('link', { name: 'cart' })).toHaveAttribute(
        'href',
        '/repos/cart',
      );
    });

    it('gives the agent quality per repo and per category, as a rate', async () => {
      fakeAnalyticsHub();
      renderApp('/analytics');
      const byRepo = await screen.findByRole('table', { name: 'Agent quality by repo' });
      expect(within(byRepo).getAllByRole('row')[1]).toHaveTextContent('cart7114%');
      const byCategory = screen.getByRole('table', { name: 'Agent quality by category' });
      expect(within(byCategory).getAllByRole('row')[1]).toHaveTextContent(
        'cross_repo_breaking10110%',
      );
    });

    it('cuts a long history to the latest weeks in the chart, and keeps all of them in the table', async () => {
      const trend = Array.from({ length: 30 }, (_, i) => ({
        weekStart: new Date(Date.UTC(2026, 0, 5 + i * 7)).toISOString(),
        total: 1,
        byConfidence: { high: 1 },
      }));
      fakeAnalyticsHub(analyticsReport({ trend }));
      renderApp('/analytics');
      const chart = await screen.findByRole('img', { name: /Caught per week/ });
      expect(chart.children).toHaveLength(26);
      expect(screen.getByText(/the latest 26 weeks/)).toBeInTheDocument();
    });
  });

  describe('the filters', () => {
    it('asks the hub with them, keeps them in the address, and clears them', async () => {
      const user = userEvent.setup();
      const hub = fakeAnalyticsHub();
      renderApp('/analytics');
      await screen.findByLabelText('Summary');
      await user.selectOptions(screen.getByRole('combobox', { name: 'Confidence' }), 'high');
      await user.selectOptions(screen.getByLabelText('Estimated Stage'), 'deploy');
      await user.selectOptions(screen.getByLabelText('Outcome'), 'fixed');
      await user.selectOptions(await screen.findByLabelText('Repo'), 'cart');
      await waitFor(() =>
        expect(hub.calls.at(-1)).toEqual({
          confidence: 'high',
          stage: 'deploy',
          outcome: 'fixed',
          repo: 'cart',
        }),
      );
      expect(screen.getByRole('combobox', { name: 'Confidence' })).toHaveValue('high');
      await user.click(screen.getByRole('button', { name: 'Clear filters' }));
      await waitFor(() =>
        expect(screen.getByRole('combobox', { name: 'Confidence' })).toHaveValue(''),
      );
      expect(screen.getByRole('combobox', { name: 'Outcome' })).toHaveValue('');
      expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
    });

    it('takes a day range and a contract kind', async () => {
      const user = userEvent.setup();
      const hub = fakeAnalyticsHub();
      renderApp('/analytics?from=2026-11-01&to=2026-11-30&kind=env-var');
      await waitFor(() =>
        expect(hub.calls[0]).toEqual({ from: '2026-11-01', to: '2026-11-30', kind: 'env-var' }),
      );
      expect(screen.getByLabelText('From')).toHaveValue('2026-11-01');
      expect(screen.getByLabelText('Contract Kind')).toHaveValue('env-var');
      await user.selectOptions(screen.getByLabelText('Contract Kind'), 'component');
      await waitFor(() => expect(hub.calls.at(-1)).toMatchObject({ kind: 'component' }));
    });

    it('does not ask when the range runs backwards, and says so at the field', async () => {
      const hub = fakeAnalyticsHub();
      renderApp('/analytics?from=2026-11-30&to=2026-11-01');
      expect(
        await screen.findByText('The first day must not be after the last day.'),
      ).toBeInTheDocument();
      expect(hub.calls).toEqual([]);
    });

    it('ignores a value in the address the hub would refuse', async () => {
      const hub = fakeAnalyticsHub();
      renderApp('/analytics?outcome=lost&from=yesterday&kind=widget&team=a');
      await waitFor(() => expect(hub.calls[0]).toEqual({}));
    });
  });

  describe('when there is nothing to show', () => {
    it('says the rollup has not run yet when it has not', async () => {
      fakeAnalyticsHub(
        analyticsReport({
          dataAsOf: null,
          caught: 0,
          byConfidence: {},
          byOutcome: {},
          byStage: [],
          trend: [],
          byRepo: [],
        }),
      );
      renderApp('/analytics');
      expect(
        await screen.findByRole('heading', { name: 'Nothing Caught Yet' }),
      ).toBeInTheDocument();
      expect(screen.getAllByText(/nightly rollup has not run yet/).length).toBeGreaterThan(0);
    });

    it('says nothing has been caught when the rollup has run', async () => {
      fakeAnalyticsHub(
        analyticsReport({
          caught: 0,
          byConfidence: {},
          byOutcome: {},
          byStage: [],
          trend: [],
          byRepo: [],
        }),
      );
      renderApp('/analytics');
      expect(await screen.findByText(/No finding has been caught yet/)).toBeInTheDocument();
    });

    it('says no findings match when filters are set', async () => {
      fakeAnalyticsHub(
        analyticsReport({
          caught: 0,
          byConfidence: {},
          byOutcome: {},
          byStage: [],
          trend: [],
          byRepo: [],
        }),
      );
      renderApp('/analytics?outcome=fixed');
      expect(
        await screen.findByRole('heading', { name: 'No Findings Match These Filters' }),
      ).toBeInTheDocument();
    });
  });

  describe('when it cannot be loaded', () => {
    it('shows the error with a retry, and recovers', async () => {
      const user = userEvent.setup();
      fakeAnalyticsHub();
      server.use(
        http.get('/api/v1/analytics', () => error('INTERNAL', 'Boom', 500), { once: true }),
      );
      renderApp('/analytics');
      expect(await screen.findByRole('alert')).toHaveTextContent('Boom');
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await screen.findByLabelText('Summary')).toBeInTheDocument();
    });
  });

  it('does not show a would-have-blocked panel, which has no data yet', async () => {
    fakeAnalyticsHub();
    renderApp('/analytics');
    await screen.findByLabelText('Summary');
    expect(screen.queryByText(/would have blocked/i)).not.toBeInTheDocument();
  });
});
