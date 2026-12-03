import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { components } from '../../api/schema';
import { error, meAs } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { fakeReposHub, repo } from '../../test/repos-hub';
import { renderApp } from '../../test/render-app';

type Answer = components['schemas']['RecommendedReviewPrompt'];
type Check = components['schemas']['ReviewPromptCheck'];

const TEXT =
  '<!-- cross-repo-ai-review recommended-prompt: react-hooks@1 -->\n<script>x</script> Check hooks.';
const URL_OF_FILE = 'https://github.com/acme/host/blob/main/.github/review-prompt.md';

const available: Answer = {
  repoId: 'host',
  state: 'available',
  build: {
    id: '3f2a9c10b7d4e581',
    source: 'blocks',
    text: TEXT,
    chars: TEXT.length,
    onlyGeneral: false,
    blocks: [
      {
        id: 'react-hooks',
        version: 1,
        category: 'static',
        sources: [{ url: 'https://react.dev/reference/rules', readAt: '2026-11-24' }],
      },
    ],
    leftOut: ['vue-essentials'],
    suggestedPath: '.github/review-prompt.md',
    suggestedUrl: URL_OF_FILE,
  },
};
const readable: Check = {
  repoId: 'host',
  url: URL_OF_FILE,
  state: 'readable',
  source: 'repo',
  bytes: 120,
  marker: { kind: 'recommended', blocks: [{ id: 'react-hooks', version: 1 }] },
  matchesRecommended: false,
};

function hub(
  answer: Answer | Response = available,
  check: () => Response | Check = () => readable,
) {
  const fake = fakeReposHub([repo({ repoId: 'host', recommendedPrompt: true })]);
  const checks: string[] = [];
  server.use(
    http.get('/api/v1/repos/:repoId/recommended-review-prompt', () =>
      answer instanceof Response ? answer.clone() : HttpResponse.json(answer),
    ),
    http.post('/api/v1/repos/:repoId/review-prompt/check', async ({ request }) => {
      checks.push(((await request.json()) as { url: string }).url);
      const out = check();
      return out instanceof Response ? out : HttpResponse.json(out);
    }),
  );
  return { ...fake, checks };
}

