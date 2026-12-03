import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { isTitleCase } from '../lib/title-case';
import { fakeGitHubHub } from './github-hub';
import { fakeMailHub } from './mail-hub';
import { renderApp } from './render-app';
import { fakeReposHub, repo } from './repos-hub';
import { fakeHub } from './hub';
import { fakeProvidersHub, provider } from './providers-hub';
import { fakeSystemHub, noWorker } from './system-hub';
import { entry, fakeAuditHub } from './audit-hub';
import { fakeSettingsHub } from './settings-hub';
import { consumers, contract, fakeUsesHub } from './uses-hub';
import { detail as reviewDetail, fakeReviewsHub, review, SHA } from './reviews-hub';
import { detail, fakeScansHub, scan, version } from './scans-hub';
import { ada, fakeUsersHub, user as makeUser } from './users-hub';

// The copy rules (CLAUDE.md, section 4): titles and the labels of form fields are in Title Case, and
// no sentence has a semicolon. This walks the screens and fails on any heading or field label that
// is not in Title Case, and on any semicolon in what a person can read, so a new screen cannot slip
// past it. Text that comes from data (a repo id in a dialog title) is not checked.
// The rule (CLAUDE.md, section 4): the buttons of a drawer or a modal are at its bottom right.
const strayButtons = () =>
  Array.from(document.querySelectorAll('[role="dialog"] button, [role="alertdialog"] button'))
    .filter((b) => !(b.getAttribute('aria-label') ?? '').startsWith('Close '))
    .filter((b) => {
      const footer = b.closest('.sticky');
      return !(footer?.classList.contains('bottom-0') && footer.classList.contains('justify-end'));
    })
    .map((b) => b.textContent ?? '');
const semicolons = () => {
  const text = document.body.textContent ?? '';
  const attributes = Array.from(
    document.querySelectorAll('[aria-label], [title], [placeholder]'),
  ).flatMap((el) => ['aria-label', 'title', 'placeholder'].map((a) => el.getAttribute(a) ?? ''));
  return [text, ...attributes].filter((value) => value.includes(';'));
};
const texts = () => {
  const headings = screen.queryAllByRole('heading').map((h) => h.textContent ?? '');
  const labels = Array.from(document.querySelectorAll('label[for]'))
    // The label of a field, without a hint or an error that shares its wrapper.
    .map((l) => l.textContent ?? '');
  const legends = Array.from(document.querySelectorAll('legend')).map((l) => l.textContent ?? '');
  return { headings, labels, legends };
};
const offenders = () => {
  const { headings, labels, legends } = texts();
  return [...headings, ...labels, ...legends].filter((text) => text !== '' && !isTitleCase(text));
};

describe('the copy rules for titles, field labels and sentences', () => {
  it.each([
    ['the overview', '/'],
    ['the not-found page', '/nowhere'],
    ['the repos', '/repos'],
    ['the people', '/users'],
    ['the email settings', '/settings/email'],
    ['the GitHub connection', '/settings/github'],
    ['the scans', '/scans'],
    ['the providers', '/providers'],
    ['the system status', '/system'],
    ['the audit log', '/audit'],
    ['the settings', '/settings/platform'],
    ['the reviews', '/reviews'],
    ['one review', `/reviews/host/7/${SHA}`],
    ['who uses this', '/uses'],
    ['who uses a contract', '/uses/contract?id=host%3Acomponent%3A.%2Fui%23Button'],
    ['the brain status of a repo', '/repos/host'],
  ])('holds on %s', async (_name, path) => {
    fakeReposHub([repo({ repoId: 'host' })]);
    fakeUsersHub();
    fakeMailHub();
    fakeGitHubHub();
    fakeProvidersHub([provider({ name: 'local-ollama' })]);
    fakeSystemHub(noWorker);
    fakeAuditHub([entry()]);
    fakeSettingsHub();
    fakeReviewsHub([review()], [reviewDetail()]);
    fakeUsesHub([contract()], { 'host:component:./ui#Button': consumers() });
    fakeScansHub([scan({ repoId: 'host' })], { repo: detail(), versions: [version(1)] });
    renderApp(path);
    await screen.findAllByRole('heading');
    await new Promise((r) => setTimeout(r, 50));
    expect(offenders()).toEqual([]);
    expect(semicolons()).toEqual([]);
    expect(texts().headings.length).toBeGreaterThan(0);
  });

  it('holds in the drawers that hold the forms', async () => {
    const user = userEvent.setup();
    fakeReposHub([repo({ repoId: 'host' })]);
    fakeUsersHub();
    fakeGitHubHub(null);
    fakeProvidersHub([provider({ name: 'local-ollama' })]);
    for (const [path, button] of [
      ['/repos', 'Add repo'],
      ['/users', 'Add person'],
      ['/settings/github', 'Connect GitHub App'],
      ['/providers', 'Add provider'],
    ] as const) {
      const { unmount } = renderApp(path);
      await user.click(await screen.findByRole('button', { name: button }));
      await screen.findByRole('dialog');
      expect(offenders()).toEqual([]);
      expect(semicolons()).toEqual([]);
      expect(strayButtons()).toEqual([]);
      expect(document.querySelectorAll('[role="dialog"] button').length).toBeGreaterThan(1);
      expect(texts().labels.length).toBeGreaterThan(0);
      unmount();
    }
  });

  it('holds in the confirmation modals and the edit drawer, buttons at the bottom right', async () => {
    const user = userEvent.setup();
    fakeUsersHub([ada, makeUser({ username: 'grace@example.com' })]);
    fakeGitHubHub();
    const people = renderApp('/users');
    for (const [item, name] of [
      ['Edit', 'dialog'],
      ['Disable', 'alertdialog'],
      ['Delete', 'alertdialog'],
    ] as const) {
      await user.click(
        await screen.findByRole('button', { name: 'Actions for grace@example.com' }),
      );
      await user.click(screen.getByRole('menuitem', { name: item }));
      await screen.findByRole(name);
      expect(strayButtons()).toEqual([]);
      expect(semicolons()).toEqual([]);
      expect(document.querySelectorAll(`[role="${name}"] button`).length).toBeGreaterThan(2 - 1);
      await user.keyboard('{Escape}');
    }
    people.unmount();
    renderApp('/settings/github');
    await user.click(await screen.findByRole('button', { name: 'Remove the App' }));
    await screen.findByRole('alertdialog');
    expect(strayButtons()).toEqual([]);
  });

  it('holds on the login and the forced password pages', async () => {
    fakeHub({ signedIn: false });
    const login = renderApp('/sign-in');
    await screen.findByRole('heading', { name: 'Login' });
    expect(offenders()).toEqual([]);
    expect(semicolons()).toEqual([]);
    login.unmount();
    fakeHub({ signedIn: true, account: { mustChangePassword: true } });
    renderApp('/change-password');
    await screen.findByRole('heading', { name: 'Choose Your Own Password' });
    expect(offenders()).toEqual([]);
    expect(semicolons()).toEqual([]);
  });
});
