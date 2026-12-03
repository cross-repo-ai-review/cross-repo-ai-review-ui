import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { error, meAs } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { entry, fakeAuditHub } from '../../test/audit-hub';
import { renderApp } from '../../test/render-app';

const table = async () => screen.findByRole('table', { name: 'Audit log' });
const actions = async () =>
  within(await table())
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell')[2]?.textContent ?? '');

const register = entry({
  id: 'a',
  action: 'repo.register',
  at: '2026-11-10T10:00:00.000Z',
  details: { after: { trackedBranch: 'main' } },
  ip: '10.0.0.1',
});
const failed = entry({
  id: 'b',
  actor: 'grace@example.com',
  action: 'user.add',
  target: { type: 'user', id: 'new@example.com' },
  outcome: 'failed',
  error: { code: 'MAIL_NOT_SET_UP' },
  reason: 'Onboarding the checkout team',
  at: '2026-11-10T11:00:00.000Z',
});
const unfinished = entry({
  id: 'c',
  action: 'system.poll',
  target: { type: 'system', id: 'poll' },
  outcome: 'started',
  at: '2026-11-10T12:00:00.000Z',
});

describe('the Audit Log screen', () => {
  describe('who sees it', () => {
    it.each(['auditor', 'admin'] as const)(
      'is in the navigation for an %s, and opens',
      async (role) => {
        const user = userEvent.setup();
        server.use(meAs(role));
        fakeAuditHub([register]);
        renderApp('/');
        const nav = await screen.findByRole('navigation', { name: 'Main' });
        await user.click(within(nav).getByRole('link', { name: 'Audit Log' }));
        expect(await screen.findByRole('heading', { name: 'Audit Log' })).toBeInTheDocument();
        expect(await table()).toBeInTheDocument();
      },
    );

    it('is not offered to a viewer, not opened by address, and never asked for', async () => {
      server.use(meAs('viewer'));
      const hub = fakeAuditHub([register]);
      renderApp('/audit');
      expect(await screen.findByText(/not allowed|permission|access/i)).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Audit Log' })).not.toBeInTheDocument();
      expect(hub.calls.list).toEqual([]);
    });
  });

  describe('the table', () => {
    it('shows when, who, what, on what and how it went, with the outcome in words', async () => {
      fakeAuditHub([register, failed, unfinished]);
      renderApp('/audit');
      expect(
        within(await table())
          .getAllByRole('columnheader')
          .map((h) => h.textContent),
      ).toEqual(['When', 'Person', 'Action', 'Target', 'Outcome', 'Actions']);
      expect(screen.getByText('Succeeded')).toBeInTheDocument();
      expect(screen.getByText('Failed')).toBeInTheDocument();
      expect(screen.getByText('Started, not finished')).toBeInTheDocument();
      expect(screen.getByText('Failed').closest('[data-outcome]')).toHaveClass('text-danger');
      expect(screen.getByText('Succeeded').closest('[data-outcome]')).toHaveClass('text-success');
      expect(screen.getByText('Started, not finished').closest('[data-outcome]')).toHaveClass(
        'text-warning',
      );
      expect(screen.getByText('new@example.com')).toBeInTheDocument();
    });

    it('says so when there are no entries, and when none matches', async () => {
      const user = userEvent.setup();
      fakeAuditHub([]);
      renderApp('/audit');
      expect(await screen.findByRole('heading', { name: 'No Entries Yet' })).toBeInTheDocument();
      await user.type(screen.getByRole('searchbox'), 'zzz');
      expect(await screen.findByRole('heading', { name: 'No Entries Match' })).toBeInTheDocument();
    });

    it('says so when the hub cannot be read, and tries again', async () => {
      const user = userEvent.setup();
      server.use(http.get('/api/v1/audit', () => error('INTERNAL', 'Database is down', 500)));
      renderApp('/audit');
      expect(await screen.findByText('Database is down')).toBeInTheDocument();
      fakeAuditHub([register]);
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await table()).toBeInTheDocument();
    });
  });

  describe('searching, sorting and paging are done by the hub', () => {
    it('asks for the newest first, 20 a page, and says where it is', async () => {
      const hub = fakeAuditHub([register, failed, unfinished]);
      renderApp('/audit');
      await table();
      expect(hub.calls.list[0]).toEqual({ limit: '20', sort: 'at', order: 'desc' });
      expect(screen.getByRole('columnheader', { name: 'When' })).toHaveAttribute(
        'aria-sort',
        'descending',
      );
      expect(screen.getByText('Showing 1–3 of 3')).toBeInTheDocument();
      expect(await actions()).toEqual(['system.poll', 'user.add', 'repo.register']);
    });

    it('searches the person, the action and the target', async () => {
      const user = userEvent.setup();
      const hub = fakeAuditHub([register, failed, unfinished]);
      renderApp('/audit');
      await table();
      await user.type(screen.getByRole('searchbox'), ' grace ');
      expect(await screen.findByText('Showing 1–1 of 1')).toBeInTheDocument();
      expect(hub.calls.list.at(-1)).toMatchObject({ q: 'grace' });
      expect(await actions()).toEqual(['user.add']);
    });

    it('starts with the search from the address', async () => {
      const hub = fakeAuditHub([register, failed, unfinished]);
      renderApp('/audit?q=host');
      await screen.findByText('Showing 1–1 of 1');
      expect(hub.calls.list[0]).toMatchObject({ q: 'host' });
      expect(screen.getByRole('searchbox')).toHaveValue('host');
    });

    it('sorts by a column and flips on a second press', async () => {
      const user = userEvent.setup();
      const hub = fakeAuditHub([register, failed, unfinished]);
      renderApp('/audit');
      await table();
      await user.click(screen.getByRole('button', { name: 'Action' }));
      await waitFor(() => {
        expect(hub.calls.list.at(-1)).toMatchObject({ sort: 'action', order: 'asc' });
      });
      await waitFor(async () => {
        expect(await actions()).toEqual(['repo.register', 'system.poll', 'user.add']);
      });
      await user.click(screen.getByRole('button', { name: 'Action' }));
      await waitFor(() => {
        expect(hub.calls.list.at(-1)).toMatchObject({ sort: 'action', order: 'desc' });
      });
    });

    it('goes to the next page with the cursor the hub gave, and back', async () => {
      const user = userEvent.setup();
      const many = Array.from({ length: 25 }, (_, i) =>
        entry({
          id: `e${String(i)}`,
          action: 'repo.update',
          at: `2026-11-10T10:${String(i).padStart(2, '0')}:00.000Z`,
        }),
      );
      const hub = fakeAuditHub(many);
      renderApp('/audit');
      expect(await screen.findByText('Showing 1–20 of 25')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Next' }));
      expect(await screen.findByText('Showing 21–25 of 25')).toBeInTheDocument();
      expect(hub.calls.list.at(-1)).toMatchObject({ cursor: '20' });
      await user.click(screen.getByRole('button', { name: 'Previous' }));
      expect(await screen.findByText('Showing 1–20 of 25')).toBeInTheDocument();
    });
  });

  describe('the details', () => {
    const open = async (user: ReturnType<typeof userEvent.setup>, label: RegExp) => {
      // One action: a button in the row, not a menu.
      await user.click(await screen.findByRole('button', { name: label }));
      return within(await screen.findByRole('dialog'));
    };

    it('shows everything about one entry, with the changes, and a Close button at the bottom right', async () => {
      const user = userEvent.setup();
      fakeAuditHub([register, failed]);
      renderApp('/audit');
      const dialog = await open(user, /View Details, repo\.register/);
      expect(dialog.getByRole('heading', { name: 'Audit Entry' })).toBeInTheDocument();
      expect(dialog.getByText('10.0.0.1')).toBeInTheDocument();
      expect(dialog.getByText('req-1')).toBeInTheDocument();
      expect(dialog.getByTestId('audit-details')).toHaveTextContent('"trackedBranch": "main"');
      await user.click(dialog.getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('shows the error code and the reason of a failed entry, and no changes when there are none', async () => {
      const user = userEvent.setup();
      fakeAuditHub([register, failed]);
      renderApp('/audit');
      const dialog = await open(user, /View Details, user\.add/);
      expect(dialog.getByText('MAIL_NOT_SET_UP')).toBeInTheDocument();
      expect(dialog.getByText('Onboarding the checkout team')).toBeInTheDocument();
      expect(dialog.queryByTestId('audit-details')).not.toBeInTheDocument();
    });
  });
});
