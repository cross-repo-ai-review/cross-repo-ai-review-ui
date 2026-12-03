import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fakeMailHub, savedSettings } from '../../test/mail-hub';
import { renderApp } from '../../test/render-app';

type User = ReturnType<typeof userEvent.setup>;

const TENANT = '11111111-2222-3333-4444-555555555555';
const CLIENT = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const KEY = JSON.stringify({
  client_email: 'sa@p.iam.gserviceaccount.com',
  private_key: '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n',
});

const openForm = async (user: User) => {
  await user.click(await screen.findByRole('button', { name: /^(SMTP config|Modify settings)$/ }));
  await screen.findByRole('dialog');
};
const pick = (user: User, value: string) =>
  user.selectOptions(screen.getByLabelText(/^Sign-in/i), value);
const type = async (user: User, label: string, text: string) => {
  const field = screen.getByLabelText(label);
  await user.clear(field);
  await user.click(field);
  await user.paste(text);
};
const save = (user: User) =>
  user.click(screen.getByRole('button', { name: 'Save email settings' }));

const microsoftSaved = {
  ...savedSettings,
  transport: 'smtp-oauth2' as const,
  provider: 'microsoft' as const,
  method: 'client-credentials' as const,
  mailbox: 'hub@contoso.com',
  tenantId: TENANT,
  clientId: CLIENT,
  host: 'smtp.office365.com',
  username: undefined,
  hasPassword: false,
  hasSecret: true,
  fromAddress: 'hub@contoso.com',
};

