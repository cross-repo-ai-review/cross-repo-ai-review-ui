import type { Page } from '@playwright/test';
import type { components } from '../src/api/schema';
import {
  analytics,
  auditEntry,
  consumers,
  contract,
  me,
  provider,
  repoDetail,
  repoSummary,
  review,
  reviewDetail,
  platformSettings,
  promptCheck,
  recommendedPrompt,
  repoConfig,
  scan,
  system,
  user,
} from './fixtures';

type S = components['schemas'];

export interface MockHub {
  signedIn: boolean;
  repos: S['RepoSummary'][];
  /** What the screens sent to change something: the path and the CSRF header. */
  changes: { method: string; path: string; csrf: string | undefined; body: unknown }[];
  /** Calls no mock answers. A flow that reaches one has found a screen asking for more than the test knows. */
  unmocked: string[];
  /** The settings the mock hub holds, changed by what the screens send. */
  settings: S['PlatformSettings'];
}

const version: S['BrainVersionSummary'] = {
  version: 3,
  commitSha: 'abcdef1234567890',
  scannedAt: '2026-11-10T10:00:00.000Z',
  current: true,
  counts: { exposes: 4, consumes: 2, problems: 0 },
  extractorVersions: { react: '1.2.0' },
  parserVersions: { typescript: '6.0.3' },
};

const page = <T>(items: T[]) => ({ items, nextCursor: null, total: items.length });

/**
 * Stands in for the hub in the browser, so a flow runs with no hub, no database and no GitHub. It
 * answers what the screens ask for, remembers a repo that is added, and records every change with
 * its CSRF header.
 */
