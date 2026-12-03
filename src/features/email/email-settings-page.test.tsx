import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { error, meAs } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { fakeMailHub, savedSettings, testedSettings } from '../../test/mail-hub';
import { openFromSettings } from '../../test/settings-nav';
import { renderApp } from '../../test/render-app';

describe('the Email settings screen', () => {
  describe('who sees it', () => {
    it('is in the navigation for an admin, and opens the screen', async () => {
      const user = userEvent.setup();
      fakeMailHub();
      renderApp('/');
      await openFromSettings(user, 'Email');
      expect(await screen.findByRole('heading', { name: 'Email Settings' })).toBeInTheDocument();
    });

    it.each(['viewer', 'auditor'] as const)('is not among the pills for a %s', async (role) => {
      server.use(meAs(role));
      renderApp('/settings/platform');
      const pills = await screen.findByRole('navigation', { name: 'Settings' });
      expect(within(pills).queryByRole('link', { name: 'Email' })).not.toBeInTheDocument();
    });

    it.each(['viewer', 'auditor'] as const)(
      'says a %s may not open it by its address',
      async (role) => {
        server.use(meAs(role));
        renderApp('/settings/email');
        expect(
          await screen.findByRole('heading', { name: 'You Do Not Have Access to This Page' }),
        ).toBeInTheDocument();
        expect(screen.queryByLabelText('Mail Server')).not.toBeInTheDocument();
      },
    );
  });

  describe('before email is set up', () => {
    it('is blank but for a centred message, with the SMTP config button beside the title', async () => {
      fakeMailHub(null);
      renderApp('/settings/email');
      expect(
        await screen.findByRole('heading', { name: 'No SMTP Configured' }),
      ).toBeInTheDocument();
      const title = screen.getByRole('heading', { name: 'Email Settings' });
      const button = screen.getByRole('button', { name: 'SMTP config' });
      expect(title.parentElement).toContainElement(button);
      expect(screen.queryByLabelText('The SMTP settings')).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Send a Test Email' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Delete settings' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Modify settings' })).not.toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Mail Server')).not.toBeInTheDocument();
    });

    it('opens a drawer with the form and sensible starting values, and Cancel closes it', async () => {
      const user = userEvent.setup();
      const hub = fakeMailHub(null);
      renderApp('/settings/email');
      await user.click(await screen.findByRole('button', { name: 'SMTP config' }));
      const drawer = within(await screen.findByRole('dialog', { name: 'SMTP Config' }));
      expect(drawer.getByLabelText('Mail Server')).toHaveValue('');
      expect(drawer.getByLabelText('Port')).toHaveValue('587');
      expect(drawer.getByLabelText('Encryption')).toHaveValue('starttls');
      expect(drawer.getByLabelText('Password')).toHaveValue('');
      await user.click(drawer.getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'No SMTP Configured' })).toBeInTheDocument();
      expect(hub.calls.put).toEqual([]);
    });
  });

  describe('with settings saved', () => {
    it('shows them read only, with the password only as saved', async () => {
      fakeMailHub();
      renderApp('/settings/email');
      const details = within(await screen.findByLabelText('The SMTP settings'));
      expect(details.getByText(savedSettings.host)).toBeInTheDocument();
      expect(details.getByText('587')).toBeInTheDocument();
      expect(details.getByText('STARTTLS')).toBeInTheDocument();
      expect(details.getByText('mailer')).toBeInTheDocument();
      expect(details.getByText('Saved')).toBeInTheDocument();
      expect(details.getByText('hub@example.com')).toBeInTheDocument();
      expect(details.getByText('The Hub')).toBeInTheDocument();
      expect(details.getByText(/user:ada@example.com/)).toBeInTheDocument();
      expect(screen.queryByLabelText('Mail Server')).not.toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'SMTP config' })).not.toBeInTheDocument();
      expect(screen.queryByText(/No SMTP Configured/)).not.toBeInTheDocument();
    });

    it('puts the test below the settings and the two buttons last, at the right', async () => {
      fakeMailHub();
      renderApp('/settings/email');
      const details = await screen.findByLabelText('The SMTP settings');
      const test = screen.getByRole('heading', { name: 'Send a Test Email' });
      const del = screen.getByRole('button', { name: 'Delete settings' });
      const modify = screen.getByRole('button', { name: 'Modify settings' });
      const follows = (a: Node, b: Node) =>
        Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      expect(follows(details, test)).toBe(true);
      expect(follows(test, del)).toBe(true);
      expect(follows(del, modify)).toBe(true);
      expect(del.parentElement).toBe(modify.parentElement);
      expect(del.parentElement).toHaveClass('justify-end');
    });

    it('opens the drawer filled in with Modify settings, with the password empty and a note that one is saved', async () => {
      const user = userEvent.setup();
      fakeMailHub();
      renderApp('/settings/email');
      await user.click(await screen.findByRole('button', { name: 'Modify settings' }));
      const drawer = within(await screen.findByRole('dialog', { name: 'Modify SMTP Config' }));
      expect(drawer.getByLabelText('Mail Server')).toHaveValue(savedSettings.host);
      expect(drawer.getByLabelText('Port')).toHaveValue('587');
      expect(drawer.getByLabelText('Username')).toHaveValue('mailer');
      expect(drawer.getByLabelText('Send From')).toHaveValue('hub@example.com');
      expect(drawer.getByLabelText('Sender Name')).toHaveValue('The Hub');
      expect(drawer.getByLabelText('Password')).toHaveValue('');
      expect(drawer.getByText(/A password is saved/)).toBeInTheDocument();
    });

    it('marks the password field so a browser does not fill in the login', async () => {
      const user = userEvent.setup();
      fakeMailHub();
      renderApp('/settings/email');
      await user.click(await screen.findByRole('button', { name: 'Modify settings' }));
      expect(await screen.findByLabelText('Password')).toHaveAttribute(
        'autocomplete',
        'new-password',
      );
    });

    it('never puts the saved password anywhere on the page', async () => {
      const user = userEvent.setup();
      fakeMailHub();
      const { container } = renderApp('/settings/email');
      await user.click(await screen.findByRole('button', { name: 'Modify settings' }));
      await screen.findByLabelText('Mail Server');
      expect(container.innerHTML).not.toMatch(/value="[^"]*secret/i);
      expect(document.body.innerHTML).not.toMatch(/correct horse|smtp-secret/i);
    });
  });

  describe('when it cannot be loaded', () => {
    it('shows the error with a retry, and recovers', async () => {
      const user = userEvent.setup();
      fakeMailHub();
      server.use(
        http.get('/api/v1/settings/email', () => error('INTERNAL', 'Boom', 500), { once: true }),
      );
      renderApp('/settings/email');
      expect(await screen.findByRole('alert')).toHaveTextContent('Boom');
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await screen.findByLabelText('The SMTP settings')).toBeInTheDocument();
    });
  });
});

