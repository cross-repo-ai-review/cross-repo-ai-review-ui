import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { error } from '../../mocks/handlers';
import { fakeMailHub } from '../../test/mail-hub';
import { renderApp } from '../../test/render-app';
import { problemsIn } from './email-form';
import { savedSettings } from '../../test/mail-hub';

type User = ReturnType<typeof userEvent.setup>;
type Values = {
  host?: string;
  port?: string;
  username?: string;
  password?: string;
  from?: string;
  name?: string;
};

const fillNew = async (user: User, v: Values = {}) => {
  const host = await screen.findByLabelText('Mail Server');
  await user.type(host, v.host ?? 'smtp.example.com');
  if (v.port !== undefined) {
    await user.clear(screen.getByLabelText('Port'));
    await user.type(screen.getByLabelText('Port'), v.port);
  }
  if (v.username !== undefined) await user.type(screen.getByLabelText('Username'), v.username);
  if (v.password !== undefined) await user.type(screen.getByLabelText('Password'), v.password);
  await user.type(screen.getByLabelText('Send From'), v.from ?? 'hub@example.com');
  if (v.name !== undefined) await user.type(screen.getByLabelText('Sender Name'), v.name);
};
/** The form is in a drawer: the button is "SMTP config" before anything is saved and "Modify settings" after. */
const openForm = async (user: User) => {
  await user.click(await screen.findByRole('button', { name: /^(SMTP config|Modify settings)$/ }));
  await screen.findByRole('dialog');
};
const save = (user: User) =>
  user.click(screen.getByRole('button', { name: 'Save email settings' }));

describe('saving the settings', () => {
  it('sends them as the hub expects, with no login and no password when those are blank', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    await fillNew(user, { host: '  smtp.example.com  ' });
    await save(user);
    expect(
      await screen.findByText(/^Email settings saved\. Send a test email/),
    ).toBeInTheDocument();
    expect(hub.calls.put).toEqual([
      {
        transport: 'smtp',
        host: 'smtp.example.com',
        port: 587,
        security: 'starttls',
        username: null,
        fromAddress: 'hub@example.com',
        fromName: null,
        caCertificate: null,
      },
    ]);
  });

  it('sends the login, the password and the sender name when given', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    await fillNew(user, {
      port: '465',
      username: 'mailer',
      password: 'smtp-secret-pass',
      name: 'The Hub',
    });
    await user.selectOptions(screen.getByLabelText('Encryption'), 'tls');
    await save(user);
    await screen.findByText(/^Email settings saved\. Send a test email/);
    expect(hub.calls.put[0]).toMatchObject({
      port: 465,
      security: 'tls',
      username: 'mailer',
      password: 'smtp-secret-pass',
      fromName: 'The Hub',
    });
  });

  it('sends the CSRF token from the session', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    await fillNew(user);
    await save(user);
    await screen.findByText(/^Email settings saved\. Send a test email/);
    expect(hub.calls.csrf).toEqual(['csrf-test-token']);
  });

  it('closes the drawer after saving, shows the settings read only, and offers the test and the deletion', async () => {
    const user = userEvent.setup();
    fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    await fillNew(user, { username: 'mailer', password: 'smtp-secret-pass' });
    await save(user);
    expect(await screen.findByRole('heading', { name: 'Send a Test Email' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const details = within(screen.getByLabelText('The SMTP settings'));
    expect(details.getByText('smtp.example.com')).toBeInTheDocument();
    expect(details.getByText('Saved')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete settings' })).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain('smtp-secret-pass');
  });

  it('keeps a saved password when the field is left empty', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub();
    renderApp('/settings/email');
    await openForm(user);
    const port = await screen.findByLabelText('Port');
    await user.clear(port);
    await user.type(port, '2525');
    await save(user);
    await screen.findByText(/^Email settings saved\. Send a test email/);
    expect(hub.calls.put[0]).toMatchObject({ port: 2525, username: 'mailer' });
    expect(hub.calls.put[0]).not.toHaveProperty('password');
  });

  it('removes the login when the username is emptied', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub();
    renderApp('/settings/email');
    await openForm(user);
    await user.clear(await screen.findByLabelText('Username'));
    await save(user);
    await screen.findByText(/^Email settings saved\. Send a test email/);
    expect(hub.calls.put[0]).toMatchObject({ username: null });
  });

  it('does not send twice on a double click', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    await fillNew(user);
    await user.dblClick(screen.getByRole('button', { name: 'Save email settings' }));
    await screen.findByText(/^Email settings saved\. Send a test email/);
    expect(hub.calls.put).toHaveLength(1);
  });

  it('explains the no-encryption choice', async () => {
    const user = userEvent.setup();
    fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    await user.selectOptions(await screen.findByLabelText('Encryption'), 'none');
    expect(screen.getByText(/only for a server on its own machine/)).toBeInTheDocument();
  });
});

