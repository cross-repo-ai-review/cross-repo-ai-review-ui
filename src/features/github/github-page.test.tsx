import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { error, meAs, signedInAdmin } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { connected, fakeGitHubHub, savedApp } from '../../test/github-hub';
import { openFromSettings } from '../../test/settings-nav';
import { renderApp } from '../../test/render-app';
import { HttpResponse } from 'msw';

type User = ReturnType<typeof userEvent.setup>;
const PEM = '-----BEGIN RSA PRIVATE KEY-----\nMIIEpAIBAAKCAQEA\n-----END RSA PRIVATE KEY-----';
const SECRET = 'a-webhook-secret-of-at-least-32-characters-0123';

const drawerOf = (name: string) => within(screen.getByRole('dialog', { name }));
const fillApp = async (
  user: User,
  drawer: ReturnType<typeof within>,
  over: { id?: string; key?: string } = {},
) => {
  const id = drawer.getByLabelText('App ID');
  await user.clear(id);
  await user.type(id, over.id ?? '4242');
  await user.click(drawer.getByLabelText('Private Key'));
  await user.paste(over.key ?? PEM);
};

describe('the GitHub connection screen', () => {
  describe('who sees it', () => {
    it('is in the navigation for an admin, and opens the screen', async () => {
      const user = userEvent.setup();
      fakeGitHubHub();
      renderApp('/');
      await openFromSettings(user, 'GitHub');
      expect(await screen.findByRole('heading', { name: 'GitHub Connection' })).toBeInTheDocument();
    });

    it.each(['viewer', 'auditor'] as const)(
      'is not offered to a %s, nor opened by address',
      async (role) => {
        server.use(meAs(role));
        renderApp('/settings/github');
        expect(
          await screen.findByRole('heading', { name: 'You Do Not Have Access to This Page' }),
        ).toBeInTheDocument();
        expect(
          within(screen.getByRole('navigation', { name: 'Main' })).queryByRole('link', {
            name: 'GitHub',
          }),
        ).not.toBeInTheDocument();
      },
    );
  });

  describe('when no App is connected', () => {
    it('says what that means and offers to connect one, with a link to the guide', async () => {
      fakeGitHubHub(null);
      renderApp('/settings/github');
      expect(
        await screen.findByRole('heading', { name: 'No GitHub App Is Connected' }),
      ).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent(
        'cannot read private repos or post reviews',
      );
      expect(screen.getByRole('link', { name: 'the admin guide' })).toHaveAttribute(
        'href',
        expect.stringContaining('docs/admin/github-app-setup.md'),
      );
      expect(
        screen.queryByRole('heading', { name: 'Test the Connection' }),
      ).not.toBeInTheDocument();
    });

    it('opens a drawer with the fields, and checks them before it sends anything', async () => {
      const user = userEvent.setup();
      const hub = fakeGitHubHub(null);
      renderApp('/settings/github');
      await user.click(await screen.findByRole('button', { name: 'Connect GitHub App' }));
      const drawer = drawerOf('Connect GitHub App');
      expect(screen.getByRole('dialog')).toHaveClass('right-0');
      expect(drawer.getByLabelText('App ID')).toHaveFocus();
      await user.click(drawer.getByRole('button', { name: 'Connect GitHub App' }));
      expect(await drawer.findByText(/Enter the numeric App ID/)).toBeInTheDocument();
      expect(drawer.getByText(/Paste the whole .pem file/)).toBeInTheDocument();
      expect(hub.calls.put).toHaveLength(0);
    });

    it.each([
      ['an App ID that is not a number', { id: 'abc' }, /Enter the numeric App ID/],
      ['a key that is not a .pem', { key: 'hello' }, /Paste the whole .pem file/],
      [
        'an encrypted key',
        { key: '-----BEGIN ENCRYPTED PRIVATE KEY-----\nx\n-----END ENCRYPTED PRIVATE KEY-----' },
        /must not be encrypted/,
      ],
    ])('refuses %s', async (_label, over, message) => {
      const user = userEvent.setup();
      const hub = fakeGitHubHub(null);
      renderApp('/settings/github');
      await user.click(await screen.findByRole('button', { name: 'Connect GitHub App' }));
      const drawer = drawerOf('Connect GitHub App');
      await fillApp(user, drawer, over);
      await user.click(drawer.getByRole('button', { name: 'Connect GitHub App' }));
      expect(await drawer.findByText(message)).toBeInTheDocument();
      expect(hub.calls.put).toHaveLength(0);
    });

    it('refuses a webhook secret that is too short', async () => {
      const user = userEvent.setup();
      const hub = fakeGitHubHub(null);
      renderApp('/settings/github');
      await user.click(await screen.findByRole('button', { name: 'Connect GitHub App' }));
      const drawer = drawerOf('Connect GitHub App');
      await fillApp(user, drawer);
      await user.type(drawer.getByLabelText('Webhook Secret'), 'short');
      await user.click(drawer.getByRole('button', { name: 'Connect GitHub App' }));
      expect(await drawer.findByText(/32 to 512 characters/)).toBeInTheDocument();
      expect(hub.calls.put).toHaveLength(0);
    });

    it('reads the key from a .pem file', async () => {
      const user = userEvent.setup();
      fakeGitHubHub(null);
      renderApp('/settings/github');
      await user.click(await screen.findByRole('button', { name: 'Connect GitHub App' }));
      const drawer = drawerOf('Connect GitHub App');
      await user.upload(
        drawer.getByLabelText('Choose the .pem file'),
        new File([PEM], 'app.private-key.pem', { type: 'application/x-pem-file' }),
      );
      expect(await drawer.findByLabelText('Private Key')).toHaveValue(PEM);
    });

    it('saves, closes, says to test it, shows the App, and never shows the key or the secret', async () => {
      const user = userEvent.setup();
      const hub = fakeGitHubHub(null);
      renderApp('/settings/github');
      await user.click(await screen.findByRole('button', { name: 'Connect GitHub App' }));
      const drawer = drawerOf('Connect GitHub App');
      await fillApp(user, drawer, { id: ' 4242 ' });
      await user.type(drawer.getByLabelText('Webhook Secret'), ` ${SECRET} `);
      await user.click(drawer.getByRole('button', { name: 'Connect GitHub App' }));

      expect(
        await screen.findByText('GitHub App saved. Test the connection to check it.'),
      ).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(hub.calls.put).toEqual([{ appId: 4242, privateKey: PEM, webhookSecret: SECRET }]);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
      expect(await screen.findByText('4242')).toBeInTheDocument();
      expect(screen.getByText(/fingerprint SHA256:newkey/)).toBeInTheDocument();
      expect(screen.getByText('Saved')).toBeInTheDocument();
      expect(document.body.textContent).not.toContain('BEGIN RSA');
      expect(document.body.textContent).not.toContain(SECRET);
      expect(
        await screen.findByRole('heading', { name: 'Test the Connection' }),
      ).toBeInTheDocument();
    });

    it('keeps the drawer open and what was typed when the hub refuses the key', async () => {
      const user = userEvent.setup();
      fakeGitHubHub(null, {
        put: () =>
          error('VALIDATION_FAILED', 'privateKey: must be an RSA key of at least 2048 bits', 400),
      });
      renderApp('/settings/github');
      await user.click(await screen.findByRole('button', { name: 'Connect GitHub App' }));
      const drawer = drawerOf('Connect GitHub App');
      await fillApp(user, drawer);
      await user.click(drawer.getByRole('button', { name: 'Connect GitHub App' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('at least 2048 bits');
      expect(drawer.getByLabelText('Private Key')).toHaveValue(PEM);
    });

    it('closes with Cancel and sends nothing', async () => {
      const user = userEvent.setup();
      const hub = fakeGitHubHub(null);
      renderApp('/settings/github');
      await user.click(await screen.findByRole('button', { name: 'Connect GitHub App' }));
      const drawer = drawerOf('Connect GitHub App');
      const actions = drawer.getByRole('button', { name: 'Cancel' }).parentElement as HTMLElement;
      expect(actions).toHaveClass('sticky', 'bottom-0', 'justify-end');
      await user.click(drawer.getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(hub.calls.put).toHaveLength(0);
    });
  });

  describe('with an App connected', () => {
    it('shows the App ID, the key fingerprint, the webhook secret and who changed it last', async () => {
      fakeGitHubHub();
      renderApp('/settings/github');
      expect(await screen.findByText('4242')).toBeInTheDocument();
      expect(screen.getByText(/fingerprint SHA256:abc123/)).toBeInTheDocument();
      expect(screen.getByText('Saved')).toBeInTheDocument();
      expect(screen.getByText(/user:ada@example.com on/)).toBeInTheDocument();
    });

    it('says when no webhook secret is saved', async () => {
      fakeGitHubHub({ ...savedApp, hasWebhookSecret: false });
      renderApp('/settings/github');
      expect(await screen.findByText('Not saved')).toBeInTheDocument();
    });

    it('changes the key, asking for it again, and keeps the webhook secret when none is typed', async () => {
      const user = userEvent.setup();
      const hub = fakeGitHubHub();
      renderApp('/settings/github');
      await user.click(await screen.findByRole('button', { name: 'Change the key or secret' }));
      const drawer = drawerOf('Change the GitHub App');
      expect(drawer.getByLabelText('App ID')).toHaveValue('4242');
      expect(drawer.getByLabelText('Private Key')).toHaveValue('');
      expect(drawer.getByText(/saving replaces the key that is saved now/)).toBeInTheDocument();
      expect(
        drawer.getByText(/A webhook secret is saved. Leave this empty to keep it/),
      ).toBeInTheDocument();
      await user.click(drawer.getByLabelText('Private Key'));
      await user.paste(PEM);
      await user.click(drawer.getByRole('button', { name: 'Save changes' }));
      expect(
        await screen.findByText('GitHub App saved. Test the connection to check it.'),
      ).toBeInTheDocument();
      expect(hub.calls.put).toEqual([{ appId: 4242, privateKey: PEM }]);
      expect(await screen.findByText(/fingerprint SHA256:newkey/)).toBeInTheDocument();
    });

    it('asks before removing, and Cancel sends nothing', async () => {
      const user = userEvent.setup();
      const hub = fakeGitHubHub();
      renderApp('/settings/github');
      await user.click(await screen.findByRole('button', { name: 'Remove the App' }));
      const question = screen.getByRole('alertdialog', { name: 'Remove the GitHub App' });
      expect(question).toHaveTextContent('public repos only');
      await user.click(within(question).getByRole('button', { name: 'Cancel' }));
      expect(hub.calls.remove).toBe(0);
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });

    it('removes after the question, with the CSRF token, and goes back to "not connected"', async () => {
      const user = userEvent.setup();
      const hub = fakeGitHubHub();
      renderApp('/settings/github');
      await user.click(await screen.findByRole('button', { name: 'Remove the App' }));
      await user.click(screen.getByRole('button', { name: 'Yes, remove it' }));
      expect(await screen.findByText('The GitHub App was removed.')).toBeInTheDocument();
      expect(hub.calls.remove).toBe(1);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
      expect(
        await screen.findByRole('heading', { name: 'No GitHub App Is Connected' }),
      ).toBeInTheDocument();
    });

    it("shows the hub's reason when removing fails, and stays connected", async () => {
      const user = userEvent.setup();
      fakeGitHubHub(savedApp, { remove: () => error('INTERNAL', 'Database is down', 500) });
      renderApp('/settings/github');
      await user.click(await screen.findByRole('button', { name: 'Remove the App' }));
      await user.click(screen.getByRole('button', { name: 'Yes, remove it' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Database is down');
      expect(screen.getByText('4242')).toBeInTheDocument();
    });
  });

  describe('testing the connection', () => {
    it('shows who the App signed in as and where it is installed', async () => {
      const user = userEvent.setup();
      const hub = fakeGitHubHub();
      renderApp('/settings/github');
      await user.click(await screen.findByRole('button', { name: 'Test connection' }));
      const result = await screen.findByText(/Connected as Cross-Repo AI Review \(crar\)/);
      expect(result).toBeInTheDocument();
      expect(screen.getByText(/acme \(Organization\): selected repositories/)).toBeInTheDocument();
      expect(hub.calls.test).toEqual([undefined]);
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
    });

    it('also checks one repo when a clone URL is given', async () => {
      const user = userEvent.setup();
      const hub = fakeGitHubHub();
      renderApp('/settings/github');
      await user.type(
        await screen.findByLabelText('Check One Repo (Optional)'),
        ' https://github.com/acme/host.git ',
      );
      await user.click(screen.getByRole('button', { name: 'Test connection' }));
      expect(
        await screen.findByText('The App is installed on acme/host and can read it.'),
      ).toBeInTheDocument();
      expect(hub.calls.test).toEqual(['https://github.com/acme/host.git']);
    });

    it('says all repositories for an App installed on everything', async () => {
      const user = userEvent.setup();
      fakeGitHubHub(savedApp, {
        test: () =>
          HttpResponse.json({
            ...connected,
            installations: [{ account: 'acme', accountType: 'Organization', repositories: 'all' }],
          }),
      });
      renderApp('/settings/github');
      await user.click(await screen.findByRole('button', { name: 'Test connection' }));
      expect(
        await screen.findByText(/acme \(Organization\): all repositories/),
      ).toBeInTheDocument();
    });

    it('says so when the App is not installed anywhere yet', async () => {
      const user = userEvent.setup();
      fakeGitHubHub(savedApp, {
        test: () => HttpResponse.json({ ...connected, installations: [] }),
      });
      renderApp('/settings/github');
      await user.click(await screen.findByRole('button', { name: 'Test connection' }));
      expect(await screen.findByText(/not installed on any account yet/)).toBeInTheDocument();
    });

    it.each([
      ['GITHUB_APP_AUTH_FAILED', 'GitHub refused the App: the App id or private key is wrong'],
      ['GITHUB_APP_NOT_INSTALLED', 'The GitHub App is not installed on acme/host'],
    ])('shows what to check when GitHub says no (%s)', async (code, message) => {
      const user = userEvent.setup();
      fakeGitHubHub(savedApp, {
        test: () => HttpResponse.json({ ok: false, error: { code, message } }),
      });
      renderApp('/settings/github');
      await user.click(await screen.findByRole('button', { name: 'Test connection' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(message);
      expect(screen.queryByText(/Connected as/)).not.toBeInTheDocument();
    });

    it("shows the hub's message when it cannot be asked at all", async () => {
      const user = userEvent.setup();
      fakeGitHubHub(savedApp, {
        test: () => error('GITHUB_APP_NOT_CONFIGURED', 'No GitHub App is saved', 409),
      });
      renderApp('/settings/github');
      await user.click(await screen.findByRole('button', { name: 'Test connection' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('No GitHub App is saved');
    });
  });

  it('says so when the hub cannot be read, and tries again', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/v1/settings/github-app', () => error('INTERNAL', 'Database is down', 500)),
    );
    renderApp('/settings/github');
    expect(await screen.findByText('Database is down')).toBeInTheDocument();
    fakeGitHubHub();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('4242')).toBeInTheDocument();
  });
});
