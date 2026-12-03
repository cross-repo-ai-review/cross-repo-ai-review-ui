import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { error, meAs, signedInAdmin } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { fakeReposHub, repo } from '../../test/repos-hub';
import { renderApp } from '../../test/render-app';
import { detail, fakeScansHub, scan, version } from '../../test/scans-hub';

const SHA = 'bbbbbbb1234567890bbbbbbb1234567890bbbbbbb';
const section = async (heading: string) =>
  within((await screen.findByRole('heading', { name: heading })).closest('section') as HTMLElement);

describe('the brain status of a repo', () => {
  it('opens from the repo in the Repos table', async () => {
    const user = userEvent.setup();
    fakeReposHub([repo({ repoId: 'host' })]);
    fakeScansHub([], { repo: detail() });
    renderApp('/repos');
    await user.click(await screen.findByRole('link', { name: 'host' }));
    expect(await screen.findByRole('heading', { name: 'Brain Status' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to repos' })).toHaveAttribute('href', '/repos');
  });

  describe('the brain', () => {
    it('shows where it stands, the commit, when it was scanned and what was found, in words', async () => {
      fakeScansHub([], { repo: detail() });
      renderApp('/repos/host');
      const brain = await section('The Brain');
      expect(brain.getByText('host')).toBeInTheDocument();
      expect(brain.getByText(/Enabled, tracking main/)).toBeInTheDocument();
      expect(brain.getByText('https://github.com/acme/host.git')).toBeInTheDocument();
      expect(brain.getByText('Up to date at version 3')).toBeInTheDocument();
      expect(brain.getByText('abcdef1')).toBeInTheDocument();
      expect(brain.getByText('4 exposed, 2 consumed, 0 problems')).toBeInTheDocument();
      expect(brain.queryByText(/could not be read/)).not.toBeInTheDocument();
    });

    it('says what a repo never scanned has', async () => {
      fakeScansHub([], {
        repo: detail({
          brain: { state: 'unscanned', version: null, commitSha: null, updatedAt: null },
          scannedAt: null,
          counts: null,
          stack: null,
        }),
      });
      renderApp('/repos/host');
      const brain = await section('The Brain');
      expect(brain.getByText('Not scanned yet')).toBeInTheDocument();
      expect(brain.getByText('None yet')).toBeInTheDocument();
      expect(brain.getByText('Never')).toBeInTheDocument();
      expect(brain.getByText('Nothing yet')).toBeInTheDocument();
      expect(await screen.findByText(/Nothing detected yet/)).toBeInTheDocument();
    });

    it('says a disabled repo is disabled', async () => {
      fakeScansHub([], { repo: detail({ enabled: false }) });
      renderApp('/repos/host');
      expect((await section('The Brain')).getByText(/Disabled, tracking main/)).toBeInTheDocument();
    });
  });

  describe('the detected stack', () => {
    it('shows each package with its languages, frameworks, bundler and extractors', async () => {
      fakeScansHub([], {
        repo: detail({
          stack: {
            packages: [
              {
                path: '',
                languages: ['typescript'],
                runtimes: ['node'],
                frameworks: ['react', 'angular'],
                bundler: 'vite',
                packageManager: 'pnpm',
                extractors: ['react-components'],
              },
              {
                path: 'packages/api',
                languages: ['python'],
                runtimes: [],
                frameworks: [],
                extractors: [],
              },
            ],
            unsupported: [],
          },
        }),
      });
      renderApp('/repos/host');
      const stack = await section('Detected Stack');
      const rows = stack.getAllByRole('row').slice(1);
      expect(rows).toHaveLength(2);
      expect(within(rows[0] as HTMLElement).getByText('react, angular')).toBeInTheDocument();
      expect(within(rows[0] as HTMLElement).getByText('.')).toBeInTheDocument();
      expect(within(rows[1] as HTMLElement).getByText('packages/api')).toBeInTheDocument();
      expect(within(rows[1] as HTMLElement).getAllByText('None').length).toBeGreaterThan(3);
    });
  });

  describe('the versions', () => {
    it('lists them newest first with the commit, the time and the counts, and marks the one in use', async () => {
      fakeScansHub([], {
        repo: detail(),
        versions: [version(1), version(2), version(3, { current: true })],
      });
      renderApp('/repos/host');
      const versions = await section('Versions');
      await versions.findByText('Showing 1–3 of 3');
      const rows = versions.getAllByRole('row').slice(1);
      expect(rows.map((r) => within(r).getAllByRole('cell')[0]?.textContent)).toEqual([
        '3(in use)',
        '2',
        '1',
      ]);
      expect(versions.getByText('Showing 1–3 of 3')).toBeInTheDocument();
    });

    it('pages with the cursor the hub gave, and says how many there are', async () => {
      const user = userEvent.setup();
      const hub = fakeScansHub([], {
        repo: detail(),
        versions: Array.from({ length: 12 }, (_, n) => version(n + 1)),
      });
      renderApp('/repos/host');
      const versions = await section('Versions');
      await versions.findByText('Showing 1–12 of 12');
      await user.selectOptions(versions.getByLabelText('Rows per Page'), '10');
      expect(await versions.findByText('Showing 1–10 of 12')).toBeInTheDocument();
      await user.click(versions.getByRole('button', { name: 'Next' }));
      expect(await versions.findByText('Showing 11–12 of 12')).toBeInTheDocument();
      expect(hub.calls.versions.at(-1)).toMatchObject({ limit: '10', cursor: '10' });
    });

    it('says so when there is no version yet', async () => {
      fakeScansHub([], { repo: detail(), versions: [] });
      renderApp('/repos/host');
      expect(await screen.findByRole('heading', { name: 'No Versions Yet' })).toBeInTheDocument();
    });
  });

  describe('the recent scans', () => {
    it('shows them without a Repo column, with the errors, and a link to all of them', async () => {
      fakeScansHub([], {
        repo: detail({
          recentScans: [
            scan({
              repoId: 'host',
              sha: SHA,
              status: 'dead',
              error: { code: 'X', message: 'It broke' },
            }),
          ],
        }),
      });
      renderApp('/repos/host');
      const recent = await section('Recent Scans');
      expect(recent.queryByRole('columnheader', { name: 'Repo' })).not.toBeInTheDocument();
      expect(recent.getByText('It broke')).toBeInTheDocument();
      expect(recent.getByRole('link', { name: 'All scans of this repo' })).toHaveAttribute(
        'href',
        '/scans?q=host',
      );
    });

    it('retries one for an admin, and offers no retry to a viewer', async () => {
      const user = userEvent.setup();
      const failed = scan({ repoId: 'host', sha: SHA, status: 'dead' });
      const hub = fakeScansHub([], { repo: detail({ recentScans: [failed] }) });
      renderApp('/repos/host');
      const recent = await section('Recent Scans');
      // One action, so it is a button in the row and not a menu.
      await user.click(recent.getByRole('button', { name: /Retry, the scan of host/ }));
      expect(await screen.findByText(/queued again/)).toBeInTheDocument();
      expect(hub.calls.retry[0]).toEqual({
        repoId: 'host',
        body: { sha: SHA, type: 'full', force: true },
      });
    });

    it('has no View repo action, since the page is already that repo’s', async () => {
      const user = userEvent.setup();
      fakeScansHub([], {
        repo: detail({
          recentScans: [
            scan({ repoId: 'host', sha: SHA, status: 'dead' }),
            scan({ repoId: 'host', sha: 'c'.repeat(40), status: 'succeeded' }),
          ],
        }),
      });
      renderApp('/repos/host');
      const recent = await section('Recent Scans');
      expect(recent.queryByRole('button', { name: /View repo/i })).not.toBeInTheDocument();
      expect(recent.queryByRole('menuitem', { name: /View repo/i })).not.toBeInTheDocument();
      // A dead scan can be retried and a finished one run again, each as a button of its own.
      expect(recent.getByRole('button', { name: /Retry, the scan of host/ })).toBeVisible();
      await user.click(recent.getByRole('button', { name: /Scan again, the scan of host/ }));
      expect(await screen.findByText(/queued again/)).toBeInTheDocument();
    });

    it('has no Actions column when nothing can be done, such as for a viewer or a scan still running', async () => {
      server.use(meAs('viewer'));
      fakeScansHub([], {
        repo: detail({
          recentScans: [scan({ repoId: 'host', sha: SHA, status: 'dead' })],
        }),
      });
      renderApp('/repos/host');
      const recent = await section('Recent Scans');
      expect(recent.getByText('Failed, needs attention')).toBeInTheDocument();
      expect(recent.queryByRole('columnheader', { name: 'Actions' })).not.toBeInTheDocument();
      expect(recent.queryByRole('button')).not.toBeInTheDocument();
    });

    it('says None in the Actions column of a row that has none while another row has some', async () => {
      fakeScansHub([], {
        repo: detail({
          recentScans: [
            scan({ repoId: 'host', sha: SHA, status: 'dead' }),
            scan({ repoId: 'host', sha: 'd'.repeat(40), status: 'running' }),
          ],
        }),
      });
      renderApp('/repos/host');
      const recent = await section('Recent Scans');
      expect(recent.getByRole('columnheader', { name: 'Actions' })).toBeInTheDocument();
      const rows = recent.getAllByRole('row').slice(1);
      const actionsOf = (status: string) => {
        const row = rows.find((r) => r.textContent?.includes(status));
        const cells = within(row as HTMLElement).getAllByRole('cell');
        return cells[cells.length - 1] as HTMLElement;
      };
      expect(within(actionsOf('Running')).getByText('None')).toBeInTheDocument();
      expect(
        within(actionsOf('Failed, needs attention')).getByRole('button', { name: /Retry/ }),
      ).toBeVisible();
    });

    it('says so when no scan has run', async () => {
      fakeScansHub([], { repo: detail() });
      renderApp('/repos/host');
      expect(await screen.findByText('No scan has run for this repo yet.')).toBeInTheDocument();
    });
  });

  describe('Scan now', () => {
    it('queues a scan of the tracked branch for an admin, and says so', async () => {
      const user = userEvent.setup();
      const hub = fakeScansHub([], { repo: detail() });
      renderApp('/repos/host');
      await user.click(await screen.findByRole('button', { name: 'Scan now' }));
      expect(await screen.findByText(/Scan of host queued/)).toBeInTheDocument();
      expect(hub.calls.retry[0]).toEqual({
        repoId: 'host',
        body: { type: 'incremental', force: false },
      });
      expect(hub.calls.csrf).toEqual([signedInAdmin.csrfToken]);
    });

    it.each(['viewer', 'auditor'] as const)('is not offered to a %s', async (role) => {
      server.use(meAs(role));
      fakeScansHub([], { repo: detail() });
      renderApp('/repos/host');
      await section('The Brain');
      expect(screen.queryByRole('button', { name: 'Scan now' })).not.toBeInTheDocument();
    });

    it('is not offered for a repo that is disabled', async () => {
      fakeScansHub([], { repo: detail({ enabled: false }) });
      renderApp('/repos/host');
      await section('The Brain');
      expect(screen.queryByRole('button', { name: 'Scan now' })).not.toBeInTheDocument();
    });
  });

  describe('when it cannot be shown', () => {
    it('says the repo is not registered, with the hub reason, and offers the way back', async () => {
      fakeScansHub([], { repo: null });
      renderApp('/repos/ghost');
      expect(
        await screen.findByRole('heading', { name: 'Could Not Load the Repo' }),
      ).toBeInTheDocument();
      expect(screen.getByText('No repo ghost is registered')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Back to repos' })).toBeInTheDocument();
    });

    it('tries again after a server error', async () => {
      const user = userEvent.setup();
      server.use(
        http.get('/api/v1/repos/:repoId', () => error('INTERNAL', 'Database is down', 500)),
      );
      renderApp('/repos/host');
      expect(await screen.findByText('Database is down')).toBeInTheDocument();
      fakeScansHub([], { repo: detail() });
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await screen.findByRole('heading', { name: 'The Brain' })).toBeInTheDocument();
    });
  });

  describe('the parts that are not scanned', () => {
    it('lists each technology no extractor reads, in words, with what it means and what it is called in the hub', async () => {
      fakeScansHub([], {
        repo: detail({
          stack: {
            ...detail().stack!,
            unsupported: ['deployment-config', 'go', 'cobol'],
          },
        }),
      });
      renderApp('/repos/host');
      const parts = await section('Parts Not Scanned');
      expect(
        parts.getByText(/detected in the repo but no extractor reads them yet/),
      ).toBeInTheDocument();
      expect(parts.getByText('Deployment Configuration')).toBeInTheDocument();
      expect(
        parts.getByText(/Dockerfiles, Compose files, Kubernetes manifests and CI pipelines/),
      ).toBeInTheDocument();
      expect(parts.getByText('deployment-config')).toBeInTheDocument();
      expect(parts.getByText('Go')).toBeInTheDocument();
      // One the screen does not know is shown as the hub names it, with no made-up explanation.
      expect(parts.getByText('cobol')).toBeInTheDocument();
      expect(parts.getAllByRole('listitem')).toHaveLength(3);
    });

    it('says everything is read when nothing is unsupported, and says it is not a failure when something is', async () => {
      fakeScansHub([], { repo: detail({ stack: { ...detail().stack!, unsupported: [] } }) });
      const first = renderApp('/repos/host');
      expect(
        await (
          await section('Parts Not Scanned')
        ).findByText('Everything detected in this repo is read by an extractor.'),
      ).toBeInTheDocument();
      first.unmount();
      fakeScansHub([], { repo: detail() });
      renderApp('/repos/host');
      expect(
        (await section('Parts Not Scanned')).getByText(/This is not a failure of the scan/),
      ).toBeInTheDocument();
    });

    it('shows the section for a repo that was never scanned, with nothing in it', async () => {
      fakeScansHub([], { repo: detail({ stack: null, counts: null }) });
      renderApp('/repos/host');
      expect(
        (await section('Parts Not Scanned')).getByText(
          'Everything detected in this repo is read by an extractor.',
        ),
      ).toBeInTheDocument();
    });
  });

  describe('the files that could not be read', () => {
    const problems = [
      { path: 'src/b.ts', message: 'Unexpected token at line 3' },
      { path: 'src/a.ts', message: 'Unknown syntax: decorators' },
      { path: 'lib/c.js', message: 'Unexpected end of file' },
    ];
    const withProblems = (extra: Record<string, unknown> = {}) =>
      fakeScansHub([], {
        repo: detail({ counts: { exposes: 4, consumes: 2, problems: 3 } }),
        problems,
        ...extra,
      });
    const files = async () =>
      within(await screen.findByRole('table', { name: 'Files that could not be read' }))
        .getAllByRole('row')
        .slice(1)
        .map((r) => within(r).getAllByRole('cell')[0]?.textContent ?? '');

    it('says every file was read when there are no problems, and never asks the hub for any', async () => {
      const hub = fakeScansHub([], { repo: detail() });
      renderApp('/repos/host');
      expect(
        (await section('Files That Could Not Be Read')).getByText(
          'The latest scan read every file it was given.',
        ),
      ).toBeInTheDocument();
      expect(hub.calls.problems).toEqual([]);
    });

    it('lists the files with why, by path first, and says what it means', async () => {
      const hub = withProblems();
      renderApp('/repos/host');
      const list = await section('Files That Could Not Be Read');
      expect(list.getByText(/counts as not fully read/)).toBeInTheDocument();
      expect(await files()).toEqual(['lib/c.js', 'src/a.ts', 'src/b.ts']);
      expect(hub.calls.problems[0]).toEqual({ limit: '20', sort: 'path', order: 'asc' });
      expect(screen.getByText('Unknown syntax: decorators')).toBeInTheDocument();
      expect(screen.getByText('Showing 1–3 of 3')).toBeInTheDocument();
    });

    it('searches the path and the message, in the hub', async () => {
      const user = userEvent.setup();
      const hub = withProblems();
      renderApp('/repos/host');
      await files();
      await user.type(screen.getByRole('searchbox', { name: 'Search Problems' }), ' unexpected ');
      expect(await screen.findByText('Showing 1–2 of 2')).toBeInTheDocument();
      expect(hub.calls.problems.at(-1)).toMatchObject({ q: 'unexpected' });
      expect(await files()).toEqual(['lib/c.js', 'src/b.ts']);
    });

    it('says so when nothing matches the search', async () => {
      const user = userEvent.setup();
      withProblems();
      renderApp('/repos/host');
      await files();
      await user.type(screen.getByRole('searchbox', { name: 'Search Problems' }), 'zzz');
      expect(await screen.findByRole('heading', { name: 'No Problems Match' })).toBeInTheDocument();
    });

    it('sorts by why, and flips on a second press', async () => {
      const user = userEvent.setup();
      const hub = withProblems();
      renderApp('/repos/host');
      await files();
      await user.click(screen.getByRole('button', { name: 'Why' }));
      await waitFor(() => {
        expect(hub.calls.problems.at(-1)).toMatchObject({ sort: 'message', order: 'asc' });
      });
      await user.click(screen.getByRole('button', { name: 'Why' }));
      await waitFor(() => {
        expect(hub.calls.problems.at(-1)).toMatchObject({ sort: 'message', order: 'desc' });
      });
    });

    it('goes to the next page with the cursor the hub gave', async () => {
      const user = userEvent.setup();
      const many = Array.from({ length: 25 }, (_, i) => ({
        path: `src/f${String(i).padStart(2, '0')}.ts`,
        message: 'Unexpected token',
      }));
      const hub = fakeScansHub([], {
        repo: detail({ counts: { exposes: 4, consumes: 2, problems: 25 } }),
        problems: many,
      });
      renderApp('/repos/host');
      expect(await screen.findByText('Showing 1–20 of 25')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Next' }));
      expect(await screen.findByText('Showing 21–25 of 25')).toBeInTheDocument();
      expect(hub.calls.problems.at(-1)).toMatchObject({ cursor: '20' });
    });

    it("shows the hub's reason when the list cannot be read, and tries again", async () => {
      const user = userEvent.setup();
      withProblems();
      server.use(
        http.get(
          '/api/v1/repos/:repoId/problems',
          () => error('INTERNAL', 'Database is down', 500),
          {
            once: true,
          },
        ),
      );
      renderApp('/repos/host');
      expect(await screen.findByText('Database is down')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await files()).toEqual(['lib/c.js', 'src/a.ts', 'src/b.ts']);
    });
  });

  describe('live updates', () => {
    it('shows a loader next to a running scan, and updates the scan and the brain by itself when it finishes', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const running = scan({ repoId: 'host', sha: SHA, status: 'running' });
        let current = detail({
          brain: { state: 'updating', version: 2, commitSha: 'aaaaaaa', updatedAt: null },
          recentScans: [running],
        });
        fakeScansHub([], { repo: detail() });
        let reads = 0;
        server.use(
          http.get('/api/v1/repos/:repoId', () => {
            reads += 1;
            return HttpResponse.json(current);
          }),
        );
        renderApp('/repos/host');
        const recent = await section('Recent Scans');
        expect(recent.getByText('Running')).toBeInTheDocument();
        expect(recent.getByTestId('spinner')).toBeInTheDocument();
        const before = reads;
        current = detail({
          recentScans: [{ ...running, status: 'succeeded' }],
        });
        await vi.advanceTimersByTimeAsync(3_500);
        await waitFor(async () => {
          const done = await section('Recent Scans');
          expect(done.getByText('Succeeded')).toBeInTheDocument();
          expect(done.queryByTestId('spinner')).not.toBeInTheDocument();
        });
        const after = reads;
        expect(after).toBeGreaterThan(before);
        // Nothing waits or runs now, so it stops asking.
        await vi.advanceTimersByTimeAsync(5_000);
        const settled = reads;
        await vi.advanceTimersByTimeAsync(10_000);
        expect(reads).toBe(settled);
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