describe('checks before it sends', () => {
  it.each<[string, Values, string, RegExp]>([
    ['no server', { host: ' ' }, 'Mail Server', /Enter the mail server/],
    [
      'a URL as the server',
      { host: 'smtp://mail.example.com' },
      'Mail Server',
      /without smtp:\/\//,
    ],
    ['a server with a port', { host: 'mail.example.com:587' }, 'Mail Server', /without smtp:\/\//],
    ['a port of 0', { port: '0' }, 'Port', /1 to 65535/],
    ['a port past 65535', { port: '65536' }, 'Port', /1 to 65535/],
    ['a port that is not a number', { port: 'abc' }, 'Port', /1 to 65535/],
    ['a sender that is not an address', { from: 'hub' }, 'Send From', /email address/],
    ['a username with no password', { username: 'mailer' }, 'Password', /needs a password/],
  ])('refuses %s, at the field, and sends nothing', async (_label, values, field, message) => {
    const user = userEvent.setup();
    const hub = fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    await fillNew(user, values);
    await save(user);
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText(field)).toHaveAttribute('aria-invalid', 'true');
    expect(hub.calls.put).toEqual([]);
  });

  it('accepts an IPv6 address as the server', () => {
    const base = {
      host: '::1',
      port: '25',
      security: 'none' as const,
      username: '',
      password: '',
      fromAddress: 'a@b.co',
      fromName: '',
      caCertificate: '',
      acknowledge: false,
    };
    expect(problemsIn(base, false)).toEqual({});
  });

  it('lets a username go without a new password when one is saved', () => {
    const base = {
      host: 'smtp.example.com',
      port: '587',
      security: 'starttls' as const,
      username: 'mailer',
      password: '',
      fromAddress: 'a@b.co',
      fromName: '',
      caCertificate: '',
      acknowledge: false,
    };
    expect(problemsIn(base, true)).toEqual({});
    expect(problemsIn(base, false).password).toMatch(/needs a password/);
  });
});

describe('what the hub can refuse', () => {
  it("shows the hub's reason, for example a metadata address", async () => {
    const user = userEvent.setup();
    fakeMailHub(null, {
      put: () =>
        error(
          'VALIDATION_FAILED',
          'Invalid request: host: link-local and metadata addresses are not allowed',
          400,
        ),
    });
    renderApp('/settings/email');
    await openForm(user);
    await fillNew(user, { host: '169.254.169.254' });
    await save(user);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'link-local and metadata addresses are not allowed',
    );
  });

  it('shows a missing encryption key plainly', async () => {
    const user = userEvent.setup();
    fakeMailHub(null, {
      put: () =>
        error(
          'SECRETS_KEY_MISSING',
          'SECRETS_ENCRYPTION_KEY is not set, so secrets cannot be saved or read',
          503,
        ),
    });
    renderApp('/settings/email');
    await openForm(user);
    await fillNew(user, { username: 'mailer', password: 'pw' });
    await save(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('SECRETS_ENCRYPTION_KEY is not set');
    expect(screen.queryByText(/^Email settings saved\. Send a test email/)).not.toBeInTheDocument();
  });

  it('keeps what was typed after a refusal, so it can be corrected', async () => {
    const user = userEvent.setup();
    fakeMailHub(null, { put: () => error('VALIDATION_FAILED', 'nope', 400) });
    renderApp('/settings/email');
    await openForm(user);
    await fillNew(user, { host: 'smtp.example.com' });
    await save(user);
    await screen.findByRole('alert');
    expect(screen.getByLabelText('Mail Server')).toHaveValue('smtp.example.com');
  });
});

const PEM = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----';

