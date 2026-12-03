import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { error } from '../../mocks/handlers';
import { fakeMailHub } from '../../test/mail-hub';
import { renderApp } from '../../test/render-app';

const send = async (user: ReturnType<typeof userEvent.setup>, to = 'bob@acme.com') => {
  await user.type(await screen.findByLabelText('Send the Test To'), to);
  await user.click(screen.getByRole('button', { name: 'Send test email' }));
};

describe('the test email', () => {
  it('sends to the address typed, with the session CSRF token, and says it was sent', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub();
    renderApp('/settings/email');
    await send(user, ' bob@acme.com ');
    expect(await screen.findByText(/Test email sent to bob@acme.com/)).toBeInTheDocument();
    expect(hub.calls.test).toEqual(['bob@acme.com']);
    expect(hub.calls.csrf).toContain('csrf-test-token');
  });

  it.each([
    ['nothing', ''],
    ['not an address', 'bob'],
    ['no domain', 'bob@'],
  ])('refuses %s at the field, and sends nothing', async (_label, to) => {
    const user = userEvent.setup();
    const hub = fakeMailHub();
    renderApp('/settings/email');
    const field = await screen.findByLabelText('Send the Test To');
    if (to !== '') await user.type(field, to);
    await user.click(screen.getByRole('button', { name: 'Send test email' }));
    expect(
      await screen.findByText('Enter the email address to send the test to.'),
    ).toBeInTheDocument();
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(hub.calls.test).toEqual([]);
  });

  it('shows why the mail server could not be used, as an alert', async () => {
    const user = userEvent.setup();
    fakeMailHub(undefined, {
      test: () =>
        HttpResponse.json({
          ok: false,
          error: {
            code: 'MAIL_AUTH_FAILED',
            message: 'The mail server refused the username or password (535 bad)',
          },
        }),
    });
    renderApp('/settings/email');
    await send(user);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The test email could not be sent.');
    expect(alert).toHaveTextContent('The mail server refused the username or password (535 bad)');
    expect(screen.queryByText(/^Test email sent to/)).not.toBeInTheDocument();
  });

  it("shows the hub's refusal when the call itself fails", async () => {
    const user = userEvent.setup();
    fakeMailHub(undefined, {
      test: () => error('EMAIL_NOT_CONFIGURED', 'Email is not set up', 409),
    });
    renderApp('/settings/email');
    await send(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('Email is not set up');
  });

  it('shows each result as its own toast, the failure until it is closed', async () => {
    const user = userEvent.setup();
    let fail = true;
    fakeMailHub(undefined, {
      test: () =>
        fail
          ? HttpResponse.json({
              ok: false,
              error: { code: 'MAIL_TIMEOUT', message: 'The mail server did not answer in time' },
            })
          : undefined,
    });
    renderApp('/settings/email');
    await send(user);
    await screen.findByRole('alert');
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Send test email' }));
    expect(await screen.findByText(/Test email sent to bob@acme.com/)).toBeInTheDocument();
    // Each result is its own toast: the failure stays until it is closed or runs out.
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    await user.click(
      within(screen.getByRole('alert')).getByRole('button', { name: 'Dismiss message' }),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
