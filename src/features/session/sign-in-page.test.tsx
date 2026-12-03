import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { error } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { fakeHub } from '../../test/hub';
import { renderApp } from '../../test/render-app';

const fill = async (user: ReturnType<typeof userEvent.setup>, name: string, password: string) => {
  await user.type(await screen.findByLabelText('Username'), name);
  await user.type(screen.getByLabelText('Password'), password);
};

describe('SignInPage', () => {
  it('has a labelled username and password, and tells the browser what they are for', async () => {
    fakeHub();
    renderApp('/sign-in');
    const name = await screen.findByLabelText('Username');
    const password = screen.getByLabelText('Password');
    expect(name).toHaveAttribute('autocomplete', 'username');
    expect(name).toHaveAttribute('autocapitalize', 'none');
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('autocomplete', 'current-password');
    expect(screen.getByRole('button', { name: 'Login' })).toBeDisabled();
  });

  it('shows the logo as decoration beside the product name', async () => {
    fakeHub();
    const { container } = renderApp('/sign-in');
    await screen.findByLabelText('Username');
    expect(screen.getByRole('heading', { name: 'Cross-Repo AI Review' })).toBeInTheDocument();
    const logo = container.querySelector('img[src="/logo.svg"]');
    expect(logo).toHaveAttribute('alt', '');
  });

  it('shows the copyright at the bottom, as the LICENSE states it', async () => {
    fakeHub();
    renderApp('/sign-in');
    await screen.findByLabelText('Username');
    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent('© 2026 Prostil Hardi');
    expect(footer).toHaveClass('text-center');
  });

  it('logs in and lands on the page the person was going to', async () => {
    const user = userEvent.setup();
    const hub = fakeHub();
    renderApp('/anywhere?x=1');
    await fill(user, 'ada@example.com', 'right password 123');
    await user.click(screen.getByRole('button', { name: 'Login' }));
    expect(await screen.findByRole('heading', { name: 'Page Not Found' })).toBeInTheDocument();
    expect(hub.calls.signIn).toEqual([
      { username: 'ada@example.com', password: 'right password 123' },
    ]);
  });

  it('trims the username, and submits with Enter', async () => {
    const user = userEvent.setup();
    const hub = fakeHub();
    renderApp('/sign-in');
    await user.type(await screen.findByLabelText('Username'), '  ada@example.com  ');
    await user.type(screen.getByLabelText('Password'), 'right password 123{Enter}');
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument();
    expect(hub.calls.signIn).toEqual([
      { username: 'ada@example.com', password: 'right password 123' },
    ]);
  });

  it('goes to / when the address asked for is not a path on this site', async () => {
    const user = userEvent.setup();
    fakeHub();
    renderApp('/sign-in?returnTo=https%3A%2F%2Fevil.example');
    await fill(user, 'ada@example.com', 'right password 123');
    await user.click(screen.getByRole('button', { name: 'Login' }));
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument();
  });

  it('says the login was wrong without saying which part, and clears the password', async () => {
    const user = userEvent.setup();
    fakeHub();
    renderApp('/sign-in');
    await fill(user, 'ada@example.com', 'wrong password 123');
    await user.click(screen.getByRole('button', { name: 'Login' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong username or password');
    expect(screen.getByLabelText('Password')).toHaveValue('');
    expect(screen.getByLabelText('Username')).toHaveValue('ada@example.com');
  });

  it('tells the person how long to wait when the hub is throttling', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/v1/me', () => error('UNAUTHENTICATED', 'x', 401)),
      http.post('/auth/sign-in', () =>
        error('TOO_MANY_ATTEMPTS', 'Too many failed attempts, try again later', 429, {
          'Retry-After': '900',
        }),
      ),
    );
    renderApp('/sign-in');
    await fill(user, 'ada@example.com', 'whatever 123456');
    await user.click(screen.getByRole('button', { name: 'Login' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again in 15 minutes');
  });

  it('shows what the hub says for any other refusal', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/v1/me', () => error('UNAUTHENTICATED', 'x', 401)),
      http.post('/auth/sign-in', () => error('CSRF_REJECTED', 'The request was not accepted', 403)),
    );
    renderApp('/sign-in');
    await fill(user, 'ada@example.com', 'whatever 123456');
    await user.click(screen.getByRole('button', { name: 'Login' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The request was not accepted');
  });

  it('does not send twice while it waits', async () => {
    const user = userEvent.setup();
    const hub = fakeHub();
    renderApp('/sign-in');
    await fill(user, 'ada@example.com', 'right password 123');
    const button = screen.getByRole('button', { name: 'Login' });
    await user.dblClick(button);
    await screen.findByRole('heading', { name: 'Overview' });
    expect(hub.calls.signIn).toHaveLength(1);
  });

  it('says so when a session ended', async () => {
    fakeHub();
    renderApp('/sign-in?reason=ended');
    await screen.findByLabelText('Username');
    expect(screen.getByRole('status')).toHaveTextContent('Your session ended');
  });

  it('does not say so without the reason', async () => {
    fakeHub();
    renderApp('/sign-in');
    await screen.findByLabelText('Username');
    expect(screen.queryByText(/session ended/)).not.toBeInTheDocument();
  });

  it('sends someone who is already signed in on to where they were going', async () => {
    fakeHub({ signedIn: true });
    renderApp('/sign-in?returnTo=%2Fmissing');
    expect(await screen.findByRole('heading', { name: 'Page Not Found' })).toBeInTheDocument();
  });

  it('sends a new account on to choose a password', async () => {
    const user = userEvent.setup();
    fakeHub({ account: { mustChangePassword: true } });
    renderApp('/sign-in');
    await fill(user, 'ada@example.com', 'right password 123');
    await user.click(screen.getByRole('button', { name: 'Login' }));
    expect(
      await screen.findByRole('heading', { name: 'Choose Your Own Password' }),
    ).toBeInTheDocument();
  });

  it('says when the hub cannot be reached, and still shows the form', async () => {
    server.use(http.get('/api/v1/me', () => error('INTERNAL', 'Boom', 500)));
    renderApp('/sign-in');
    expect(await screen.findByRole('alert')).toHaveTextContent('Boom');
    expect(screen.getByLabelText('Username')).toBeInTheDocument();
  });
});
