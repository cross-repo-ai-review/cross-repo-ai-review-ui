import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../../test/render-app';
import { consumers, fakeUsesHub } from '../../test/uses-hub';

const BUTTON = 'host:component:./ui#Button';
const path = `/uses/contract?id=${encodeURIComponent(BUTTON)}`;
const users = async () => screen.findByRole('table', { name: 'Users' });
const rowOf = async (repo: string) => {
  const rows = within(await users())
    .getAllByRole('row')
    .slice(1);
  const found = rows.find((r) => within(r).getAllByRole('cell')[0]?.textContent === repo);
  if (found === undefined) throw new Error(`No row for ${repo}`);
  return within(found);
};

describe('the Who Uses This Contract screen', () => {
  it('says what the contract is and where it is defined', async () => {
    fakeUsesHub([], { [BUTTON]: consumers() });
    renderApp(path);
    const facts = within(await screen.findByLabelText('The contract'));
    expect(facts.getByText(BUTTON)).toBeInTheDocument();
    expect(facts.getByText('Component')).toBeInTheDocument();
    expect(facts.getByRole('link', { name: 'host' })).toHaveAttribute('href', '/repos/host');
    expect(facts.getByText(/brain version 3/)).toBeInTheDocument();
    expect(facts.getByText('src/ui/index.js:12')).toBeInTheDocument();
    expect(facts.getByText('High')).toBeInTheDocument();
  });

  it('lists each repo that uses it, with its package, version, range and places', async () => {
    const hub = fakeUsesHub([], { [BUTTON]: consumers() });
    renderApp(path);
    expect(
      within(await users())
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Repo', 'Package Path', 'Brain Version', 'In Range', 'Places', 'Actions']);
    expect(hub.calls.consumers[0]).toEqual({ contractId: BUTTON, limit: '20' });
    const cart = await rowOf('cart');
    expect(cart.getByText('Not applicable')).toBeInTheDocument();
    expect(cart.getAllByRole('cell').map((c) => c.textContent)).toEqual([
      'cart',
      '.',
      '2',
      'Not applicable',
      '2',
      'View Places',
    ]);
    const catalog = await rowOf('catalog');
    expect(catalog.getByText('packages/ui')).toBeInTheDocument();
    expect(catalog.getByText('No, pinned below')).toBeInTheDocument();
    expect(screen.getByText('Showing 1–2 of 2')).toBeInTheDocument();
  });

  it('shows the places of one repo, with the line, the code and who found it, and closes at the bottom right', async () => {
    const user = userEvent.setup();
    fakeUsesHub([], { [BUTTON]: consumers() });
    renderApp(path);
    await user.click((await rowOf('cart')).getByRole('button', { name: /View Places, cart/ }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('heading', { name: 'Places That Use It' })).toBeInTheDocument();
    // The header is the file path alone, with who found it on the right. Open, the line and its code.
    expect(dialog.getByRole('button', { name: /src\/Page\.jsx/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(dialog.getByText('src/Page.jsx')).toBeInTheDocument();
    expect(dialog.getByText('101')).toBeInTheDocument();
    expect(dialog.getByText('<Button onClick={buy} />')).toBeInTheDocument();
    expect(dialog.getByText('src/Other.jsx')).toBeInTheDocument();
    expect(dialog.getByText('7')).toBeInTheDocument();
    expect(dialog.getAllByText('Found by react@1.0.0')).toHaveLength(2);
    await user.click(dialog.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows what the hub warns about, so a quiet answer is not mistaken for a clean one', async () => {
    fakeUsesHub([], {
      [BUTTON]: consumers({
        warnings: [{ code: 'PARTIAL_SCAN', message: 'cart was only partly read' }],
      }),
    });
    renderApp(path);
    expect(
      within(await screen.findByLabelText('Warnings')).getByText('cart was only partly read'),
    ).toBeInTheDocument();
  });

  it('says so when nobody uses it', async () => {
    fakeUsesHub([], { [BUTTON]: consumers({ consumers: [], totalConsumers: 0 }) });
    renderApp(path);
    expect(await screen.findByRole('heading', { name: 'Nobody Uses It' })).toBeInTheDocument();
  });

  it('asks the hub for indirect users only when asked, and lists them with the way they are reached', async () => {
    const user = userEvent.setup();
    const hub = fakeUsesHub([], {
      [BUTTON]: consumers({
        transitive: {
          maxDepth: 3,
          truncated: true,
          consumers: [
            {
              repo: 'account',
              packagePath: '.',
              version: 1,
              usages: [{ path: 'src/A.jsx', line: 1, foundBy: ['react@1.0.0'] }],
              depth: 2,
              via: [BUTTON, 'cart:component:./App#App'],
            },
          ],
        },
      }),
    });
    renderApp(path);
    await users();
    expect(screen.queryByRole('heading', { name: 'Indirect Users' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Also Show Indirect Users' }));
    expect(await screen.findByRole('heading', { name: 'Indirect Users' })).toBeInTheDocument();
    await waitFor(() => {
      expect(hub.calls.consumers.at(-1)).toMatchObject({ transitive: 'true' });
    });
    const indirect = within(await screen.findByRole('table', { name: 'Indirect users' }));
    expect(indirect.getByText('account')).toBeInTheDocument();
    expect(indirect.getByText('cart:component:./App#App')).toBeInTheDocument();
    expect(
      screen.getByText('The search stopped at a limit, so there may be more.'),
    ).toBeInTheDocument();
  });

  it("shows the hub's reason when it does not know the contract, and links back", async () => {
    fakeUsesHub([], { [BUTTON]: 'not-found' });
    renderApp(path);
    expect(await screen.findByText('No tracked repo provides that contract')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Who Uses This' })).toHaveAttribute(
      'href',
      '/uses',
    );
  });
});