describe('signing in with OAuth2', () => {
  it('offers the four sign-in choices, and shows only the fields of the one picked', async () => {
    const user = userEvent.setup();
    fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    const options = within(screen.getByLabelText(/^Sign-in/i)).getAllByRole('option');
    expect(options.map((o) => (o as HTMLOptionElement).value)).toEqual([
      'password',
      'microsoft',
      'google-refresh-token',
      'google-service-account',
    ]);
    expect(screen.getByLabelText('Mail Server')).toBeInTheDocument();

    await pick(user, 'microsoft');
    expect(screen.queryByLabelText('Mail Server')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Username')).not.toBeInTheDocument();
    for (const label of [
      'Mailbox',
      'Tenant (Directory) ID',
      'Client (Application) ID',
      'Client Secret',
    ])
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    expect(screen.queryByLabelText('Refresh Token')).not.toBeInTheDocument();

    await pick(user, 'google-refresh-token');
    for (const label of ['Mailbox', 'OAuth Client ID', 'OAuth Client Secret', 'Refresh Token'])
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    expect(screen.queryByLabelText('Tenant (Directory) ID')).not.toBeInTheDocument();

    await pick(user, 'google-service-account');
    expect(screen.getByLabelText('Service Account Key')).toBeInTheDocument();
    expect(screen.queryByLabelText('OAuth Client ID')).not.toBeInTheDocument();

    await pick(user, 'password');
    expect(screen.getByLabelText('Mail Server')).toBeInTheDocument();
  });

  it('says plainly that Microsoft 365 was never tested, and opens guides in a new tab', async () => {
    const user = userEvent.setup();
    fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    await pick(user, 'microsoft');
    const note = within(screen.getByRole('dialog')).getAllByRole('note')[0] as HTMLElement;
    expect(note).toHaveTextContent(/Never tested against a real Microsoft 365 tenant/);
    expect(note).toHaveTextContent(/may or may not work/);
    const links = within(screen.getByRole('dialog')).getAllByRole('link');
    expect(links.length).toBeGreaterThanOrEqual(2);
    for (const link of links) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link.getAttribute('rel')).toMatch(/noopener/);
    }
    expect(screen.getByRole('link', { name: "Microsoft's guide" })).toHaveAttribute(
      'href',
      expect.stringContaining('learn.microsoft.com'),
    );
  });

  it('links Google Cloud console and the OAuth Playground in a new tab', async () => {
    const user = userEvent.setup();
    fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    await pick(user, 'google-refresh-token');
    for (const [name, host] of [
      ['Google Cloud console', 'console.cloud.google.com'],
      ['OAuth Playground', 'developers.google.com'],
    ] as const) {
      const link = screen.getByRole('link', { name });
      expect(link).toHaveAttribute('href', expect.stringContaining(host));
      expect(link).toHaveAttribute('target', '_blank');
    }
  });

  it('sends a Microsoft 365 sign-in as the hub expects, sending as the mailbox when Send From is empty', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    await pick(user, 'microsoft');
    await type(user, 'Mailbox', ' hub@contoso.com ');
    await type(user, 'Tenant (Directory) ID', TENANT);
    await type(user, 'Client (Application) ID', CLIENT);
    await type(user, 'Client Secret', 'cs-value');
    expect(screen.getByLabelText('Client Secret')).toHaveAttribute('type', 'password');
    await save(user);
    await screen.findByText(/^Email settings saved\./);
    expect(hub.calls.put[0]).toEqual({
      transport: 'smtp-oauth2',
      provider: 'microsoft',
      method: 'client-credentials',
      mailbox: 'hub@contoso.com',
      tenantId: TENANT,
      clientId: CLIENT,
      clientSecret: 'cs-value',
      fromAddress: 'hub@contoso.com',
      fromName: null,
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain('cs-value');
  });

  it('sends a Google refresh token sign-in with its client and token', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    await pick(user, 'google-refresh-token');
    await type(user, 'Mailbox', 'me@gmail.com');
    await type(user, 'OAuth Client ID', 'id.apps.googleusercontent.com');
    await type(user, 'OAuth Client Secret', 'gcs');
    await type(user, 'Refresh Token', 'rt-1');
    await type(user, 'Send From', 'Hub@Example.com');
    await type(user, 'Sender Name', 'The Hub');
    await save(user);
    await screen.findByText(/^Email settings saved\./);
    expect(hub.calls.put[0]).toEqual({
      transport: 'smtp-oauth2',
      provider: 'google',
      method: 'refresh-token',
      mailbox: 'me@gmail.com',
      clientId: 'id.apps.googleusercontent.com',
      clientSecret: 'gcs',
      refreshToken: 'rt-1',
      fromAddress: 'Hub@Example.com',
      fromName: 'The Hub',
    });
  });

  it('sends a Google service account key as pasted', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    await pick(user, 'google-service-account');
    await type(user, 'Mailbox', 'hub@company.com');
    await type(user, 'Service Account Key', KEY);
    await save(user);
    await screen.findByText(/^Email settings saved\./);
    expect(hub.calls.put[0]).toMatchObject({
      transport: 'smtp-oauth2',
      provider: 'google',
      method: 'service-account',
      mailbox: 'hub@company.com',
      serviceAccountKey: KEY,
    });
    expect(hub.calls.put[0]).not.toHaveProperty('clientId');
  });

  it.each([
    [
      'microsoft',
      'no mailbox, no ids and no secret',
      /Enter the email address the hub signs in as/,
      4,
    ],
  ])(
    'refuses %s with %s, at the fields, and sends nothing',
    async (signIn, _what, first, count) => {
      const user = userEvent.setup();
      const hub = fakeMailHub(null);
      renderApp('/settings/email');
      await openForm(user);
      await pick(user, signIn);
      await save(user);
      expect(await screen.findByText(first)).toBeInTheDocument();
      expect(within(screen.getByRole('dialog')).getAllByText(/^Enter /)).toHaveLength(count);
      expect(screen.getByLabelText('Mailbox')).toHaveAttribute('aria-invalid', 'true');
      expect(hub.calls.put).toEqual([]);
    },
  );

  it('refuses a tenant that is not a GUID and a service account key that is not a key file', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub(null);
    renderApp('/settings/email');
    await openForm(user);
    await pick(user, 'microsoft');
    await type(user, 'Mailbox', 'hub@contoso.com');
    await type(user, 'Tenant (Directory) ID', 'contoso.com');
    await type(user, 'Client (Application) ID', CLIENT);
    await type(user, 'Client Secret', 'x');
    await save(user);
    expect(await screen.findByText(/Enter the directory \(tenant\) ID/)).toBeInTheDocument();
    await pick(user, 'google-service-account');
    await type(user, 'Mailbox', 'hub@company.com');
    await type(user, 'Service Account Key', '{"hello":1}');
    await save(user);
    expect(await screen.findByText(/not a service account key file/)).toBeInTheDocument();
    expect(hub.calls.put).toEqual([]);
  });

  it("shows the hub's refusal in a toast and keeps what was typed", async () => {
    const user = userEvent.setup();
    const { error } = await import('../../mocks/handlers');
    fakeMailHub(null, {
      put: () =>
        error(
          'VALIDATION_FAILED',
          'Invalid request: method: google does not offer client-credentials',
          400,
        ),
    });
    renderApp('/settings/email');
    await openForm(user);
    await pick(user, 'google-refresh-token');
    await type(user, 'Mailbox', 'me@gmail.com');
    await type(user, 'OAuth Client ID', 'id');
    await type(user, 'OAuth Client Secret', 'cs');
    await type(user, 'Refresh Token', 'rt');
    await save(user);
    expect(await screen.findByText(/google does not offer/)).toBeInTheDocument();
    expect(screen.getByLabelText('Mailbox')).toHaveValue('me@gmail.com');
  });
});