const open = async (user: ReturnType<typeof userEvent.setup>) => {
  renderApp('/repos');
  await user.click(await screen.findByRole('button', { name: 'Recommended prompt for host' }));
  return screen.findByRole('dialog', { name: 'Recommended Review Prompt for host' });
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the recommended review prompt', () => {
  it('offers the badge only to a repo that has a prompt to recommend', async () => {
    fakeReposHub([repo({ repoId: 'host', recommendedPrompt: true }), repo({ repoId: 'cart' })]);
    renderApp('/repos');
    await screen.findByRole('table', { name: 'Repos' });
    expect(screen.getAllByRole('button', { name: /Recommended prompt for/ })).toHaveLength(1);
  });

  it('shows the text as plain text, with its sources and what was left out', async () => {
    hub();
    const dialog = within(await open(userEvent.setup()));
    expect(await dialog.findByLabelText('Recommended review prompt text')).toHaveTextContent(
      '<script>x</script> Check hooks.',
    );
    expect(document.querySelector('dialog script, [role="dialog"] script')).toBeNull();
    expect(dialog.getByRole('link', { name: 'https://react.dev/reference/rules' })).toHaveAttribute(
      'target',
      '_blank',
    );
    expect(dialog.getByText(/Left out to keep it short: vue-essentials/)).toBeInTheDocument();
    expect(dialog.getByRole('note')).toHaveTextContent('Read it and change it');
    expect(dialog.getByLabelText('Address of the Prompt File')).toHaveValue(URL_OF_FILE);
  });

  it('keeps Use this prompt off until the address is checked, then saves it', async () => {
    const user = userEvent.setup();
    const fake = hub();
    const dialog = within(await open(user));
    const use = await dialog.findByRole('button', { name: 'Use this prompt' });
    expect(use).toBeDisabled();
    await user.click(dialog.getByRole('button', { name: 'Check' }));
    expect(await dialog.findByText(/The hub can read it \(120 bytes\)/)).toBeInTheDocument();
    expect(await screen.findByText('The hub can read the prompt file.')).toBeInTheDocument();
    expect(use).toBeEnabled();
    // Editing the address invalidates the check.
    await user.type(dialog.getByLabelText('Address of the Prompt File'), 'x');
    expect(use).toBeDisabled();
    await user.clear(dialog.getByLabelText('Address of the Prompt File'));
    await user.type(dialog.getByLabelText('Address of the Prompt File'), URL_OF_FILE);
    await user.click(dialog.getByRole('button', { name: 'Check' }));
    await waitFor(() => {
      expect(use).toBeEnabled();
    });
    await user.click(use);
    await waitFor(() => {
      expect(fake.calls.change).toEqual([
        { repoId: 'host', body: { reviewPromptUrl: URL_OF_FILE } },
      ]);
    });
    expect(fake.checks.at(-1)).toBe(URL_OF_FILE);
    expect(fake.calls.csrf.at(-1)).toBe('csrf-test-token');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(await screen.findByText('host now uses this review prompt.')).toBeInTheDocument();
  });

  it('says why a prompt cannot be read, and does not let it be used', async () => {
    const user = userEvent.setup();
    hub(available, () => ({
      ...readable,
      state: 'unreadable',
      reason: 'No such file on the tracked branch.',
    }));
    const dialog = within(await open(user));
    await user.click(await dialog.findByRole('button', { name: 'Check' }));
    expect(await dialog.findByText(/The hub cannot read it: No such file/)).toBeInTheDocument();
    expect(
      await screen.findByText(/The hub cannot read the prompt file: No such file/),
    ).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Use this prompt' })).toBeDisabled();
  });

  it('shows the hub refusing a check', async () => {
    const user = userEvent.setup();
    hub(available, () => error('FORBIDDEN', 'Only an admin can check.', 403));
    const dialog = within(await open(user));
    await user.click(await dialog.findByRole('button', { name: 'Check' }));
    expect((await dialog.findAllByText('Only an admin can check.')).length).toBeGreaterThan(0);
    expect(await screen.findByRole('alert')).toHaveTextContent('Only an admin can check.');
  });

  it('copies the text, and selects it when the browser refuses', async () => {
    const user = userEvent.setup();
    hub();
    const dialog = within(await open(user));
    const writeText = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('no'));
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    await user.click(await dialog.findByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledWith(TEXT);
    expect(await screen.findByText('Prompt copied.')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByText(/The text is selected/)).toBeInTheDocument();
    expect(window.getSelection()?.toString()).toContain('Check hooks.');
  });

  it('downloads the text as a Markdown file', async () => {
    const user = userEvent.setup();
    hub();
    const dialog = within(await open(user));
    const create = vi.fn(() => 'blob:x');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() }));
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    await user.click(await dialog.findByRole('button', { name: 'Download .md' }));
    expect(create).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });

  it('is read-only for a viewer', async () => {
    server.use(meAs('viewer'));
    const user = userEvent.setup();
    hub();
    const dialog = within(await open(user));
    await dialog.findByLabelText('Recommended review prompt text');
    expect(dialog.queryByRole('button', { name: 'Check' })).toBeNull();
    expect(dialog.queryByRole('button', { name: 'Use this prompt' })).toBeNull();
    expect(dialog.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
  });

  it.each([
    ['already-set', /already has a review prompt/],
    ['nothing-matched', /No reviewed criteria fit/],
    ['not-scanned', /has not been scanned/],
  ] as const)('says so when the state is %s', async (state, words) => {
    hub({ repoId: 'host', state });
    const dialog = within(await open(userEvent.setup()));
    expect(await dialog.findByText(words)).toBeInTheDocument();
  });

  it('shows an error with a retry, and closes with Escape', async () => {
    const user = userEvent.setup();
    hub(error('INTERNAL', 'The hub is down.', 500));
    const dialog = within(await open(user));
    expect(await dialog.findByText('The hub is down.')).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: /Try again/ })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
