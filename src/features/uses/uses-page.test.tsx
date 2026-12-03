import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { error, meAs } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { renderApp } from '../../test/render-app';
import { consumers, contract, fakeUsesHub } from '../../test/uses-hub';

const BUTTON = 'host:component:./ui#Button';
const CARD = 'host:component:./ui#Card';
const MODULE = 'host:federation-module:./ui';
const button = contract({ contractId: BUTTON, consumerRepos: 2, uses: 5 });
const card = contract({ contractId: CARD, consumerRepos: 1, uses: 1 });
const mod = contract({
  contractId: MODULE,
  kind: 'federation-module',
  consumerRepos: 3,
  uses: 9,
});

const table = async () => screen.findByRole('table', { name: 'Contracts' });
const ids = async () =>
  within(await table())
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell')[0]?.textContent ?? '');

describe('the Who Uses This screen', () => {
  it.each(['viewer', 'auditor', 'admin'] as const)(
    'is in the navigation for a %s, and opens',
    async (role) => {
      const user = userEvent.setup();
      server.use(meAs(role));
      fakeUsesHub([button]);
      renderApp('/');
      const nav = await screen.findByRole('navigation', { name: 'Main' });
      await user.click(within(nav).getByRole('link', { name: 'Who Uses This' }));
      expect(await screen.findByRole('heading', { name: 'Who Uses This' })).toBeInTheDocument();
      expect(await ids()).toEqual([BUTTON]);
    },
  );

  describe('the table', () => {
    it('shows each contract with its provider, kind in words, repos and places, the most used first', async () => {
      const hub = fakeUsesHub([button, card, mod]);
      renderApp('/uses');
      expect(
        within(await table())
          .getAllByRole('columnheader')
          .map((h) => h.textContent),
      ).toEqual(['Contract', 'Provided By', 'Kind', 'Repos Using It', 'Places', 'Actions']);
      expect(hub.calls.list[0]).toEqual({ limit: '20', sort: 'consumerRepos', order: 'desc' });
      expect(await ids()).toEqual([MODULE, BUTTON, CARD]);
      expect(screen.getByText('Federation module')).toBeInTheDocument();
      expect(screen.getByText('Showing 1–3 of 3')).toBeInTheDocument();
    });

    it('links a contract to who uses it, and its provider to the repo', async () => {
      fakeUsesHub([button]);
      renderApp('/uses');
      await table();
      expect(screen.getByRole('link', { name: BUTTON })).toHaveAttribute(
        'href',
        `/uses/contract?id=${encodeURIComponent(BUTTON)}`,
      );
      expect(screen.getByRole('link', { name: 'host' })).toHaveAttribute('href', '/repos/host');
    });

    it('says so when nothing is used yet, and when nothing matches', async () => {
      const user = userEvent.setup();
      fakeUsesHub([]);
      renderApp('/uses');
      expect(
        await screen.findByRole('heading', { name: 'No Contracts Used Yet' }),
      ).toBeInTheDocument();
      await user.type(screen.getByRole('searchbox'), 'zzz');
      expect(
        await screen.findByRole('heading', { name: 'No Contracts Match' }),
      ).toBeInTheDocument();
    });

    it('says so when the hub cannot be read, and tries again', async () => {
      const user = userEvent.setup();
      server.use(http.get('/api/v1/contracts', () => error('INTERNAL', 'Database is down', 500)));
      renderApp('/uses');
      expect(await screen.findByText('Database is down')).toBeInTheDocument();
      fakeUsesHub([button]);
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await ids()).toEqual([BUTTON]);
    });
  });

  describe('searching, sorting and paging are done by the hub', () => {
    it('searches the contract id', async () => {
      const user = userEvent.setup();
      const hub = fakeUsesHub([button, card, mod]);
      renderApp('/uses');
      await table();
      await user.type(screen.getByRole('searchbox'), ' card ');
      expect(await screen.findByText('Showing 1–1 of 1')).toBeInTheDocument();
      expect(hub.calls.list.at(-1)).toMatchObject({ q: 'card' });
      expect(await ids()).toEqual([CARD]);
    });

    it('starts with the search from the address', async () => {
      const hub = fakeUsesHub([button, card, mod]);
      renderApp('/uses?q=card');
      await screen.findByText('Showing 1–1 of 1');
      expect(hub.calls.list[0]).toMatchObject({ q: 'card' });
    });

    it('sorts by a column and flips on a second press', async () => {
      const user = userEvent.setup();
      const hub = fakeUsesHub([button, card, mod]);
      renderApp('/uses');
      await table();
      await user.click(screen.getByRole('button', { name: 'Contract' }));
      await waitFor(() => {
        expect(hub.calls.list.at(-1)).toMatchObject({ sort: 'contractId', order: 'asc' });
      });
      await waitFor(async () => {
        expect(await ids()).toEqual([BUTTON, CARD, MODULE]);
      });
      await user.click(screen.getByRole('button', { name: 'Contract' }));
      await waitFor(() => {
        expect(hub.calls.list.at(-1)).toMatchObject({ sort: 'contractId', order: 'desc' });
      });
    });

    it('goes to the next page with the cursor the hub gave', async () => {
      const user = userEvent.setup();
      const many = Array.from({ length: 25 }, (_, i) =>
        contract({ contractId: `host:component:./ui#C${String(i).padStart(2, '0')}`, uses: i + 1 }),
      );
      const hub = fakeUsesHub(many);
      renderApp('/uses');
      expect(await screen.findByText('Showing 1–20 of 25')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Next' }));
      expect(await screen.findByText('Showing 21–25 of 25')).toBeInTheDocument();
      expect(hub.calls.list.at(-1)).toMatchObject({ cursor: '20' });
    });
  });

  it('opens who uses a contract from the View Users button of the row', async () => {
    const user = userEvent.setup();
    fakeUsesHub([button], { [BUTTON]: consumers() });
    renderApp('/uses');
    // One action: a button in the row, not a menu.
    expect(screen.queryByRole('button', { name: /Actions for/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: `View Users, ${BUTTON}` }));
    expect(
      await screen.findByRole('heading', { name: 'Who Uses This Contract' }),
    ).toBeInTheDocument();
  });
});
