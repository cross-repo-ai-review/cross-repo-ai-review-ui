import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { meAs } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { fakeGitHubHub } from '../../test/github-hub';
import { fakeMailHub } from '../../test/mail-hub';
import { renderApp } from '../../test/render-app';
import { fakeSettingsHub } from '../../test/settings-hub';
import { fakeSystemHub, healthy } from '../../test/system-hub';
import { fakeUsersHub } from '../../test/users-hub';

const screens = [
  ['/settings/github', 'GitHub', 'GitHub Connection'],
  ['/settings/email', 'Email', 'Email Settings'],
  ['/system', 'System', 'System Status'],
  ['/settings/platform', 'Platform', 'Platform Settings'],
  ['/users', 'People', 'People'],
] as const;

const hubs = () => {
  fakeGitHubHub();
  fakeMailHub();
  fakeSystemHub(healthy);
  fakeSettingsHub();
  fakeUsersHub();
};
const pillNames = async () =>
  within(await screen.findByRole('navigation', { name: 'Settings' }))
    .getAllByRole('link')
    .map((l) => l.textContent);

describe('the Settings pills', () => {
  it('are GitHub, Email, System, Platform and People, in that order, for an admin', async () => {
    hubs();
    renderApp('/settings/platform');
    expect(await pillNames()).toEqual(['GitHub', 'Email', 'System', 'Platform', 'People']);
  });

  it.each(['viewer', 'auditor'] as const)(
    'are only Platform for a %s, the one screen they may read',
    async (role) => {
      server.use(meAs(role));
      hubs();
      renderApp('/settings/platform');
      expect(await pillNames()).toEqual(['Platform']);
    },
  );

  it.each(screens)(
    'are at the top of %s, with its own pill lit, and its screen below',
    async (path, pill, title) => {
      hubs();
      renderApp(path);
      expect(await screen.findByRole('heading', { name: title, level: 1 })).toBeInTheDocument();
      const pills = within(await screen.findByRole('navigation', { name: 'Settings' }));
      expect(pills.getByRole('link', { name: pill })).toHaveAttribute('aria-current', 'page');
      for (const [, other] of screens.filter(([p]) => p !== path))
        expect(pills.getByRole('link', { name: other })).not.toHaveAttribute('aria-current');
    },
  );

  it('are not on a screen outside Settings', async () => {
    hubs();
    renderApp('/audit');
    await screen.findByRole('heading', { name: 'Audit Log' });
    expect(screen.queryByRole('navigation', { name: 'Settings' })).not.toBeInTheDocument();
  });

  it('move between the screens from one pill to the next', async () => {
    const user = userEvent.setup();
    hubs();
    renderApp('/settings/github');
    await screen.findByRole('heading', { name: 'GitHub Connection' });
    for (const [, pill, title] of screens.slice(1)) {
      await user.click(
        within(await screen.findByRole('navigation', { name: 'Settings' })).getByRole('link', {
          name: pill,
        }),
      );
      expect(await screen.findByRole('heading', { name: title, level: 1 })).toBeInTheDocument();
    }
  });
});

describe('the Settings entry of the menu', () => {
  it('is the last one, and GitHub, Email, System and People are no longer in the menu', async () => {
    hubs();
    renderApp('/');
    const main = within(await screen.findByRole('navigation', { name: 'Main' }));
    const links = main.getAllByRole('link').map((l) => l.textContent);
    expect(links.at(-1)).toBe('Settings');
    for (const gone of ['GitHub', 'Email', 'System', 'People']) expect(links).not.toContain(gone);
  });

  it('opens the first pill the person can open: GitHub for an admin', async () => {
    const user = userEvent.setup();
    hubs();
    renderApp('/');
    const main = await screen.findByRole('navigation', { name: 'Main' });
    expect(within(main).getByRole('link', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/settings/github',
    );
    await user.click(within(main).getByRole('link', { name: 'Settings' }));
    expect(await screen.findByRole('heading', { name: 'GitHub Connection' })).toBeInTheDocument();
  });

  it.each(['viewer', 'auditor'] as const)(
    'opens Platform for a %s, the only screen they may open',
    async (role) => {
      const user = userEvent.setup();
      server.use(meAs(role));
      hubs();
      renderApp('/');
      const main = await screen.findByRole('navigation', { name: 'Main' });
      expect(within(main).getByRole('link', { name: 'Settings' })).toHaveAttribute(
        'href',
        '/settings/platform',
      );
      await user.click(within(main).getByRole('link', { name: 'Settings' }));
      expect(await screen.findByRole('heading', { name: 'Platform Settings' })).toBeInTheDocument();
    },
  );

  it.each(screens)('stays lit on %s, and nothing else in the menu is', async (path) => {
    hubs();
    renderApp(path);
    const main = within(await screen.findByRole('navigation', { name: 'Main' }));
    expect(main.getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page');
    for (const link of main.getAllByRole('link').filter((l) => l.textContent !== 'Settings'))
      expect(link, link.textContent ?? '').not.toHaveAttribute('aria-current');
  });

  it('is not lit on a screen outside Settings', async () => {
    hubs();
    renderApp('/audit');
    const main = within(await screen.findByRole('navigation', { name: 'Main' }));
    await screen.findByRole('heading', { name: 'Audit Log' });
    expect(main.getByRole('link', { name: 'Settings' })).not.toHaveAttribute('aria-current');
    expect(main.getByRole('link', { name: 'Audit Log' })).toHaveAttribute('aria-current', 'page');
  });
});
