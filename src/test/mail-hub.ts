import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import { error, signedInAdmin } from '../mocks/handlers';
import { server } from '../mocks/server';

type EmailSettings = components['schemas']['EmailSettings'];

export const savedSettings: EmailSettings = {
  transport: 'smtp',
  host: 'smtp.example.com',
  port: 587,
  security: 'starttls',
  username: 'mailer',
  fromAddress: 'hub@example.com',
  fromName: 'The Hub',
  hasPassword: true,
  hasSecret: false,
  updatedAt: '2026-11-10T10:00:00.000Z',
  updatedBy: 'user:ada@example.com',
};

/** The saved settings after a test email that passed. */
export const testedSettings: EmailSettings = {
  ...savedSettings,
  lastTest: {
    ok: true,
    by: 'user:ada@example.com',
    at: '2026-11-10T10:30:00.000Z',
    to: 'ada@example.com',
  },
};

/**
 * A hub that remembers the email settings, for tests of the screen. Install it with the call;
 * `calls` records what the screen sent, including the CSRF header, so a test can check it.
 */
export function fakeMailHub(
  initial: EmailSettings | null = savedSettings,
  over: {
    put?: () => Response | undefined;
    test?: (to: string) => Response | undefined;
    remove?: () => Response | undefined;
  } = {},
) {
  let current: EmailSettings | null = initial;
  const calls = {
    put: [] as Record<string, unknown>[],
    test: [] as string[],
    remove: 0,
    csrf: [] as (string | null)[],
  };

  server.use(
    http.get('/api/v1/settings/email', () =>
      current === null
        ? error('EMAIL_NOT_CONFIGURED', 'No email settings are saved', 404)
        : HttpResponse.json(current),
    ),
    http.put('/api/v1/settings/email', async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      calls.put.push(body);
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      const refused = over.put?.();
      if (refused !== undefined) return refused;
      if (body['transport'] === 'smtp-oauth2') {
        const provider = body['provider'] as 'microsoft' | 'google';
        const sent = ['clientSecret', 'refreshToken', 'serviceAccountKey'].some(
          (key) => typeof body[key] === 'string',
        );
        current = {
          transport: 'smtp-oauth2',
          provider,
          method: body['method'] as NonNullable<EmailSettings['method']>,
          mailbox: String(body['mailbox']),
          ...(typeof body['tenantId'] === 'string' && { tenantId: body['tenantId'] }),
          ...(typeof body['clientId'] === 'string' && { clientId: body['clientId'] }),
          host: provider === 'microsoft' ? 'smtp.office365.com' : 'smtp.gmail.com',
          port: 587,
          security: 'starttls',
          fromAddress: String(body['fromAddress']),
          ...(typeof body['fromName'] === 'string' && { fromName: body['fromName'] }),
          hasPassword: false,
          hasSecret: sent || (initial?.hasSecret ?? false),
          updatedAt: '2026-11-10T11:00:00.000Z',
          updatedBy: `user:${signedInAdmin.user.username}`,
        };
        return HttpResponse.json(current);
      }
      current = {
        transport: 'smtp',
        host: String(body['host']),
        port: Number(body['port']),
        security: body['security'] as EmailSettings['security'],
        ...(typeof body['username'] === 'string' && { username: body['username'] }),
        fromAddress: String(body['fromAddress']),
        ...(typeof body['fromName'] === 'string' && { fromName: body['fromName'] }),
        hasPassword:
          typeof body['username'] === 'string' &&
          (typeof body['password'] === 'string' || (initial?.hasPassword ?? false)),
        hasSecret: false,
        updatedAt: '2026-11-10T11:00:00.000Z',
        updatedBy: `user:${signedInAdmin.user.username}`,
      };
      return HttpResponse.json(current);
    }),
    http.delete('/api/v1/settings/email', ({ request }) => {
      calls.remove += 1;
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      const refused = over.remove?.();
      if (refused !== undefined) return refused;
      current = null;
      return new HttpResponse(null, { status: 204 });
    }),
    http.post('/api/v1/settings/email/test', async ({ request }) => {
      const { to } = (await request.json()) as { to: string };
      calls.test.push(to);
      calls.csrf.push(request.headers.get('X-CSRF-Token'));
      const refused = over.test?.(to);
      if (refused !== undefined) return refused;
      // As the hub does: the result is kept with the settings, until they are saved again.
      if (current !== null)
        current = {
          ...current,
          lastTest: {
            ok: true,
            by: `user:${signedInAdmin.user.username}`,
            at: '2026-11-10T12:00:00.000Z',
            to,
          },
        };
      return HttpResponse.json({ ok: true });
    }),
  );
  return { calls, current: () => current };
}
