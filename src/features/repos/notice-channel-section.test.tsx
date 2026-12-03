import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { meAs } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { channel, fakeNoticeHub } from '../../test/notice-hub';
import { fakeRepoConfigHub } from '../../test/repo-config-hub';
import { renderApp } from '../../test/render-app';

const SLACK = 'https://hooks.slack.com/services/T0/B0/THE-SECRET-TOKEN';
const open = async () => {
  renderApp('/repos/host/config');
  return screen.findByRole('region', { name: 'Slack or Teams Notices' });
};

describe('the notice channel of a repo, on the Repo Config screen', () => {
  it('says a repo with no channel is told nothing, and offers an admin to set one', async () => {
    fakeRepoConfigHub();
    fakeNoticeHub(null);
    const section = within(await open());
    expect(
      await section.findByText(/has no channel, so its owners are told nothing/),
    ).toBeInTheDocument();
    expect(section.getByRole('button', { name: 'Set channel' })).toBeInTheDocument();
    expect(section.queryByRole('button', { name: 'Send test message' })).not.toBeInTheDocument();
  });

  it('sets a Slack channel from a password field, shows the service and host, and never the address', async () => {
    const user = userEvent.setup();
    fakeRepoConfigHub();
    const hub = fakeNoticeHub(null);
    const section = within(await open());
    await user.click(await section.findByRole('button', { name: 'Set channel' }));

    const dialog = await screen.findByRole('dialog', { name: 'Set the Notice Channel' });
    const field = within(dialog).getByLabelText('Webhook Address');
    expect(field).toHaveAttribute('type', 'password');
    await user.type(field, SLACK);
    await user.click(within(dialog).getByRole('button', { name: 'Save channel' }));

    expect(await section.findByText('hooks.slack.com')).toBeInTheDocument();
    expect(section.getByText('Slack')).toBeInTheDocument();
    expect(hub.calls.set).toEqual([{ kind: 'slack', webhookUrl: SLACK }]);
    // The change is made with the CSRF token, and the address is nowhere on the page.
    expect(hub.calls.csrf[0]).not.toBeNull();
    expect(document.body.textContent).not.toContain('THE-SECRET-TOKEN');
    expect(await screen.findByText(/The channel of host is set to Slack/)).toBeInTheDocument();
  });

  it('can choose Microsoft Teams, and shows the help for the service chosen', async () => {
    const user = userEvent.setup();
    fakeRepoConfigHub();
    const hub = fakeNoticeHub(null);
    const section = within(await open());
    await user.click(await section.findByRole('button', { name: 'Set channel' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText(/hooks\.slack\.com/)).toBeInTheDocument();
    await user.selectOptions(dialog.getByLabelText('Service'), 'teams');
    expect(dialog.getByText(/Workflows or Incoming Webhook/)).toBeInTheDocument();
    await user.type(
      dialog.getByLabelText('Webhook Address'),
      'https://contoso.webhook.office.com/webhookb2/x',
    );
    await user.click(dialog.getByRole('button', { name: 'Save channel' }));
    expect(await section.findByText('Microsoft Teams')).toBeInTheDocument();
    expect(hub.calls.set[0]?.kind).toBe('teams');
  });

  it('asks for the address before it sends anything, and shows a refused address at the field', async () => {
    const user = userEvent.setup();
    fakeRepoConfigHub();
    const hub = fakeNoticeHub(null, { refuseAddress: true });
    const section = within(await open());
    await user.click(await section.findByRole('button', { name: 'Set channel' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Save channel' }));
    expect(await dialog.findByText('Paste the webhook address.')).toBeInTheDocument();
    expect(hub.calls.set).toEqual([]);

    await user.type(dialog.getByLabelText('Webhook Address'), 'https://evil.example/x');
    await user.click(dialog.getByRole('button', { name: 'Save channel' }));
    expect(await dialog.findByText(/a Slack webhook address is expected/)).toBeInTheDocument();
    expect(dialog.getByLabelText('Webhook Address')).toHaveAttribute('aria-invalid', 'true');
    // Still open, so the address can be fixed.
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('replaces a channel without showing the address now in use', async () => {
    const user = userEvent.setup();
    fakeRepoConfigHub();
    const hub = fakeNoticeHub(channel());
    const section = within(await open());
    expect(await section.findByText('hooks.slack.com')).toBeInTheDocument();
    expect(section.getByText('Not tried yet')).toBeInTheDocument();
    await user.click(section.getByRole('button', { name: 'Replace channel' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Replace the Notice Channel' }),
    );
    expect(dialog.getByLabelText('Webhook Address')).toHaveValue('');
    expect(dialog.getByText(/now in use is not shown/)).toBeInTheDocument();
    await user.selectOptions(dialog.getByLabelText('Service'), 'teams');
    await user.type(dialog.getByLabelText('Webhook Address'), 'https://a.webhook.office.com/x');
    await user.click(dialog.getByRole('button', { name: 'Save channel' }));
    expect(await section.findByText('Microsoft Teams')).toBeInTheDocument();
    expect(hub.calls.set).toHaveLength(1);
  });

  it('sends a test message and says how it went, in a toast and in the last test', async () => {
    const user = userEvent.setup();
    fakeRepoConfigHub();
    fakeNoticeHub(channel());
    const section = within(await open());
    await user.click(await section.findByRole('button', { name: 'Send test message' }));
    expect(
      await screen.findByText(/A test message was sent to host's channel/),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(section.getByText(/Worked on/)).toBeInTheDocument();
    });
  });

  it('says plainly when the test message could not be sent', async () => {
    const user = userEvent.setup();
    fakeRepoConfigHub();
    fakeNoticeHub(channel(), { testFails: true });
    const section = within(await open());
    await user.click(await section.findByRole('button', { name: 'Send test message' }));
    expect(
      await screen.findByText(
        /could not be sent \(NOTICE_DELIVERY_FAILED\)\. Check the webhook address/,
      ),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(section.getByText(/Failed \(NOTICE_DELIVERY_FAILED\) on/)).toBeInTheDocument();
    });
  });

  it('removes the channel only after a confirmation', async () => {
    const user = userEvent.setup();
    fakeRepoConfigHub();
    const hub = fakeNoticeHub(channel());
    const section = within(await open());
    await user.click(await section.findByRole('button', { name: 'Remove channel' }));
    const confirm = within(await screen.findByRole('alertdialog'));
    // Cancel first: nothing is removed.
    await user.click(confirm.getByRole('button', { name: 'Cancel' }));
    expect(hub.calls.removed).toBe(0);

    await user.click(section.getByRole('button', { name: 'Remove channel' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Remove channel',
      }),
    );
    expect(
      await section.findByText(/has no channel, so its owners are told nothing/),
    ).toBeInTheDocument();
    expect(hub.calls.removed).toBe(1);
  });

  it.each(['viewer', 'auditor'] as const)(
    'shows a %s the channel but no way to change it',
    async (role) => {
      server.use(meAs(role));
      fakeRepoConfigHub();
      fakeNoticeHub(channel());
      const section = within(await open());
      expect(await section.findByText('hooks.slack.com')).toBeInTheDocument();
      expect(section.getByText(/Only an admin can set the channel/)).toBeInTheDocument();
      for (const name of ['Set channel', 'Replace channel', 'Send test message', 'Remove channel'])
        expect(section.queryByRole('button', { name })).not.toBeInTheDocument();
    },
  );
});