export async function mockHub(
  browserPage: Page,
  options: { signedIn?: boolean; email?: 'tested' | 'none' } = {},
) {
  const hub: MockHub = {
    signedIn: options.signedIn ?? true,
    repos: [repoSummary('host'), repoSummary('cart')],
    changes: [],
    unmocked: [],
    settings: platformSettings(),
  };

  await browserPage.route(
    (url) => url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/'),
    async (route) => {
      const request = route.request();
      const { pathname } = new URL(request.url());
      const method = request.method();
      const json = (body: unknown, status = 200) =>
        route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      const refuse = (code: string, message: string, status: number) =>
        json({ error: { code, message, requestId: 'e2e' } }, status);

      if (method !== 'GET') {
        hub.changes.push({
          method,
          path: pathname,
          csrf: request.headers()['x-csrf-token'],
          body: request.postDataJSON() as unknown,
        });
      }

      if (method === 'GET' && pathname === '/api/v1/me')
        return hub.signedIn ? json(me) : refuse('UNAUTHENTICATED', 'Log in first', 401);
      if (method === 'POST' && pathname === '/auth/sign-in') {
        hub.signedIn = true;
        return json(me);
      }
      if (method === 'POST' && pathname === '/auth/sign-out') {
        hub.signedIn = false;
        return route.fulfill({ status: 204 });
      }
      if (pathname === '/api/v1/settings/platform') {
        if (method === 'GET') return json(hub.settings);
        const { changes } = request.postDataJSON() as { changes: Record<string, unknown> };
        for (const s of hub.settings.groups.flatMap((g) => g.settings)) {
          if (!(s.key in changes)) continue;
          const next = changes[s.key];
          s.value = (next === null ? s.default : next) as typeof s.value;
          s.source = next === null ? 'default' : 'custom';
        }
        return json(hub.settings);
      }
      if (method === 'GET' && /^\/api\/v1\/repos\/[^/]+\/recommended-review-prompt$/.test(pathname))
        return json(recommendedPrompt);
      if (method === 'POST' && /^\/api\/v1\/repos\/[^/]+\/review-prompt\/check$/.test(pathname))
        return json(promptCheck);
      // No repo has a notice channel yet: the hub answers 404 until an admin sets one.
      if (method === 'GET' && /^\/api\/v1\/repos\/[^/]+\/notice-channel$/.test(pathname))
        return json(
          {
            error: {
              code: 'NOTICE_CHANNEL_NOT_FOUND',
              message: 'This repo has no notice channel',
              requestId: 'e2e',
            },
          },
          404,
        );
      const config = /^\/api\/v1\/repos\/([^/]+)\/config$/.exec(pathname);
      if (config !== null && method === 'GET') return json(repoConfig(config[1] ?? ''));
      if (method === 'GET' && pathname === '/api/v1/system/status') return json(system);
      if (pathname === '/api/v1/repos') {
        if (method === 'GET') {
          const wanted = new URL(request.url()).searchParams.get('deleted') === 'true';
          return json(page(hub.repos.filter((r) => (r.deletedAt !== null) === wanted)));
        }
        const body = request.postDataJSON() as { repoId: string };
        hub.repos.push(repoSummary(body.repoId));
        return json(repoSummary(body.repoId), 201);
      }
      const lifecycle = /^\/api\/v1\/repos\/([^/]+)(\/restore|\/purge)?$/.exec(pathname);
      if (lifecycle !== null && (method === 'DELETE' || method === 'POST')) {
        const [, id = '', step] = lifecycle;
        const found = hub.repos.find((r) => r.repoId === id);
        if (found !== undefined && !(method === 'POST' && step === undefined)) {
          if (step === '/purge') {
            hub.repos.splice(hub.repos.indexOf(found), 1);
            return route.fulfill({ status: 204 });
          }
          found.deletedAt = step === '/restore' ? null : '2026-11-12T10:00:00.000Z';
          found.purgeAt = step === '/restore' ? null : '2026-11-27T10:00:00.000Z';
          return json(found);
        }
      }
      if (method === 'GET' && /^\/api\/v1\/repos\/[^/]+\/deletion-preview$/.test(pathname))
        return json({
          repoId: 'host',
          usedBy: [{ repoId: 'cart', contracts: 2 }],
          uses: [],
          openReviews: 1,
          queuedScans: 0,
          runningScans: 0,
          keepDays: 15,
        });
      if (method === 'GET' && /^\/api\/v1\/repos\/[^/]+\/problems$/.test(pathname))
        return json({
          version: 3,
          items: [
            { path: 'src/legacy/widget.tsx', message: 'Unexpected token at line 12' },
            { path: 'src/legacy/theme.ts', message: 'Unknown syntax: decorators' },
          ],
          nextCursor: null,
          total: 2,
        });
      const changed = /^\/api\/v1\/repos\/([^/]+)$/.exec(pathname);
      if (method === 'PATCH' && changed !== null) {
        const found = hub.repos.find((r) => r.repoId === changed[1]);
        if (found === undefined) return refuse('REPO_NOT_FOUND', 'No such repo', 404);
        const body = request.postDataJSON() as { reviewPromptUrl?: string | null };
        if (body.reviewPromptUrl !== undefined) {
          found.reviewPromptUrl = body.reviewPromptUrl;
          found.recommendedPrompt = body.reviewPromptUrl === null;
        }
        return json(found);
      }
      const repoPath = /^\/api\/v1\/repos\/([^/]+)(\/versions)?$/.exec(pathname);
      if (method === 'GET' && repoPath !== null) {
        const [, id = '', versions] = repoPath;
        return versions === undefined ? json(repoDetail(id)) : json(page([version]));
      }
      if (method === 'GET' && pathname === '/api/v1/scans')
        return json(
          page([
            scan(),
            scan({
              repoId: 'cart',
              sha: 'b'.repeat(40),
              status: 'dead',
              attempts: 3,
              error: { code: 'GIT_CLONE_FAILED', message: 'Could not clone the repo' },
            }),
            scan({ repoId: 'catalog', sha: 'c'.repeat(40), status: 'running' }),
          ]),
        );
      if (method === 'GET' && pathname === '/api/v1/analytics') return json(analytics);
      if (method === 'GET' && pathname === '/api/v1/reviews') return json(page([review]));
      if (method === 'POST' && /^\/api\/v1\/reviews\/.+\/rerun$/.test(pathname))
        return json(
          {
            repo: reviewDetail.repo,
            pr: reviewDetail.pr,
            headSha: reviewDetail.headSha,
            status: 'pending',
            reruns: 1,
          },
          202,
        );
      if (method === 'GET' && pathname.startsWith('/api/v1/reviews/')) return json(reviewDetail);
      if (method === 'GET' && pathname === '/api/v1/contracts') return json(page([contract]));
      if (method === 'GET' && pathname === '/api/v1/consumers') return json(consumers);
      if (method === 'GET' && pathname === '/api/v1/audit') return json(page([auditEntry]));
      if (method === 'GET' && pathname === '/api/v1/users') return json(page([user]));
      if (method === 'GET' && pathname === '/api/v1/providers') return json(page([provider]));
      if (method === 'GET' && pathname === '/api/v1/provider-roles')
        return json({ reasoning: 'local-ollama', summary: null, extraction: null, fallback: null });
      if (method === 'GET' && pathname === '/api/v1/settings/github-app')
        return json({
          appId: 4242,
          fingerprint: 'SHA256:abcd',
          hasWebhookSecret: true,
          updatedAt: '2026-11-10T10:00:00.000Z',
          updatedBy: 'ada@example.com',
        });
      if (method === 'GET' && pathname === '/api/v1/settings/email' && options.email === 'none')
        return refuse('EMAIL_NOT_CONFIGURED', 'No email settings are saved', 404);
      if (method === 'GET' && pathname === '/api/v1/settings/email')
        return json({
          transport: 'smtp',
          host: 'smtp.example.com',
          port: 587,
          security: 'starttls',
          username: 'mailer',
          fromAddress: 'review@example.com',
          hasPassword: true,
          hasSecret: false,
          lastTest: {
            ok: true,
            by: 'user:ada@example.com',
            at: '2026-11-10T10:30:00.000Z',
            to: 'ada@example.com',
          },
          updatedAt: '2026-11-10T10:00:00.000Z',
          updatedBy: 'user:ada@example.com',
        });

      hub.unmocked.push(`${method} ${pathname}`);
      return refuse('E2E_UNMOCKED', `The e2e hub does not answer ${method} ${pathname}`, 404);
    },
  );
  return hub;
}
