import type { Page } from '@playwright/test';
import { expect, test } from './test';
import { expectAccessible } from './accessible';
import { mockHub } from './hub';
import { review } from './fixtures';

// The main flows of an admin (CLAUDE.md, UI tests): log in, add a repo, view a review. Each runs at
// a phone and a desktop width (see playwright.config.ts) and ends with the accessibility check.

const heading = (page: Page, name: string) => page.getByRole('heading', { name, level: 1 });

test.describe('the main flows', () => {
  test('log in, land on the overview, log out', async ({ page }) => {
    const hub = await mockHub(page, { signedIn: false });
    await page.goto('/');
    await expect(page).toHaveURL(/\/sign-in/);
    await expect(
      heading(page, 'Login').or(page.getByRole('heading', { name: 'Cross-Repo AI Review' })),
    ).toBeVisible();
    await expectAccessible(page, 'the login page');

    await page.getByLabel('Username').fill('ada@example.com');
    await page.getByLabel('Password').fill('a-long-password');
    await page.getByRole('button', { name: 'Login' }).click();
    await expect(heading(page, 'Overview')).toBeVisible();
    await expectAccessible(page, 'the overview');
    expect(hub.unmocked).toEqual([]);
  });

  test('read the recommended review prompt, check its address, and close with Escape', async ({
    page,
  }) => {
    const hub = await mockHub(page);
    const [host] = hub.repos;
    if (host === undefined) throw new Error('No repo in the fixtures');
    host.recommendedPrompt = true;
    await page.goto('/repos');
    const open = page.getByRole('button', { name: 'Recommended prompt for host' });
    await open.click();
    const dialog = page.getByRole('dialog', { name: 'Recommended Review Prompt for host' });
    await expect(dialog.getByLabel('Recommended review prompt text')).toContainText('hooks');
    await expectAccessible(page, 'the recommended prompt modal');
    await dialog.getByRole('button', { name: 'Check' }).click();
    await expect(dialog.getByRole('status')).toContainText('The hub can read it');
    await expect(dialog.getByRole('button', { name: 'Use this prompt' })).toBeEnabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
  });

  test('a toast shown over a dialog never covers one of its buttons', async ({ page }) => {
    const hub = await mockHub(page);
    const [host] = hub.repos;
    if (host === undefined) throw new Error('No repo in the fixtures');
    host.recommendedPrompt = true;
    await page.goto('/repos');
    await page.getByRole('button', { name: 'Recommended prompt for host' }).click();
    const dialog = page.getByRole('dialog', { name: 'Recommended Review Prompt for host' });
    await dialog.getByRole('button', { name: 'Check' }).click();
    const toast = page.getByRole('status').filter({ hasText: 'The hub can read the prompt file.' });
    await expect(toast).toBeVisible();
    const covered = await page.evaluate(() => {
      const t = Array.from(document.querySelectorAll('[role="status"]')).find((n) =>
        n.textContent?.includes('The hub can read the prompt file.'),
      );
      const a = t?.getBoundingClientRect();
      if (a === undefined) return ['no toast'];
      return Array.from(document.querySelectorAll('[role="dialog"] button'))
        .filter((b) => {
          const r = b.getBoundingClientRect();
          return (
            r.width > 0 &&
            r.left < a.right &&
            r.right > a.left &&
            r.top < a.bottom &&
            r.bottom > a.top
          );
        })
        .map((b) => b.textContent ?? '');
    });
    expect(covered).toEqual([]);
    // And the main action can be pressed while the toast is still there.
    await dialog.getByRole('button', { name: 'Use this prompt' }).click();
    await expect(dialog).toBeHidden();
  });

  test('add a repo from the drawer, with the CSRF token, and see it in the table', async ({
    page,
  }) => {
    const hub = await mockHub(page);
    await page.goto('/repos');
    await expect(page.getByRole('table', { name: 'Repos' })).toBeVisible();
    await page.getByRole('button', { name: 'Add repo' }).click();

    const drawer = page.getByRole('dialog', { name: 'Add Repo' });
    await expect(drawer).toBeVisible();
    await expectAccessible(page, 'the Add Repo drawer');
    await drawer.getByLabel('Repo Id').fill('catalog');
    await drawer.getByLabel('Clone URL').fill('https://github.com/acme/catalog.git');
    await drawer.getByLabel('Tracked Branch').fill('main');
    await drawer.getByLabel('No, skip the repo review for now').check();
    await drawer.getByRole('button', { name: 'Add repo', exact: true }).click();

    await expect(page.getByText(/Added catalog\./)).toBeVisible();
    await expect(page.getByRole('link', { name: 'catalog' })).toBeVisible();
    expect(hub.changes.filter((c) => c.method === 'POST').map((c) => [c.path, c.csrf])).toEqual([
      ['/api/v1/repos', 'csrf-e2e'],
    ]);
    expect(hub.unmocked).toEqual([]);
  });

  test('delete a repo after seeing what depends on it, find it under Deleted Repos and restore it', async ({
    page,
  }) => {
    const hub = await mockHub(page);
    await page.goto('/repos');
    // With the keyboard: a tap on a phone finds the button already in view, while a script's click
    // scrolls the table sideways to reach it, which closes the menu.
    await page.getByRole('button', { name: 'Actions for host' }).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('End');
    await expect(page.getByRole('menuitem', { name: 'Delete' })).toBeFocused();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('alertdialog', { name: 'Delete host' });
    await expect(dialog.getByText(/1 repo uses what host provides/)).toBeVisible();
    await expectAccessible(page, 'the delete confirmation');
    await dialog.getByRole('button', { name: 'Yes, delete' }).click();
    await expect(page.getByText(/host was deleted/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'host' })).toBeHidden();

    await page.getByRole('button', { name: 'Deleted Repos' }).click();
    const table = page.getByRole('table', { name: 'Deleted repos' });
    await expect(table).toBeVisible();
    await expectAccessible(page, 'the deleted repos');
    await page.getByRole('button', { name: 'Actions for host' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitem', { name: 'Restore' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByText(/host is back/)).toBeVisible();
    expect(
      hub.changes.filter((c) => c.method !== 'GET').map((c) => [c.method, c.path, c.csrf]),
    ).toEqual([
      ['DELETE', '/api/v1/repos/host', 'csrf-e2e'],
      ['POST', '/api/v1/repos/host/restore', 'csrf-e2e'],
    ]);
    expect(hub.unmocked).toEqual([]);
  });

  test('open a row Actions menu, with the keyboard, and close it', async ({ page }) => {
    const hub = await mockHub(page);
    await page.goto('/repos');
    await expect(page.getByRole('table', { name: 'Repos' })).toBeVisible();
    const actions = page.getByRole('button', { name: 'Actions for host' });
    await actions.focus();
    await page.keyboard.press('Enter');
    const menu = page.getByRole('menu', { name: 'Actions for host' });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem').first()).toBeFocused();
    await expectAccessible(page, 'an open Actions menu');
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(actions).toBeFocused();
    expect(hub.unmocked).toEqual([]);
  });

  test('open Settings from the menu and move along its pills, GitHub, Email, System, Platform, People', async ({
    page,
  }) => {
    const hub = await mockHub(page);
    await page.goto('/');
    await expect(heading(page, 'Overview')).toBeVisible();
    // On a phone the menu is a drawer that the hamburger opens, and it closes after each choice, so
    // the checks of the menu itself are for the desktop sidebar (the unit tests cover both).
    const open = page.getByRole('button', { name: 'Open navigation' });
    const phone = await open.isVisible();
    if (phone) await open.click();
    const menu = page.getByRole('navigation', { name: 'Main' });
    const entries = await menu.getByRole('link').allTextContents();
    // Settings is the last entry of the menu, and the screens it holds are not in the menu.
    expect(entries.at(-1)).toBe('Settings');
    for (const gone of ['GitHub', 'Email', 'System', 'People']) expect(entries).not.toContain(gone);

    await menu.getByRole('link', { name: 'Settings' }).click();
    await expect(heading(page, 'GitHub Connection')).toBeVisible();
    const pills = page.getByRole('navigation', { name: 'Settings' });
    expect(await pills.getByRole('link').allTextContents()).toEqual([
      'GitHub',
      'Email',
      'System',
      'Platform',
      'People',
    ]);
    for (const [pill, title] of [
      ['Email', 'Email Settings'],
      ['System', 'System Status'],
      ['Platform', 'Platform Settings'],
      ['People', 'People'],
    ] as const) {
      await pills.getByRole('link', { name: pill }).click();
      await expect(heading(page, title)).toBeVisible();
      await expect(pills.getByRole('link', { name: pill })).toHaveAttribute('aria-current', 'page');
      if (!phone)
        await expect(menu.getByRole('link', { name: 'Settings' })).toHaveAttribute(
          'aria-current',
          'page',
        );
    }
    await expectAccessible(page, 'the Settings pills');
    expect(hub.unmocked).toEqual([]);
  });

  test('change a setting, with the CSRF token, and put it back to its default', async ({
    page,
  }) => {
    const hub = await mockHub(page);
    await page.goto('/settings/platform');
    await expect(heading(page, 'Platform Settings')).toBeVisible();
    const input = page.getByRole('textbox', { name: 'Scans at Once per Worker' });
    await expect(input).toHaveValue('2');
    const save = page.getByRole('button', { name: 'Save Changes' }).first();
    await expect(save).toBeDisabled();
    await input.fill('6');
    await expect(save).toBeEnabled();
    await save.click();
    await expect(page.getByText('Saved 1 setting in Scanning. It applies at once.')).toBeVisible();
    await expect(input).toHaveValue('6');
    await expectAccessible(page, 'the settings after a change');

    await page.getByRole('button', { name: /Reset to Default, Scans at Once per Worker/ }).click();
    await expect(
      page.getByText('Scans at Once per Worker is back to its default, 2. It applies at once.'),
    ).toBeVisible();
    await expect(input).toHaveValue('2');
    expect(hub.changes.map((c) => [c.method, c.path, c.csrf, c.body])).toEqual([
      ['PATCH', '/api/v1/settings/platform', 'csrf-e2e', { changes: { 'scan.concurrency': 6 } }],
      ['PATCH', '/api/v1/settings/platform', 'csrf-e2e', { changes: { 'scan.concurrency': null } }],
    ]);
    expect(hub.unmocked).toEqual([]);
  });

  test('open the places that use a contract: an accordion that opens, closes and pages', async ({
    page,
  }) => {
    const hub = await mockHub(page);
    await page.goto('/uses/contract?id=host%3Acomponent%3A.%2Fui%23Button');
    await page.getByRole('button', { name: /View Places, cart/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Places That Use It' });
    await expect(dialog).toBeVisible();

    // Every place starts open, and the list is paged at ten.
    const long = dialog.getByRole('button', { name: /CheckoutSummary\.jsx/ });
    await expect(long).toHaveAttribute('aria-expanded', 'true');
    await expect(dialog.getByText('Showing 1–10 of 13')).toBeVisible();
    await expectAccessible(page, 'the places dialog');

    // A path too long for the line: who found it is on the next line and still on the right.
    const path = long.locator('code');
    const foundBy = long.getByText('Found by react@1.0.0, js-modules@1.3.0');
    const [p, f, b] = await Promise.all([
      path.boundingBox(),
      foundBy.boundingBox(),
      long.boundingBox(),
    ]);
    if (p === null || f === null || b === null) throw new Error('the title has no box');
    expect(f.y).toBeGreaterThanOrEqual(p.y + p.height - 1);
    expect(f.x + f.width).toBeGreaterThan(b.x + b.width - 40);
    expect(f.x + f.width).toBeLessThanOrEqual(b.x + b.width);
    // Expand all and Collapse all are on the right of the dialog, at a phone width too, where they
    // wrap below the summary.
    const collapse = await dialog.getByRole('button', { name: 'Collapse all' }).boundingBox();
    const expand = await dialog.getByRole('button', { name: 'Expand all' }).boundingBox();
    const dialogBox = await dialog.boundingBox();
    if (collapse === null || expand === null || dialogBox === null) throw new Error('no box');
    expect(collapse.x + collapse.width).toBeGreaterThan(dialogBox.x + dialogBox.width - 40);
    expect(expand.x).toBeGreaterThan(dialogBox.x + dialogBox.width / 2 - 140);
    // Nothing in the title reaches past the dialog.
    const box = await dialog.boundingBox();
    if (box === null) throw new Error('the dialog has no box');
    expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width);

    await dialog.getByRole('button', { name: 'Collapse all' }).click();
    await expect(long).toHaveAttribute('aria-expanded', 'false');
    await expect(dialog.getByRole('button', { name: 'Collapse all' })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect(dialog.getByText('Showing 11–13 of 13')).toBeVisible();
    await dialog.getByRole('button', { name: 'Expand all' }).click();
    await expect(dialog.getByRole('button', { name: /Page12\.jsx/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expectAccessible(page, 'the places dialog, second page');
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(dialog).toBeHidden();
    expect(hub.unmocked).toEqual([]);
  });

  test('open a review from the list and read its finding', async ({ page }) => {
    const hub = await mockHub(page);
    await page.goto('/reviews');
    await expect(page.getByRole('table', { name: 'Reviews' })).toBeVisible();
    await page.getByRole('link', { name: `#${String(review.pr)}` }).click();

    await expect(heading(page, 'Review')).toBeVisible();
    await expect(page.getByText('Card was removed')).toBeVisible();
    await expect(page.getByText('cart/src/App.jsx:3')).toBeVisible();
    await page.getByRole('button', { name: 'Re-run review' }).click();
    await expect(page.getByText(/is queued again/)).toBeVisible();
    await expectAccessible(page, 'a review');
    expect(hub.unmocked).toEqual([]);
  });
});

// Every screen, at both widths: the same two checks on each.
const screens: [string, string, string][] = [
  ['the overview', '/', 'Overview'],
  ['the repos', '/repos', 'Repos'],
  ['a repo', '/repos/host', 'Brain Status'],
  ['the config of a repo', '/repos/host/config', 'Repo Config'],
  ['the scans', '/scans', 'Scans'],
  ['the reviews', '/reviews', 'Reviews'],
  ['who uses this', '/uses', 'Who Uses This'],
  [
    'who uses a contract',
    '/uses/contract?id=host%3Acomponent%3A.%2Fui%23Button',
    'Who Uses This Contract',
  ],
  ['the AI providers', '/providers', 'AI Providers'],
  ['the analytics', '/analytics', 'Analytics'],
  ['the people', '/users', 'People'],
  ['the GitHub connection', '/settings/github', 'GitHub Connection'],
  ['the email settings', '/settings/email', 'Email Settings'],
  ['the audit log', '/audit', 'Audit Log'],
  ['the platform settings', '/settings/platform', 'Platform Settings'],
  ['the system status', '/system', 'System Status'],
];

for (const theme of ['light', 'dark'] as const) {
  test.describe(`every screen is accessible and fits the width, in the ${theme} theme`, () => {
    test.use({ colorScheme: theme });
    for (const [name, path, title] of screens) {
      test(name, async ({ page }) => {
        const hub = await mockHub(page);
        await page.goto(path);
        await expect(heading(page, title)).toBeVisible();
        // Wait for the data, not only the title, so the check sees the table or the cards.
        await expect(page.getByText(/Loading|Checking/)).toHaveCount(0);
        await expectAccessible(page, `${name} (${theme})`);
        expect(hub.unmocked).toEqual([]);
      });
    }
  });
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`the SMTP config drawer is accessible and fits the width, in the ${theme} theme`, () => {
    test.use({ colorScheme: theme });
    for (const signIn of ['microsoft', 'google-refresh-token', 'google-service-account'] as const) {
      test(`with the ${signIn} sign-in`, async ({ page }) => {
        const hub = await mockHub(page);
        await page.goto('/settings/email');
        await page.getByRole('button', { name: 'Modify settings' }).click();
        const drawer = page.getByRole('dialog', { name: 'Modify SMTP Config' });
        await expect(drawer).toBeVisible();
        await drawer.getByLabel(/^Sign-in/i).selectOption(signIn);
        await expect(drawer.getByRole('note').first()).toBeVisible();
        await expectAccessible(page, `the SMTP config drawer, ${signIn} (${theme})`);
        expect(hub.unmocked).toEqual([]);
      });
    }
  });
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`the People screen without working email is accessible and fits the width, in the ${theme} theme`, () => {
    test.use({ colorScheme: theme });
    test('warns and keeps Add person off', async ({ page }) => {
      const hub = await mockHub(page, { email: 'none' });
      await page.goto('/users');
      await expect(heading(page, 'People')).toBeVisible();
      await expect(page.getByRole('note')).toContainText('Email is not set up.');
      await expect(page.getByRole('button', { name: 'Add person' })).toBeDisabled();
      await expectAccessible(page, `the People screen without email (${theme})`);
      expect(hub.unmocked).toEqual([]);
    });
  });
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`the recommended prompt modal is accessible and fits the width, in the ${theme} theme`, () => {
    test.use({ colorScheme: theme });
    test('shows the prompt, its sources and the checked address', async ({ page }) => {
      const hub = await mockHub(page);
      const [host] = hub.repos;
      if (host === undefined) throw new Error('No repo in the fixtures');
      host.recommendedPrompt = true;
      await page.goto('/repos');
      await page.getByRole('button', { name: 'Recommended prompt for host' }).click();
      const dialog = page.getByRole('dialog', { name: 'Recommended Review Prompt for host' });
      await dialog.getByRole('button', { name: 'Check' }).click();
      await expect(dialog.getByRole('status')).toBeVisible();
      await expectAccessible(page, `the recommended prompt modal (${theme})`);
      expect(hub.unmocked).toEqual([]);
    });
  });
}