describe('the last test on the Email Settings screen', () => {
  const row = async () => {
    const details = within(await screen.findByLabelText('The SMTP settings'));
    return details.getByText('Last Test').nextElementSibling as HTMLElement;
  };

  it('says the settings were never tested, and where to test them', async () => {
    fakeMailHub();
    renderApp('/settings/email');
    expect(await row()).toHaveTextContent('Not tested yet. Send a test email below.');
  });

  it('says a passed test passed, with who, when and where it went, in words and with an icon', async () => {
    fakeMailHub(testedSettings);
    renderApp('/settings/email');
    const last = await row();
    expect(last).toHaveTextContent('Passed by user:ada@example.com on');
    expect(last).toHaveTextContent('sent to ada@example.com');
    expect(last.querySelector('svg')).toBeInTheDocument();
    expect(last.firstElementChild).toHaveClass('text-success');
  });

  it('says a failed test failed, with the reason', async () => {
    fakeMailHub({
      ...savedSettings,
      lastTest: {
        ok: false,
        by: 'user:ada@example.com',
        at: '2026-11-10T10:30:00.000Z',
        to: 'ada@example.com',
        error: { code: 'MAIL_TIMEOUT', message: 'The mail server did not answer in time' },
      },
    });
    renderApp('/settings/email');
    const last = await row();
    expect(last).toHaveTextContent('Failed by user:ada@example.com on');
    expect(last).toHaveTextContent('The mail server did not answer in time');
    expect(last.querySelector('svg')).toBeInTheDocument();
    expect(last.firstElementChild).toHaveClass('text-danger');
  });

  it('shows the result as soon as a test email passes, without reloading', async () => {
    const user = userEvent.setup();
    fakeMailHub();
    renderApp('/settings/email');
    expect(await row()).toHaveTextContent('Not tested yet');
    await user.type(await screen.findByLabelText('Send the Test To'), 'bob@example.com');
    await user.click(screen.getByRole('button', { name: 'Send test email' }));
    await screen.findByText(/^Test email sent to bob@example\.com/);
    await waitFor(async () =>
      expect(await row()).toHaveTextContent('Passed by user:ada@example.com'),
    );
    expect(await row()).toHaveTextContent('sent to bob@example.com');
  });

  it('is empty again after the settings are saved, so they have to pass again', async () => {
    const user = userEvent.setup();
    fakeMailHub(testedSettings);
    renderApp('/settings/email');
    expect(await row()).toHaveTextContent('Passed');
    await user.click(screen.getByRole('button', { name: 'Modify settings' }));
    await user.click(await screen.findByRole('button', { name: 'Save email settings' }));
    await screen.findByText(/^Email settings saved\./);
    await waitFor(async () => expect(await row()).toHaveTextContent('Not tested yet'));
  });
});
