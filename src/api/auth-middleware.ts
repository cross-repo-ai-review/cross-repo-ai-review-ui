import type { Middleware } from 'openapi-fetch';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Two jobs for every call to the hub:
// - a change (anything but GET) carries the CSRF token the hub gave us in `GET /api/v1/me`;
// - a 401 from any call other than `/me` means the session ended while the page was open.
export function authMiddleware(options: {
  getCsrfToken: () => string | undefined;
  onSessionEnded: () => void;
}): Middleware {
  return {
    onRequest({ request }) {
      const token = options.getCsrfToken();
      if (token && !SAFE_METHODS.has(request.method)) request.headers.set('X-CSRF-Token', token);
      return request;
    },
    onResponse({ request, response }) {
      if (response.status === 401 && new URL(request.url).pathname !== '/api/v1/me') {
        options.onSessionEnded();
      }
      return response;
    },
  };
}
