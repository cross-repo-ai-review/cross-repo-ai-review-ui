import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fakeHub } from '../../test/hub';
import { renderApp } from '../../test/render-app';

const OLD = 'right password 123';
const NEW = 'a brand new password 9';

const fill = async (
  user: ReturnType<typeof userEvent.setup>,
  values: { current?: string; next?: string; confirm?: string },
) => {
  const current = await screen.findByLabelText(/^(Temporary|Current) Password$/);
  await user.type(current, values.current ?? OLD);
  await user.type(screen.getByLabelText('New Password'), values.next ?? NEW);
  await user.type(
    screen.getByLabelText('New Password Again'),
    values.confirm ?? values.next ?? NEW,
  );
};

describe('forced: a new account', () => {
  const forced = () => fakeHub({ signedIn: true, account: { mustChangePassword: true } });

  it('explains why, with fields that suit a password manager', async () => {
    forced();
    renderApp('/');
    expect(
      await screen.findByRole('heading', { name: 'Choose Your Own Password' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/temporary one stops working/)).toBeInTheDocument();
    expect(screen.getByLabelText('Temporary Password')).toHaveAttribute(
      'autocomplete',
      'current-password',
    );
    expect(screen.getByLabelText('New Password')).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByLabelText('New Password Again')).toHaveAttribute(
      'autocomplete',
      'new-password',
    );
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('changes the password and then lets the person into the app, where they asked to go', async () => {
    const user = userEvent.setup();
    const hub = forced();
    renderApp('/anywhere');
    await fill(user, {});
    await user.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(await screen.findByRole('heading', { name: 'Page Not Found' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(hub.calls.changePassword).toEqual([{ currentPassword: OLD, newPassword: NEW }]);
  });

  it('sends the CSRF token the hub gave at sign-in', async () => {
    const user = userEvent.setup();
    const hub = forced();
    renderApp('/');
    await fill(user, {});
    await user.click(screen.getByRole('button', { name: 'Save new password' }));
    await screen.findByRole('navigation', { name: 'Main' });
    expect(hub.calls.csrf).toEqual(['csrf-test-token']);
  });

  it('can be left by logging out', async () => {
    const user = userEvent.setup();
    forced();
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Log out instead' }));
    expect(await screen.findByRole('heading', { name: 'Login' })).toBeInTheDocument();
  });

  it('stays locked to this page: the app cannot be reached by typing its address', async () => {
    forced();
    renderApp('/nothing-here');
    expect(
      await screen.findByRole('heading', { name: 'Choose Your Own Password' }),
    ).toBeInTheDocument();
  });
});

describe('checks before it sends', () => {
  const open = () => fakeHub({ signedIn: true });

  it.each([
    ['too short', { next: 'short one' }, /at least 12/],
    ['the same as the current one', { next: OLD }, /different from the current/],
    ['the username', { next: 'ada@example.com' }, /at least 12|username/],
  ])('refuses a new password that is %s', async (_label, values, message) => {
    const user = userEvent.setup();
    const hub = open();
    renderApp('/change-password');
    await fill(user, values);
    await user.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText('New Password')).toHaveAttribute('aria-invalid', 'true');
    expect(hub.calls.changePassword).toEqual([]);
  });

  it('refuses two different new passwords', async () => {
    const user = userEvent.setup();
    const hub = open();
    renderApp('/change-password');
    await fill(user, { confirm: 'something else entirely 1' });
    await user.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(await screen.findByText('The two passwords are not the same.')).toBeInTheDocument();
    expect(hub.calls.changePassword).toEqual([]);
  });

  it('counts characters, not bytes', async () => {
    const user = userEvent.setup();
    const hub = open();
    renderApp('/change-password');
    await fill(user, { next: '\u{1F600}'.repeat(12) });
    await user.click(screen.getByRole('button', { name: 'Save new password' }));
    await screen.findByRole('heading', { name: 'Overview' });
    expect(hub.calls.changePassword).toHaveLength(1);
  });

  it('does not enable saving until every field has something', async () => {
    const user = userEvent.setup();
    open();
    renderApp('/change-password');
    expect(await screen.findByRole('button', { name: 'Save new password' })).toBeDisabled();
    await user.type(screen.getByLabelText('Current Password'), OLD);
    expect(screen.getByRole('button', { name: 'Save new password' })).toBeDisabled();
  });
});

describe('what the hub can refuse', () => {
  it('a wrong current password, at the form, with the field emptied', async () => {
    const user = userEvent.setup();
    fakeHub({ signedIn: true });
    renderApp('/change-password');
    await fill(user, { current: 'not my password 12' });
    await user.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The current password is not right');
    expect(screen.getByLabelText('Current Password')).toHaveValue('');
    expect(screen.getByRole('heading', { name: 'Change Your Password' })).toBeInTheDocument();
  });
});

describe('voluntary: someone who already chose a password', () => {
  it('is opened from the menu and has a way back', async () => {
    const user = userEvent.setup();
    fakeHub({ signedIn: true });
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Ada Admin' }));
    await user.click(screen.getByRole('menuitem', { name: 'Change password' }));
    expect(
      await screen.findByRole('heading', { name: 'Change Your Password' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Current Password')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/');
  });

  it('returns to the app after saving', async () => {
    const user = userEvent.setup();
    fakeHub({ signedIn: true });
    renderApp('/change-password');
    await fill(user, {});
    await user.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument();
  });
});