describe('a saved OAuth2 sign-in', () => {
  it('shows it read only with the secret only as saved, and the Microsoft notice', async () => {
    fakeMailHub(microsoftSaved);
    renderApp('/settings/email');
    const details = within(await screen.findByLabelText('The SMTP settings'));
    expect(details.getByText('Microsoft 365, OAuth2')).toBeInTheDocument();
    expect(details.getAllByText('hub@contoso.com')).toHaveLength(2);
    expect(details.getByText(TENANT)).toBeInTheDocument();
    expect(details.getByText(CLIENT)).toBeInTheDocument();
    expect(details.getByText('smtp.office365.com')).toBeInTheDocument();
    expect(details.getByText('Saved')).toBeInTheDocument();
    expect(details.queryByText('Username')).not.toBeInTheDocument();
    expect(details.queryByText('Company Certificate Authority')).not.toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(/never been tested against a real tenant/);
  });

  it('opens the drawer on the same sign-in, with the ids filled and the secrets empty', async () => {
    const user = userEvent.setup();
    fakeMailHub(microsoftSaved);
    renderApp('/settings/email');
    await openForm(user);
    expect(screen.getByLabelText(/^Sign-in/i)).toHaveValue('microsoft');
    expect(screen.getByLabelText('Mailbox')).toHaveValue('hub@contoso.com');
    expect(screen.getByLabelText('Tenant (Directory) ID')).toHaveValue(TENANT);
    expect(screen.getByLabelText('Client (Application) ID')).toHaveValue(CLIENT);
    expect(screen.getByLabelText('Client Secret')).toHaveValue('');
    expect(screen.getByText(/A secret is saved/)).toBeInTheDocument();
  });

  it('keeps the saved secret when it is left empty: the request has none', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub(microsoftSaved);
    renderApp('/settings/email');
    await openForm(user);
    await type(user, 'Sender Name', 'The Hub');
    await save(user);
    await screen.findByText(/^Email settings saved\./);
    expect(hub.calls.put[0]).not.toHaveProperty('clientSecret');
    expect(hub.calls.put[0]).toMatchObject({ fromName: 'The Hub', tenantId: TENANT });
  });

  it('asks for the secret again when the sign-in is changed to another', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub(microsoftSaved);
    renderApp('/settings/email');
    await openForm(user);
    await pick(user, 'google-refresh-token');
    expect(screen.queryByText(/A secret is saved/)).not.toBeInTheDocument();
    await type(user, 'Mailbox', 'me@gmail.com');
    await type(user, 'OAuth Client ID', 'id');
    await save(user);
    expect(await screen.findByText('Enter the OAuth client secret.')).toBeInTheDocument();
    expect(screen.getByText('Enter the refresh token.')).toBeInTheDocument();
    expect(hub.calls.put).toEqual([]);
  });

  it('can go back to a password sign-in', async () => {
    const user = userEvent.setup();
    const hub = fakeMailHub(microsoftSaved);
    renderApp('/settings/email');
    await openForm(user);
    await pick(user, 'password');
    await type(user, 'Mail Server', 'smtp.example.com');
    await type(user, 'Send From', 'hub@example.com');
    await save(user);
    await screen.findByText(/^Email settings saved\./);
    expect(hub.calls.put[0]).toMatchObject({ transport: 'smtp', host: 'smtp.example.com' });
  });
});
