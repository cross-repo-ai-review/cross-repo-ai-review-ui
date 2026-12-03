import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { error } from '../../mocks/handlers';
import { fakeMailHub } from '../../test/mail-hub';
import { renderApp } from '../../test/render-app';

const open = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(await screen.findByRole('button', { name: 'Delete settings' }));

describe('deleting the settings', () => {
  it('asks first, and does nothing until the person confirms', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub();
    renderApp('/settings/email');
    await open(user);
    expect(screen.getByRole('alertdialog')).toHaveTextContent(
      'Nobody can be added until email is set up again',
    );
    expect(hub.calls.remove).toBe(0);
  });

  it('changes nothing when the person cancels', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub();
    renderApp('/settings/email');
    await open(user);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete settings' })).toBeInTheDocument();
    expect(hub.calls.remove).toBe(0);
  });

  it('removes them on confirmation, with the CSRF token, and shows the empty state again', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub();
    renderApp('/settings/email');
    await open(user);
    await user.click(screen.getByRole('button', { name: 'Yes, delete them' }));
    expect(await screen.findByRole('heading', { name: 'No SMTP Configured' })).toBeInTheDocument();
    expect(hub.calls.remove).toBe(1);
    expect(hub.calls.csrf).toEqual(['csrf-test-token']);
    expect(screen.queryByLabelText('The SMTP settings')).not.toBeInTheDocument();
    expect(screen.getByText('Email settings deleted.')).toBeInTheDocument();
  });

  it("shows the hub's reason when it cannot remove them, and keeps the settings", async () => {
    const user = userEvent.setup();
    fakeMailHub(undefined, {
      remove: () => error('FORBIDDEN', 'Your role does not allow this', 403),
    });
    renderApp('/settings/email');
    await open(user);
    await user.click(screen.getByRole('button', { name: 'Yes, delete them' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your role does not allow this');
    expect(
      within(screen.getByLabelText('The SMTP settings')).getByText('smtp.example.com'),
    ).toBeInTheDocument();
  });
});
