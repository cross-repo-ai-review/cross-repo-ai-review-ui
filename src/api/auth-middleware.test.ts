import { describe, expect, it, vi } from 'vitest';
import { authMiddleware } from './auth-middleware';

// The middleware is called with more than these two fields; the tests give only what it reads.
function setup(token?: string) {
  const onSessionEnded = vi.fn();
  const middleware = authMiddleware({ getCsrfToken: () => token, onSessionEnded });
  const request = (method: string, path = '/api/v1/repos') =>
    new Request(`http://hub.test${path}`, { method });
  const onRequest = async (req: Request) =>
    (await middleware.onRequest?.({ request: req } as never)) as Request;
  const onResponse = (req: Request, status: number) =>
    middleware.onResponse?.({ request: req, response: new Response(null, { status }) } as never);
  return { onSessionEnded, request, onRequest, onResponse };
}

describe('CSRF header', () => {
  it.each(['POST', 'PATCH', 'PUT', 'DELETE'])('is added to a %s', async (method) => {
    const { request, onRequest } = setup('tok');
    expect((await onRequest(request(method))).headers.get('X-CSRF-Token')).toBe('tok');
  });

  it.each(['GET', 'HEAD'])('is not added to a %s', async (method) => {
    const { request, onRequest } = setup('tok');
    expect((await onRequest(request(method))).headers.has('X-CSRF-Token')).toBe(false);
  });

  it('is not added when there is no token', async () => {
    const { request, onRequest } = setup();
    expect((await onRequest(request('POST'))).headers.has('X-CSRF-Token')).toBe(false);
  });
});

describe('session ended', () => {
  it('is reported for a 401 from any call but /me', async () => {
    const { request, onResponse, onSessionEnded } = setup('tok');
    await onResponse(request('GET'), 401);
    expect(onSessionEnded).toHaveBeenCalledOnce();
  });

  it('is not reported for a 401 from /me, which just means nobody is signed in', async () => {
    const { request, onResponse, onSessionEnded } = setup('tok');
    await onResponse(request('GET', '/api/v1/me'), 401);
    expect(onSessionEnded).not.toHaveBeenCalled();
  });

  it.each([200, 403, 500])('is not reported for a %i', async (status) => {
    const { request, onResponse, onSessionEnded } = setup('tok');
    await onResponse(request('GET'), status);
    expect(onSessionEnded).not.toHaveBeenCalled();
  });
});