describe("a company's own certificate authority", () => {
  it('is sent trimmed with the settings, and null when left empty', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    await fillNew(user);
    await user.click(screen.getByLabelText('Company Certificate Authority'));
    await user.paste(`\n${PEM}\n`);
    await save(user);
    await screen.findByText(/^Email settings saved\./);
    expect(hub.calls.put[0]).toMatchObject({ caCertificate: PEM });
  });

  it('is null when there is none', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    await fillNew(user);
    await save(user);
    await screen.findByText(/^Email settings saved\./);
    expect(hub.calls.put[0]).toMatchObject({ caCertificate: null });
  });

  it('shows the saved authority and sends it again when nothing changes', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub({ ...savedSettings, caCertificate: PEM });
    renderApp('/settings/email');
    await openForm(user);
    expect(await screen.findByLabelText('Company Certificate Authority')).toHaveValue(PEM);
    await save(user);
    await screen.findByText(/^Email settings saved\./);
    expect(hub.calls.put[0]).toMatchObject({ caCertificate: PEM });
  });

  it('refuses a private key and text that is not a certificate before sending anything', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    await fillNew(user);
    const box = screen.getByLabelText('Company Certificate Authority');
    await user.click(box);
    await user.paste('-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----');
    await save(user);
    expect(
      await screen.findByText('Paste the certificate only, never a private key.'),
    ).toBeInTheDocument();
    expect(box).toHaveAttribute('aria-invalid', 'true');
    await user.clear(box);
    await user.type(box, 'hello');
    await save(user);
    expect(await screen.findByText(/Paste the certificate in PEM form/)).toBeInTheDocument();
    expect(hub.calls.put).toEqual([]);
  });
});

describe('no encryption to a private network', () => {
  const ack = () => screen.queryByRole('checkbox', { name: /I agree that mail and the login/ });

  it('asks for an acknowledgement only when the server is not on this machine', async () => {
    const user = userEvent.setup();
    fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    await user.selectOptions(await screen.findByLabelText('Encryption'), 'none');
    await user.type(screen.getByLabelText('Mail Server'), 'localhost');
    expect(ack()).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText('Mail Server'));
    await user.type(screen.getByLabelText('Mail Server'), 'relay.corp.test');
    expect(ack()).toBeInTheDocument();
  });

  it('does not send until it is ticked, then sends the acknowledgement', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    await fillNew(user, { host: 'relay.corp.test', port: '25' });
    await user.selectOptions(screen.getByLabelText('Encryption'), 'none');
    await save(user);
    expect(await screen.findByText('Tick this to send without encryption.')).toBeInTheDocument();
    expect(hub.calls.put).toEqual([]);
    await user.click(ack() as HTMLElement);
    await save(user);
    await screen.findByText(/^Email settings saved\./);
    expect(hub.calls.put[0]).toMatchObject({ security: 'none', acknowledgeUnencrypted: true });
  });

  it('says who agreed before, and does not ask again while the server stays the same', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub({
      ...savedSettings,
      host: 'relay.corp.test',
      port: 25,
      security: 'none',
      unencryptedAcknowledgedBy: 'user:ana@example.com',
      unencryptedAcknowledgedAt: '2026-11-12T09:00:00.000Z',
    });
    renderApp('/settings/email');
    await openForm(user);
    expect(await screen.findByText(/Already agreed by user:ana@example.com/)).toBeInTheDocument();
    await save(user);
    await screen.findByText(/^Email settings saved\./);
    expect(hub.calls.put[0]).not.toHaveProperty('acknowledgeUnencrypted');
  });

  it('asks again for a different server', async () => {
    const user = userEvent.setup();
    fakeMailHub({
      ...savedSettings,
      host: 'relay.corp.test',
      port: 25,
      security: 'none',
      unencryptedAcknowledgedBy: 'user:ana@example.com',
      unencryptedAcknowledgedAt: '2026-11-12T09:00:00.000Z',
    });
    renderApp('/settings/email');
    await openForm(user);
    const host = await screen.findByLabelText('Mail Server');
    await user.clear(host);
    await user.type(host, 'other.corp.test');
    await save(user);
    expect(await screen.findByText('Tick this to send without encryption.')).toBeInTheDocument();
  });

  it("shows the hub's refusal of a public address in a toast", async () => {
    const user = userEvent.setup();
    fakeMailHub(null, {
      put: () =>
        error(
          'VALIDATION_FAILED',
          'security: "none" is only for a mail server on this machine or on a private network',
          400,
        ),
    });
    renderApp('/settings/email');
    await openForm(user);
    await fillNew(user, { host: 'smtp.example.com' });
    await user.selectOptions(screen.getByLabelText('Encryption'), 'none');
    await user.click(ack() as HTMLElement);
    await save(user);
    expect(
      await screen.findByText(/only for a mail server on this machine or on a private network/),
    ).toBeInTheDocument();
  });
});
